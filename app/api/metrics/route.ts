// ============================================================================
// GET    /api/metrics          — custom metric defs + all logged entries
// POST   /api/metrics          — add an entry { metricId, date?, value, note? }
// DELETE /api/metrics?id=<id>  — delete an entry
// (Global metric definitions come from /api/catalog.)
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [defs, entries] = await Promise.all([
      supabase.from('user_metric_defs').select('*').eq('user_id', userId),
      supabase.from('metric_entries').select('*').eq('user_id', userId).order('date'),
    ])
    return json({
      customMetrics: must(defs),
      entries: (must(entries) as any[]).map((e) => ({
        id: e.id, metricId: e.metric_id, date: e.date, value: Number(e.value), note: e.note ?? undefined,
      })),
    })
  })
}

export async function POST(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<{ id?: string; metricId: string; date?: string; value: number; note?: string }>(req)
    if (!b.metricId || b.value === undefined) throw new Error('metricId and value are required.')
    const row: Record<string, any> = {
      user_id: userId, metric_id: b.metricId, value: b.value, note: b.note ?? null,
    }
    if (b.id) row.id = b.id
    if (b.date) row.date = b.date
    const { data, error } = await supabase.from('metric_entries').insert(row).select('id').single()
    if (error) throw new Error(error.message)
    return json({ id: data.id })
  })
}

// Upsert a user-defined metric (so a custom exercise can be tracked). Keyed by
// (user_id, id); re-sending the same id just refreshes the label/unit.
export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const b = await readJson<{
      def?: { id: string; label: string; unit?: string; category?: string; higherIsBetter?: boolean }
    }>(req)
    const d = b.def
    if (!d?.id || !d.label) throw new Error('def.id and def.label are required.')
    const row = {
      user_id: userId,
      id: d.id,
      label: d.label,
      unit: d.unit ?? '',
      category: d.category ?? 'body',
      higher_is_better: d.higherIsBetter ?? true,
    }
    const { error } = await supabase.from('user_metric_defs').upsert(row, { onConflict: 'user_id,id' })
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}

export async function DELETE(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const id = new URL(req.url).searchParams.get('id')
    if (!id) throw new Error('id query param is required.')
    const { error } = await supabase.from('metric_entries').delete().eq('user_id', userId).eq('id', id)
    if (error) throw new Error(error.message)
    return json({ ok: true })
  })
}
