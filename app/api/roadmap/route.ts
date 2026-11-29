// ============================================================================
// GET /api/roadmap                          — milestones + selected phase index
// PUT /api/roadmap { milestones?, roadmapSel? } — replace milestones / selection
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [ms, settings] = await Promise.all([
      supabase.from('user_milestones').select('*').eq('user_id', userId).order('sort'),
      supabase.from('user_settings').select('roadmap_sel').eq('user_id', userId).maybeSingle(),
    ])
    return json({
      roadmapSel: (must(settings) as any)?.roadmap_sel ?? 0,
      milestones: (must(ms) as any[]).map((m) => ({
        id: m.milestone_id, title: m.title, phase: m.phase, achieved: m.achieved,
        date: m.achieved_on ?? undefined, note: m.note ?? undefined,
      })),
    })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<{ milestones?: any[]; roadmapSel?: number }>(req)

    if (typeof b.roadmapSel === 'number') {
      const r = await supabase.from('user_settings').upsert(
        { user_id: userId, roadmap_sel: b.roadmapSel }, { onConflict: 'user_id' })
      if (r.error) throw new Error(r.error.message)
    }

    if (Array.isArray(b.milestones)) {
      const del = await supabase.from('user_milestones').delete().eq('user_id', userId)
      if (del.error) throw new Error(del.error.message)
      const rows = b.milestones.map((m, i) => ({
        user_id: userId, milestone_id: m.id, title: m.title, phase: m.phase ?? '',
        achieved: !!m.achieved, achieved_on: m.date ?? null, note: m.note ?? null, sort: i + 1,
      }))
      if (rows.length) {
        const r = await supabase.from('user_milestones').insert(rows)
        if (r.error) throw new Error(r.error.message)
      }
    }
    return json({ ok: true })
  })
}
