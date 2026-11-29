// ============================================================================
// GET    /api/cardio                     — runs + skips
// POST   /api/cardio  { kind:'run'|'skip', ... }  — add a session
// DELETE /api/cardio?kind=run&id=<id>    — delete a session
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [runs, skips] = await Promise.all([
      supabase.from('runs').select('*').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('skips').select('*').eq('user_id', userId).order('date', { ascending: false }),
    ])
    return json({
      runs: (must(runs) as any[]).map((r) => ({
        id: r.id, date: r.date, distanceKm: Number(r.distance_km), durationMin: Number(r.duration_min),
        rpe: r.rpe ?? undefined, routeNotes: r.route_notes ?? undefined,
      })),
      skips: (must(skips) as any[]).map((r) => ({
        id: r.id, date: r.date, skips: r.skips, durationMin: Number(r.duration_min), rounds: r.rounds, restSeconds: r.rest_seconds,
      })),
    })
  })
}

export async function POST(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<any>(req)
    if (b.kind === 'run') {
      const row: Record<string, any> = {
        user_id: userId, distance_km: b.distanceKm ?? 0, duration_min: b.durationMin ?? 0,
        rpe: b.rpe ?? null, route_notes: b.routeNotes ?? null,
      }
      if (b.id) row.id = b.id
      if (b.date) row.date = b.date
      const { data, error } = await supabase.from('runs').insert(row).select('id').single()
      if (error) throw new Error(error.message)
      return json({ id: data.id })
    }
    if (b.kind === 'skip') {
      const row: Record<string, any> = {
        user_id: userId, skips: b.skips ?? 0, duration_min: b.durationMin ?? 0,
        rounds: b.rounds ?? 0, rest_seconds: b.restSeconds ?? 0,
      }
      if (b.id) row.id = b.id
      if (b.date) row.date = b.date
      const { data, error } = await supabase.from('skips').insert(row).select('id').single()
      if (error) throw new Error(error.message)
      return json({ id: data.id })
    }
    throw new Error("kind must be 'run' or 'skip'.")
  })
}

export async function DELETE(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const u = new URL(req.url).searchParams
    const kind = u.get('kind'); const id = u.get('id')
    if (!id || (kind !== 'run' && kind !== 'skip')) throw new Error('kind (run|skip) and id are required.')
    const table = kind === 'run' ? 'runs' : 'skips'
    const { error } = await supabase.from(table).delete().eq('user_id', userId).eq('id', id)
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}
