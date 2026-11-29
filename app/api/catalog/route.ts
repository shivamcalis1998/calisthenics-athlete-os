// ============================================================================
// GET /api/catalog — all GLOBAL reference data (replaces src/data/*.ts).
// Nothing static: exercises, skill ladders, foods, metric defs, programme
// template, default weekly plan, milestones, equipment & objective options.
// ============================================================================
import { withUser, json, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withUser(async ({ supabase }) => {
    const [
      exercises,
      skills,
      skillSteps,
      foods,
      metricCategories,
      metrics,
      programme,
      planDays,
      planExercises,
      milestones,
      equipment,
      objectives,
    ] = await Promise.all([
      supabase.from('exercise_catalog').select('*').order('sort'),
      supabase.from('skill_catalog').select('*').order('sort'),
      supabase.from('skill_catalog_steps').select('*').order('skill_id').order('step_index'),
      supabase.from('food_catalog').select('*').order('sort'),
      supabase.from('metric_category').select('*').order('sort'),
      supabase.from('metric_catalog').select('*').order('sort'),
      supabase.from('programme_template').select('*').order('week'),
      supabase.from('plan_template_days').select('*').order('sort'),
      supabase.from('plan_template_exercises').select('*').order('day_key').order('sort'),
      supabase.from('milestone_catalog').select('*').order('sort'),
      supabase.from('equipment_catalog').select('*').order('sort'),
      supabase.from('objective_catalog').select('*').order('sort'),
    ])

    // Attach each skill's ladder steps.
    const steps = must(skillSteps) as { skill_id: string; step_index: number; label: string }[]
    const skillRows = must(skills) as { id: string }[]
    const skillsWithSteps = skillRows.map((s) => ({
      ...s,
      steps: steps.filter((st) => st.skill_id === s.id).map((st) => st.label),
    }))

    // Attach each template day's exercises.
    const pdays = must(planDays) as { key: string }[]
    const pexs = must(planExercises) as { day_key: string }[]
    const planTemplate = pdays.map((d) => ({
      ...d,
      exercises: pexs.filter((e) => e.day_key === d.key),
    }))

    return json({
      exercises: must(exercises),
      skills: skillsWithSteps,
      foods: must(foods),
      metricCategories: must(metricCategories),
      metrics: must(metrics),
      programme: must(programme),
      plan: planTemplate,
      milestones: must(milestones),
      equipment: must(equipment),
      objectives: must(objectives),
    })
  })
}
