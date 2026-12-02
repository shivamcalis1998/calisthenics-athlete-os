// ============================================================================
// GET /api/catalog — all GLOBAL reference data (replaces src/data/*.ts).
// Nothing static: exercises, skill ladders, foods, metric defs, programme
// template, default weekly plan, milestones, equipment & objective options.
// ============================================================================
import { withUser, json, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

function optionalRows<T>(result: { data: T[] | null; error: unknown }): T[] {
  // The catalog still works on deployments that have not applied the optional
  // exercise-library migration yet; the base exercise/skill catalog is intact.
  return result.error ? [] : (result.data ?? [])
}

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
      exerciseCategories,
      exerciseCategoryLinks,
      exerciseRelationships,
      exerciseSkillLinks,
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
      supabase.from('exercise_category_catalog').select('*').order('sort'),
      supabase.from('exercise_catalog_categories').select('*').order('sort_index'),
      supabase.from('exercise_relationships').select('*'),
      supabase.from('exercise_catalog_skills').select('*'),
    ])

    // Attach each skill's ladder steps.
    const steps = must(skillSteps) as { skill_id: string; step_index: number; label: string }[]
    const skillRows = must(skills) as { id: string }[]
    const categoryRows = optionalRows(exerciseCategories)
    const categoryLinks = optionalRows(exerciseCategoryLinks)
    const relationshipRows = optionalRows(exerciseRelationships)
    const exerciseSkillRows = optionalRows(exerciseSkillLinks)
    const skillNameById = new Map((skillRows as { id: string; name?: string }[]).map((s) => [s.id, s.name ?? s.id]))
    const exerciseRows = must(exercises) as { id: string; name: string; category?: string }[]
    const categoryNameById = new Map((categoryRows as { id: string; name: string }[]).map((c) => [c.id, c.name]))
    const exerciseNameById = new Map(exerciseRows.map((e) => [e.id, e]))
    const enhancedExercises = exerciseRows.map((exercise) => {
      const categories = (categoryLinks as { exercise_id: string; category_id: string; sort_index: number }[])
        .filter((link) => link.exercise_id === exercise.id)
        .sort((a, b) => a.sort_index - b.sort_index)
        .map((link) => categoryNameById.get(link.category_id))
        .filter((name): name is string => Boolean(name))
      const relatedExercises = (relationshipRows as { id: string; source_exercise_id: string; target_exercise_id: string; relationship_type: string; notes?: string | null }[])
        .flatMap((link) => {
          const isSource = link.source_exercise_id === exercise.id
          const isTarget = link.target_exercise_id === exercise.id
          if (!isSource && !isTarget) return []
          const related = exerciseNameById.get(isSource ? link.target_exercise_id : link.source_exercise_id)
          if (!related) return []
          return [{
            id: related.id,
            name: related.name,
            category: related.category ?? 'General',
            relationship_type: link.relationship_type,
            direction: isSource ? 'outgoing' : 'incoming',
            notes: link.notes ?? null,
          }]
        })
      const relatedSkills = (exerciseSkillRows as { exercise_id: string; skill_id: string; relationship_type: string }[])
        .filter((link) => link.exercise_id === exercise.id)
        .map((link) => ({ id: link.skill_id, name: skillNameById.get(link.skill_id) ?? link.skill_id, relationship_type: link.relationship_type }))
      return { ...exercise, categories: categories.length ? categories : [exercise.category ?? 'General'], related_exercises: relatedExercises, related_skills: relatedSkills }
    })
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
      exercises: enhancedExercises,
      exerciseCategories: categoryRows,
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
