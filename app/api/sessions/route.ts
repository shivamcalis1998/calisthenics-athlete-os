// ============================================================================
// GET    /api/sessions           — completed workout logs (newest first),
//                                   with per-exercise sets (counts/weight/hold/rpe/timing)
// POST   /api/sessions { log }   — save a finished session (log + exercises + sets)
// DELETE /api/sessions?id=<id>   — delete a log (exercises & sets cascade)
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

function readTargetSetMetadata(notes: unknown): { targetSets?: number; notes?: string } {
  if (typeof notes !== 'string') return {}
  const marker = /\[\[target-sets:(\d+)\]\]/.exec(notes)
  const cleanNotes = notes.replace(/\s*\[\[target-sets:\d+\]\]\s*/g, ' ').trim()
  return { targetSets: marker ? Number(marker[1]) : undefined, notes: cleanNotes || undefined }
}

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [logs, exs, sets] = await Promise.all([
      supabase.from('workout_logs').select('*').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('logged_exercises').select('*').eq('user_id', userId).order('sort'),
      supabase.from('logged_sets').select('*').eq('user_id', userId).order('set_index'),
    ])
    const ex = must(exs) as any[]
    const st = must(sets) as any[]
    return json({
      logs: (must(logs) as any[]).map((l) => ({
        id: l.id, date: l.date, startedAt: l.started_at, finishedAt: l.finished_at,
        dayKey: l.day_key, title: l.title, durationSeconds: l.duration_seconds, notes: l.notes ?? undefined,
        totalSets: l.total_sets, totalReps: l.total_reps, totalVolumeKg: Number(l.total_volume_kg), prs: l.prs ?? [],
        exercises: ex.filter((e) => e.log_id === l.id).map((e) => {
          const note = readTargetSetMetadata(e.notes)
          return {
            exerciseId: e.exercise_id, name: e.name, metric: e.metric,
            targetSets: e.target_sets ?? note.targetSets,
            targetReps: e.target_reps ?? undefined, targetHold: e.target_hold ?? undefined,
            notes: note.notes, skipped: e.skipped,
            sets: st.filter((s) => s.logged_exercise_id === e.id).map((s) => ({
              reps: s.reps ?? undefined, weightKg: s.weight_kg ?? undefined,
              holdSeconds: s.hold_seconds ?? undefined, rpe: s.rpe ?? undefined, done: s.done,
            })),
          }
        }),
      })),
    })
  })
}

export async function POST(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const { log } = await readJson<{ log: any }>(req)
    if (!log) throw new Error('`log` object is required.')

    // Insert the log header (id generated if absent).
    const logRow: Record<string, any> = {
      user_id: userId, date: log.date, started_at: log.startedAt ?? new Date().toISOString(),
      finished_at: log.finishedAt ?? null, day_key: log.dayKey, title: log.title ?? '',
      duration_seconds: log.durationSeconds ?? 0, notes: log.notes ?? null,
      total_sets: log.totalSets ?? 0, total_reps: log.totalReps ?? 0,
      total_volume_kg: log.totalVolumeKg ?? 0, prs: log.prs ?? [],
    }
    if (log.id) logRow.id = log.id
    const { data: ins, error } = await supabase.from('workout_logs').insert(logRow).select('id').single()
    if (error) throw new Error(error.message)
    const logId = ins.id

    // Exercises + sets.
    for (let i = 0; i < (log.exercises ?? []).length; i++) {
      const e = log.exercises[i]
      const exerciseRow: Record<string, unknown> = {
        user_id: userId, log_id: logId, sort: i + 1, exercise_id: e.exerciseId ?? null,
        name: e.name, metric: e.metric, target_reps: e.targetReps ?? null,
        target_sets: e.targetSets ?? null, target_hold: e.targetHold ?? null, notes: e.notes ?? null, skipped: !!e.skipped,
      }
      let exerciseInsert = await supabase.from('logged_exercises').insert(exerciseRow).select('id').single()
      // Keep completed workouts saveable while an existing database is waiting
      // for migration 24; target set counts become available once it is applied.
      if (exerciseInsert.error && /target_sets/i.test(exerciseInsert.error.message)) {
        delete exerciseRow.target_sets
        if (e.targetSets != null) {
          const notes = typeof exerciseRow.notes === 'string' ? exerciseRow.notes : ''
          exerciseRow.notes = `${notes} [[target-sets:${e.targetSets}]]`.trim()
        }
        exerciseInsert = await supabase.from('logged_exercises').insert(exerciseRow).select('id').single()
      }
      if (exerciseInsert.error) throw new Error(exerciseInsert.error.message)
      const exIns = exerciseInsert.data

      const setRows = (e.sets ?? []).map((s: any, j: number) => ({
        user_id: userId, logged_exercise_id: exIns.id, set_index: j,
        reps: s.reps ?? null, weight_kg: s.weightKg ?? null, hold_seconds: s.holdSeconds ?? null,
        rpe: s.rpe ?? null, done: !!s.done,
      }))
      if (setRows.length) {
        const { error: e2 } = await supabase.from('logged_sets').insert(setRows)
        if (e2) throw new Error(e2.message)
      }
    }
    const { data: skillSync, error: skillSyncError } = await supabase.rpc('sync_workout_skill_progress', {
      target_user: userId,
      target_log: logId,
    })
    return json({
      id: logId,
      skillAdvances: skillSync?.advances ?? [],
      skillSyncError: skillSyncError ? 'Apply supabase/schema/26_intelligent_skill_sync.sql to enable automatic skill synchronization.' : undefined,
    })
  })
}

export async function DELETE(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const id = new URL(req.url).searchParams.get('id')
    if (!id) throw new Error('id query param is required.')
    const { error } = await supabase.from('workout_logs').delete().eq('user_id', userId).eq('id', id)
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}
