// ============================================================================
// GET /api/skills             — user skills with ladders + history
// PUT /api/skills { skills }  — replace the whole skills slice (array of Skill)
// ============================================================================
import { withUser, json, readJson, must } from '@/lib/api/http'
import { syncPendingSkillHistory } from '@/lib/api/skill-sync'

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
    const sync = await syncPendingSkillHistory(supabase, userId)
    const [skills, steps, hist] = await Promise.all([
      supabase.from('user_skills').select('*').eq('user_id', userId),
      supabase.from('user_skill_steps').select('*').eq('user_id', userId).order('skill_id').order('step_index'),
      supabase.from('skill_history').select('*').eq('user_id', userId).order('date'),
    ])
    const st = must(steps) as any[]
    const h = must(hist) as any[]
    const stepsBySkill = groupBy(st, (row) => row.skill_id)
    const historyBySkill = groupBy(h, (row) => row.skill_id)
    return json({
      skillSyncPending: sync.pending,
      skillSyncWarning: sync.warning,
      skills: (must(skills) as any[]).map((s) => ({
        id: s.skill_id, name: s.name, vis: s.vis, pct: s.pct, cur: s.cur_step, pr: s.pr, note: s.note,
        steps: (stepsBySkill.get(s.skill_id) ?? []).map((x) => x.label),
        stepExerciseIds: (stepsBySkill.get(s.skill_id) ?? []).map((x) => x.exercise_id ?? null),
        completedSteps: (stepsBySkill.get(s.skill_id) ?? []).map((x) => !!x.completed),
        hist: (historyBySkill.get(s.skill_id) ?? []).map((x) => ({
          d: x.date, t: x.text, sourceSessionId: x.source_session_id ?? undefined,
          sourceExerciseId: x.source_exercise_id ?? undefined,
        })),
      })),
    })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const { skills } = await readJson<{ skills: any[] }>(req)
    if (!Array.isArray(skills)) throw new Error('`skills` array is required.')

    const [existingSkillsResult, existingStepsResult, existingHistoryResult] = await Promise.all([
      supabase.from('user_skills').select('skill_id,cur_step').eq('user_id', userId),
      supabase.from('user_skill_steps').select('skill_id,step_index,exercise_id,completed,completed_at').eq('user_id', userId),
      supabase.from('skill_history').select('skill_id,date,text,source_session_id,source_exercise_id').eq('user_id', userId),
    ])
    const existingSkills = must(existingSkillsResult) as any[]
    const existingSteps = must(existingStepsResult) as any[]
    const existingHistory = must(existingHistoryResult) as any[]
    const existingStepByKey = new Map(existingSteps.map((row) => [`${row.skill_id}|${row.step_index}`, row]))
    const retainedIds = new Set(skills.map((s) => s.id))
    const removedIds = existingSkills.map((s) => s.skill_id).filter((id) => !retainedIds.has(id))
    if (removedIds.length) {
      const removed = await supabase.from('user_skills').delete().eq('user_id', userId).in('skill_id', removedIds)
      if (removed.error) throw new Error(removed.error.message)
    }

    const completedBySkill = new Map<string, boolean[]>()
    for (const skill of skills) {
      const completed = (skill.steps ?? []).map((_: unknown, index: number) => {
        const prior = existingStepByKey.get(`${skill.id}|${index}`)
        return Array.isArray(skill.completedSteps)
          ? !!skill.completedSteps[index]
          : prior?.completed ?? index < (skill.cur ?? 0)
      })
      // Ladders are ordered from easier to harder; any completed rung proves
      // every rung before it, including state submitted by older clients.
      const highestCompleted = completed.lastIndexOf(true)
      for (let index = 0; index <= highestCompleted; index++) completed[index] = true
      completedBySkill.set(skill.id, completed)
    }
    const skillRows = skills.map((s) => {
      const completed = completedBySkill.get(s.id) ?? []
      const firstIncomplete = completed.findIndex((value) => !value)
      const cur = firstIncomplete < 0 ? completed.length : firstIncomplete
      const pct = completed.length ? Math.round(completed.filter(Boolean).length * 100 / completed.length) : 0
      return { user_id: userId, skill_id: s.id, name: s.name, vis: s.vis ?? null, pct, cur_step: cur, pr: s.pr ?? '', note: s.note ?? '' }
    })
    if (skillRows.length) {
      const r = await supabase.from('user_skills').upsert(skillRows, { onConflict: 'user_id,skill_id' })
      if (r.error) throw new Error(r.error.message)
    }

    const stepRows: any[] = []
    const histRows: any[] = []
    const desiredStepKeys = new Set<string>()
    const existingHistoryKeys = new Set(existingHistory.map((h) => `${h.skill_id}|${h.date}|${h.text}`))
    for (const s of skills) {
      ;(s.steps ?? []).forEach((label: string, i: number) => {
        const key = `${s.id}|${i}`
        desiredStepKeys.add(key)
        const prior = existingStepByKey.get(`${s.id}|${i}`)
        const exerciseId = Array.isArray(s.stepExerciseIds) ? s.stepExerciseIds[i] ?? null : prior?.exercise_id ?? null
        const completed = completedBySkill.get(s.id)?.[i] ?? false
        stepRows.push({
          user_id: userId, skill_id: s.id, step_index: i, label, exercise_id: exerciseId,
          completed, completed_at: completed ? prior?.completed_at ?? new Date().toISOString() : null,
        })
      })
      ;(s.hist ?? []).forEach((h: any) => {
        const key = `${s.id}|${h.d}|${h.t}`
        if (existingHistoryKeys.has(key)) return
        histRows.push({
          user_id: userId, skill_id: s.id, date: h.d, text: h.t,
          source_session_id: h.sourceSessionId ?? null, source_exercise_id: h.sourceExerciseId ?? null,
        })
        existingHistoryKeys.add(key)
      })
    }
    const obsoleteSteps = existingSteps.filter((row) => !desiredStepKeys.has(`${row.skill_id}|${row.step_index}`))
    for (const skillId of new Set(obsoleteSteps.map((row) => row.skill_id))) {
      const indices = obsoleteSteps.filter((row) => row.skill_id === skillId).map((row) => row.step_index)
      const removed = await supabase.from('user_skill_steps').delete().eq('user_id', userId).eq('skill_id', skillId).in('step_index', indices)
      if (removed.error) throw new Error(removed.error.message)
    }
    if (stepRows.length) {
      const r = await supabase.from('user_skill_steps').upsert(stepRows, { onConflict: 'user_id,skill_id,step_index' })
      if (r.error) throw new Error(r.error.message)
    }
    if (histRows.length) {
      const r = await supabase.from('skill_history').insert(histRows)
      if (r.error) throw new Error(r.error.message)
    }
    return json({ ok: true })
  })
}
