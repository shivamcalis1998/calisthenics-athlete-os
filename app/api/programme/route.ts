// ============================================================================
// GET /api/programme                       — 12-week progress (notes + ticks)
// PUT /api/programme { programme, currentWeek? } — replace progress slice
// (The week scaffold — phase/deload/eval — comes from /api/catalog.)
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
    const [progress, days, settings] = await Promise.all([
      supabase.from('user_programme_progress').select('*').eq('user_id', userId).order('week'),
      supabase.from('user_programme_days').select('*').eq('user_id', userId),
      supabase.from('user_settings').select('current_week').eq('user_id', userId).maybeSingle(),
    ])
    const d = must(days) as any[]
    const daysByWeek = groupBy(d, (row) => String(row.week))
    return json({
      currentWeek: (must(settings) as any)?.current_week ?? 1,
      programme: (must(progress) as any[]).map((w) => {
        const completedDays: Record<string, boolean> = {}
        const missedDays: Record<string, boolean> = {}
        for (const x of daysByWeek.get(String(w.week)) ?? []) {
          if (x.status === 'completed') completedDays[x.day_key] = true
          else missedDays[x.day_key] = true
        }
        return { week: w.week, notes: w.notes, completedDays, missedDays }
      }),
    })
  })
}

// Mark a single programme day completed/missed (used when a workout finishes).
export async function POST(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<{ week: number; dayKey: string; status?: 'completed' | 'missed' }>(req)
    if (!b.week || !b.dayKey) throw new Error('week and dayKey are required.')
    const status = b.status === 'missed' ? 'missed' : 'completed'
    await supabase.from('user_programme_progress')
      .upsert({ user_id: userId, week: b.week }, { onConflict: 'user_id,week', ignoreDuplicates: true })
    const { error } = await supabase.from('user_programme_days')
      .upsert({ user_id: userId, week: b.week, day_key: b.dayKey, status }, { onConflict: 'user_id,week,day_key' })
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<{ programme?: any[]; currentWeek?: number }>(req)

    if (typeof b.currentWeek === 'number') {
      const r = await supabase.from('user_settings').upsert(
        { user_id: userId, current_week: b.currentWeek }, { onConflict: 'user_id' })
      if (r.error) throw new Error(r.error.message)
    }

    if (Array.isArray(b.programme)) {
      const del = await supabase.from('user_programme_progress').delete().eq('user_id', userId)
      if (del.error) throw new Error(del.error.message)

      const progRows = b.programme.map((w) => ({ user_id: userId, week: w.week, notes: w.notes ?? '' }))
      if (progRows.length) {
        const r = await supabase.from('user_programme_progress').insert(progRows)
        if (r.error) throw new Error(r.error.message)
      }

      const dayRows: any[] = []
      for (const w of b.programme) {
        for (const k of Object.keys(w.completedDays ?? {})) {
          if (w.completedDays[k]) dayRows.push({ user_id: userId, week: w.week, day_key: k, status: 'completed' })
        }
        for (const k of Object.keys(w.missedDays ?? {})) {
          if (w.missedDays[k] && !(w.completedDays?.[k])) dayRows.push({ user_id: userId, week: w.week, day_key: k, status: 'missed' })
        }
      }
      if (dayRows.length) {
        const r = await supabase.from('user_programme_days').insert(dayRows)
        if (r.error) throw new Error(r.error.message)
      }
    }
    return json({ ok: true })
  })
}
