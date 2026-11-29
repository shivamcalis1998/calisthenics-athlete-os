// ============================================================================
// GET /api/recovery            — recovery entries (latest first) + mobility
// PUT /api/recovery            — upsert a day's recovery
//   body: { date?, sleep, energy, fatigue, soreness, readiness, mob?: string[] }
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [entries, mob] = await Promise.all([
      supabase.from('recovery_entries').select('*').eq('user_id', userId).order('date', { ascending: false }),
      supabase.from('recovery_mobility').select('*').eq('user_id', userId),
    ])
    const mobRows = must(mob) as any[]
    return json({
      entries: (must(entries) as any[]).map((e) => ({
        date: e.date, sleep: e.sleep_min, energy: Number(e.energy), fatigue: Number(e.fatigue),
        soreness: e.soreness, readiness: Number(e.readiness),
        mob: mobRows.filter((m) => m.date === e.date).map((m) => m.item),
      })),
    })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<any>(req)
    const date = b.date ?? new Date().toISOString().slice(0, 10)
    const { error } = await supabase.from('recovery_entries').upsert({
      user_id: userId, date,
      sleep_min: b.sleep ?? 0, energy: b.energy ?? 0, fatigue: b.fatigue ?? 0,
      soreness: b.soreness ?? 'Low', readiness: b.readiness ?? 0,
    }, { onConflict: 'user_id,date' })
    if (error) throw new Error(error.message)

    if (Array.isArray(b.mob)) {
      await supabase.from('recovery_mobility').delete().eq('user_id', userId).eq('date', date)
      if (b.mob.length) {
        const rows = b.mob.map((item: string) => ({ user_id: userId, date, item }))
        const { error: e2 } = await supabase.from('recovery_mobility').insert(rows)
        if (e2) throw new Error(e2.message)
      }
    }
    return json({ ok: true })
  })
}
