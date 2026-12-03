// ============================================================================
// GET    /api/sessions           — completed workout logs (newest first),
//                                   with per-exercise sets (counts/weight/hold/rpe/timing)
// POST   /api/sessions { log }   — save a finished session (log + exercises + sets)
// DELETE /api/sessions?id=<id>   — delete a log (exercises & sets cascade)
// ============================================================================
import { combineForm } from '@/lib/formHistory'
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

function groupBy<T>(rows: T[], keyOf: (row: T) => string) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const key = keyOf(row)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return groups
}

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
    const exercisesByLog = groupBy(ex, (row) => row.log_id)
    const setsByExercise = groupBy(st, (row) => row.logged_exercise_id)
    return json({
      logs: (must(logs) as any[]).map((l) => ({
        id: l.id, date: l.date, startedAt: l.started_at, finishedAt: l.finished_at,
        dayKey: l.day_key, title: l.title, durationSeconds: l.duration_seconds, notes: l.notes ?? undefined,
        totalSets: l.total_sets, totalReps: l.total_reps, totalVolumeKg: Number(l.total_volume_kg), prs: l.prs ?? [],
        exercises: (exercisesByLog.get(l.id) ?? []).map((e) => {
          const note = readTargetSetMetadata(e.notes)
          return {
            exerciseId: e.exercise_id, name: e.name, metric: e.metric,
            targetSets: e.target_sets ?? note.targetSets,
            targetReps: e.target_reps ?? undefined, targetHold: e.target_hold ?? undefined,
            form: e.form_summary ?? undefined, notes: note.notes, skipped: e.skipped,
            sets: (setsByExercise.get(e.id) ?? []).map((s) => ({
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

    // Insert exercises and sets in two batches instead of one request per
    // exercise. Keep the compatibility path for databases without migration 24.
    const exercises = (log.exercises ?? []) as any[]
    const exerciseRows = exercises.map((e, i) => ({
      user_id: userId, log_id: logId, sort: i + 1, exercise_id: e.exerciseId ?? null,
      ...(e.form ? { form_summary: combineForm([e.form]) } : {}),
      name: e.name, metric: e.metric, target_reps: e.targetReps ?? null,
      target_sets: e.targetSets ?? null, target_hold: e.targetHold ?? null, notes: e.notes ?? null, skipped: !!e.skipped,
    }))
    let insertedExercises = exerciseRows.length
      ? await supabase.from('logged_exercises').insert(exerciseRows).select('id,sort')
      : { data: [], error: null }
    if (insertedExercises.error && /target_sets/i.test(insertedExercises.error.message)) {
      const compatibleRows = exerciseRows.map((row, i) => {
        const { target_sets, ...rest } = row
        const originalNotes = typeof rest.notes === 'string' ? rest.notes : ''
        return { ...rest, notes: target_sets == null ? rest.notes : `${originalNotes} [[target-sets:${target_sets}]]`.trim(), sort: i + 1 }
      })
      insertedExercises = await supabase.from('logged_exercises').insert(compatibleRows).select('id,sort')
    }
    if (insertedExercises.error) throw new Error(insertedExercises.error.message)
    const exerciseIdBySort = new Map((insertedExercises.data ?? []).map((row) => [row.sort, row.id]))
    const setRows = exercises.flatMap((e, i) => (e.sets ?? []).map((s: any, j: number) => ({
      user_id: userId, logged_exercise_id: exerciseIdBySort.get(i + 1), set_index: j,
      reps: s.reps ?? null, weight_kg: s.weightKg ?? null, hold_seconds: s.holdSeconds ?? null,
      rpe: s.rpe ?? null, done: !!s.done,
    })))
    if (setRows.length) {
      const { error: setsError } = await supabase.from('logged_sets').insert(setRows)
      if (setsError) throw new Error(setsError.message)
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
