// ============================================================================
// GET /api/skills             — user skills with ladders + history
// PUT /api/skills { skills }  — replace the whole skills slice (array of Skill)
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase, userId }) => {
    const [skills, steps, hist] = await Promise.all([
      supabase.from('user_skills').select('*').eq('user_id', userId),
      supabase.from('user_skill_steps').select('*').eq('user_id', userId).order('skill_id').order('step_index'),
      supabase.from('skill_history').select('*').eq('user_id', userId).order('date'),
    ])
    const st = must(steps) as any[]
    const h = must(hist) as any[]
    return json({
      skills: (must(skills) as any[]).map((s) => ({
        id: s.skill_id, name: s.name, vis: s.vis, pct: s.pct, cur: s.cur_step, pr: s.pr, note: s.note,
        steps: st.filter((x) => x.skill_id === s.skill_id).map((x) => x.label),
        hist: h.filter((x) => x.skill_id === s.skill_id).map((x) => ({ d: x.date, t: x.text })),
      })),
    })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const { skills } = await readJson<{ skills: any[] }>(req)
    if (!Array.isArray(skills)) throw new Error('`skills` array is required.')

    const del = await supabase.from('user_skills').delete().eq('user_id', userId)
    if (del.error) throw new Error(del.error.message)

    const skillRows = skills.map((s) => ({
      user_id: userId, skill_id: s.id, name: s.name, vis: s.vis ?? null,
      pct: s.pct ?? 0, cur_step: s.cur ?? 0, pr: s.pr ?? '', note: s.note ?? '',
    }))
    if (skillRows.length) {
      const r = await supabase.from('user_skills').insert(skillRows)
      if (r.error) throw new Error(r.error.message)
    }

    const stepRows: any[] = []
    const histRows: any[] = []
    for (const s of skills) {
      ;(s.steps ?? []).forEach((label: string, i: number) =>
        stepRows.push({ user_id: userId, skill_id: s.id, step_index: i, label }))
      ;(s.hist ?? []).forEach((h: any) =>
        histRows.push({ user_id: userId, skill_id: s.id, date: h.d, text: h.t }))
    }
    if (stepRows.length) {
      const r = await supabase.from('user_skill_steps').insert(stepRows)
      if (r.error) throw new Error(r.error.message)
    }
    if (histRows.length) {
      const r = await supabase.from('skill_history').insert(histRows)
      if (r.error) throw new Error(r.error.message)
    }
    return json({ ok: true })
  })
}
