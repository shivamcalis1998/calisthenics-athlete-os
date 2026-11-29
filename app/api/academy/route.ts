// ============================================================================
// GET /api/academy           — academy planner (costs, equipment, levels, ms)
// PUT /api/academy { acad }  — replace the whole academy slice (AcadObj)
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [plan, equip, levels, ms] = await Promise.all([
      supabase.from('academy_plan').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('academy_equipment').select('*').eq('user_id', userId).order('sort'),
      supabase.from('academy_levels').select('*').eq('user_id', userId).order('sort'),
      supabase.from('academy_milestones').select('*').eq('user_id', userId).order('sort'),
    ])
    const p = must(plan) as any
    return json({
      acad: p ? {
        rent: Number(p.rent), instr: Number(p.instr), util: Number(p.util), mkt: Number(p.mkt),
        ins: Number(p.ins), misc: Number(p.misc), setup: Number(p.setup),
        eq: (must(equip) as any[]).map((e) => [e.name, Number(e.qty), Number(e.unit_cost), e.included ? 1 : 0]),
        lv: Object.fromEntries((must(levels) as any[]).map((l) => [l.level, [l.members, Number(l.monthly_fee)]])),
        ms: (must(ms) as any[]).map((m) => [m.label, m.done ? 1 : 0]),
      } : null,
    })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const { acad } = await readJson<{ acad: any }>(req)
    if (!acad) throw new Error('`acad` object is required.')

    const r0 = await supabase.from('academy_plan').upsert({
      user_id: userId, rent: acad.rent ?? 0, instr: acad.instr ?? 0, util: acad.util ?? 0,
      mkt: acad.mkt ?? 0, ins: acad.ins ?? 0, misc: acad.misc ?? 0, setup: acad.setup ?? 0,
    }, { onConflict: 'user_id' })
    if (r0.error) throw new Error(r0.error.message)

    // equipment
    await supabase.from('academy_equipment').delete().eq('user_id', userId)
    const eqRows = (acad.eq ?? []).map((e: any[], i: number) => ({
      user_id: userId, name: e[0], qty: e[1], unit_cost: e[2], included: !!e[3], sort: i + 1,
    }))
    if (eqRows.length) {
      const r = await supabase.from('academy_equipment').insert(eqRows)
      if (r.error) throw new Error(r.error.message)
    }

    // levels
    await supabase.from('academy_levels').delete().eq('user_id', userId)
    const lvRows = Object.entries(acad.lv ?? {}).map(([level, v]: [string, any], i) => ({
      user_id: userId, level, members: v[0], monthly_fee: v[1], sort: i + 1,
    }))
    if (lvRows.length) {
      const r = await supabase.from('academy_levels').insert(lvRows)
      if (r.error) throw new Error(r.error.message)
    }

    // milestones
    await supabase.from('academy_milestones').delete().eq('user_id', userId)
    const msRows = (acad.ms ?? []).map((m: any[], i: number) => ({
      user_id: userId, label: m[0], done: !!m[1], sort: i + 1,
    }))
    if (msRows.length) {
      const r = await supabase.from('academy_milestones').insert(msRows)
      if (r.error) throw new Error(r.error.message)
    }
    return json({ ok: true })
  })
}
