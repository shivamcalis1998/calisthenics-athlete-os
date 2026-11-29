// ============================================================================
// GET  /api/day-completions                 — { [ISODate]: exerciseId[] }
// POST /api/day-completions { date, exerciseId, done } — tick/untick one
// PUT  /api/day-completions { date, exerciseIds }      — set a whole day
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const rows = must(await supabase.from('day_completions').select('*').eq('user_id', userId)) as any[]
    const out: Record<string, string[]> = {}
    for (const r of rows) (out[r.date] ??= []).push(r.exercise_id)
    return json({ dayDone: out })
  })
}

export async function POST(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<{ date: string; exerciseId: string; done: boolean }>(req)
    if (!b.date || !b.exerciseId) throw new Error('date and exerciseId are required.')
    if (b.done) {
      const r = await supabase.from('day_completions').upsert(
        { user_id: userId, date: b.date, exercise_id: b.exerciseId },
        { onConflict: 'user_id,date,exercise_id' })
      if (r.error) throw new Error(r.error.message)
    } else {
      const r = await supabase.from('day_completions').delete()
        .eq('user_id', userId).eq('date', b.date).eq('exercise_id', b.exerciseId)
      if (r.error) throw new Error(r.error.message)
    }
    return json({ ok: true })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<{ date: string; exerciseIds: string[] }>(req)
    if (!b.date || !Array.isArray(b.exerciseIds)) throw new Error('date and exerciseIds are required.')
    await supabase.from('day_completions').delete().eq('user_id', userId).eq('date', b.date)
    if (b.exerciseIds.length) {
      const rows = b.exerciseIds.map((exercise_id) => ({ user_id: userId, date: b.date, exercise_id }))
      const r = await supabase.from('day_completions').insert(rows)
      if (r.error) throw new Error(r.error.message)
    }
    return json({ ok: true })
  })
}
