// ============================================================================
// GET    /api/sessions/active            — the in-progress session, or null
// PUT    /api/sessions/active { session } — start/replace the active session
// DELETE /api/sessions/active            — discard the active session
// ============================================================================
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

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [sess, exs, sets] = await Promise.all([
      supabase.from('active_sessions').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('active_session_exercises').select('*').eq('user_id', userId).order('sort'),
      supabase.from('active_session_sets').select('*').eq('user_id', userId).order('set_index'),
    ])
    const s = must(sess) as any
    if (!s) return json({ session: null })
    const ex = must(exs) as any[]
    const st = must(sets) as any[]
    const setsByExercise = groupBy(st, (row) => row.active_session_exercise_id)
    return json({
      session: {
        id: s.id, dayKey: s.day_key, title: s.title, startedAt: s.started_at, currentIndex: s.current_index,
        exercises: ex.map((e) => ({
          exerciseId: e.exercise_id, name: e.name, metric: e.metric,
          targetReps: e.target_reps ?? undefined, targetHold: e.target_hold ?? undefined,
          notes: e.notes ?? undefined, skipped: e.skipped,
          sets: (setsByExercise.get(e.id) ?? []).map((x) => ({
            reps: x.reps ?? undefined, weightKg: x.weight_kg ?? undefined,
            holdSeconds: x.hold_seconds ?? undefined, rpe: x.rpe ?? undefined, done: x.done,
          })),
        })),
      },
    })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const { session } = await readJson<{ session: any }>(req)
    if (!session) throw new Error('`session` object is required.')

    // Replace the active session wholesale (children cascade from the header).
    await supabase.from('active_sessions').delete().eq('user_id', userId)
    const r0 = await supabase.from('active_sessions').insert({
      user_id: userId, id: session.id ?? undefined, day_key: session.dayKey,
      title: session.title ?? '', started_at: session.startedAt ?? new Date().toISOString(),
      current_index: session.currentIndex ?? 0,
    })
    if (r0.error) throw new Error(r0.error.message)

    const exercises = (session.exercises ?? []) as any[]
    const exerciseRows = exercises.map((e, i) => ({
      user_id: userId, sort: i + 1, exercise_id: e.exerciseId ?? null, name: e.name, metric: e.metric,
      target_reps: e.targetReps ?? null, target_hold: e.targetHold ?? null,
      notes: e.notes ?? null, skipped: !!e.skipped,
    }))
    const inserted = exerciseRows.length
      ? await supabase.from('active_session_exercises').insert(exerciseRows).select('id,sort')
      : { data: [], error: null }
    if (inserted.error) throw new Error(inserted.error.message)
    const idBySort = new Map((inserted.data ?? []).map((row) => [row.sort, row.id]))
    const setRows = exercises.flatMap((e, i) => (e.sets ?? []).map((s: any, j: number) => ({
      user_id: userId, active_session_exercise_id: idBySort.get(i + 1), set_index: j,
      reps: s.reps ?? null, weight_kg: s.weightKg ?? null, hold_seconds: s.holdSeconds ?? null,
      rpe: s.rpe ?? null, done: !!s.done,
    })))
    if (setRows.length) {
      const { error: setsError } = await supabase.from('active_session_sets').insert(setRows)
      if (setsError) throw new Error(setsError.message)
    }
    return json({ ok: true })
  })
}

export async function DELETE() {
  return withUser(async ({ supabase, userId }) => {
    const { error } = await supabase.from('active_sessions').delete().eq('user_id', userId)
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}
