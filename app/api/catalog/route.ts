import { type Metric, trackingMetric } from '@/lib/plan'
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
      exerciseSkillProfiles,
      userSkillSteps,
      userSkills,
      userExerciseMedia,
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
      supabase.from('exercise_skill_profiles').select('exercise_id,skill_id,role,confidence,progression_level,rationale'),
      supabase.from('user_skill_steps').select('skill_id,exercise_id').not('exercise_id', 'is', null),
      supabase.from('user_skills').select('skill_id,name'),
      supabase.from('user_exercise_media').select('exercise_id,image_url,gif_url,video_url,media_items').eq('user_id', userId),
    ])

    // Attach each skill's ladder steps.
    const steps = must(skillSteps) as { skill_id: string; step_index: number; label: string }[]
    const skillRows = must(skills) as { id: string }[]
    const categoryRows = optionalRows(exerciseCategories)
    const categoryLinks = optionalRows(exerciseCategoryLinks) as { exercise_id: string; category_id: string; sort_index: number }[]
    const relationshipRows = optionalRows(exerciseRelationships)
    const exerciseSkillRows = optionalRows(exerciseSkillLinks)
    const exerciseSkillProfileRows = optionalRows(exerciseSkillProfiles) as { exercise_id: string; skill_id: string; role: string; confidence: number; progression_level: number | null; rationale: string }[]
    const userStepRows = optionalRows(userSkillSteps)
    const userSkillRows = optionalRows(userSkills)
    const skillNameById = new Map((skillRows as { id: string; name?: string }[]).map((s) => [s.id, s.name ?? s.id]))
    ;(userSkillRows as { skill_id: string; name: string }[]).forEach((skill) => skillNameById.set(skill.skill_id, skill.name || skill.skill_id))
    const exerciseRows = must(exercises) as { metric: Metric; default_hold?: string; default_reps?: string; id: string; name: string; category?: string; skill_tag?: string | null; skill_tags?: string[] | null; image_url?: string | null; gif_url?: string | null; video_url?: string | null; video_poster_url?: string | null; media_source_url?: string | null; media_license?: string | null }[]
    const categoryLinksByExercise = groupBy(categoryLinks, (link) => link.exercise_id)
    const relationshipsByExercise = new Map<string, Array<{ id: string; relatedId: string; relationship_type: string; direction: 'incoming' | 'outgoing'; notes?: string | null }>>()
    for (const link of relationshipRows as { id: string; source_exercise_id: string; target_exercise_id: string; relationship_type: string; notes?: string | null }[]) {
      const add = (exerciseId: string, relatedId: string, direction: 'incoming' | 'outgoing') => {
        const list = relationshipsByExercise.get(exerciseId) ?? []
        list.push({ id: link.id, relatedId, relationship_type: link.relationship_type, direction, notes: link.notes })
        relationshipsByExercise.set(exerciseId, list)
      }
      add(link.source_exercise_id, link.target_exercise_id, 'outgoing')
      add(link.target_exercise_id, link.source_exercise_id, 'incoming')
    }
    const categoryNameById = new Map((categoryRows as { id: string; name: string }[]).map((c) => [c.id, c.name]))
    const exerciseNameById = new Map(exerciseRows.map((e) => [e.id, e]))
    const skillsByExercise = new Map<string, Map<string, string>>()
    const profileByExerciseSkill = new Map(exerciseSkillProfileRows.map((profile) => [`${profile.exercise_id}|${profile.skill_id}`, profile]))
    const addExerciseSkill = (exerciseId: string, skillId: string, relationshipType: string) => {
      if (!skillNameById.has(skillId)) return
      const linked = skillsByExercise.get(exerciseId) ?? new Map<string, string>()
      if (!linked.has(skillId) || relationshipType !== 'related_skill') linked.set(skillId, relationshipType)
      skillsByExercise.set(exerciseId, linked)
    }
    ;(exerciseSkillRows as { exercise_id: string; skill_id: string; relationship_type: string }[])
      .forEach((link) => addExerciseSkill(link.exercise_id, link.skill_id, link.relationship_type))
    ;(userStepRows as { exercise_id: string; skill_id: string }[])
      .forEach((step) => step.exercise_id && addExerciseSkill(step.exercise_id, step.skill_id, 'progression_step'))
    exerciseRows.forEach((exercise) => {
      ;[...(exercise.skill_tags ?? []), exercise.skill_tag ?? ''].filter(Boolean)
        .forEach((skillId) => addExerciseSkill(exercise.id, skillId, 'related_skill'))
    })

    // Propagate skill links through explicit exercise relationships so an
    // accessory, regression, alternative, or harder variation stays connected
    // even when it is not one of the named ladder rungs.
    const exerciseNeighbors = new Map<string, Set<string>>()
    for (const relation of relationshipRows as { source_exercise_id: string; target_exercise_id: string; relationship_type: string }[]) {
      if (relation.relationship_type === 'related_movement_pattern') continue
      const source = exerciseNeighbors.get(relation.source_exercise_id) ?? new Set<string>()
      const target = exerciseNeighbors.get(relation.target_exercise_id) ?? new Set<string>()
      source.add(relation.target_exercise_id)
      target.add(relation.source_exercise_id)
      exerciseNeighbors.set(relation.source_exercise_id, source); exerciseNeighbors.set(relation.target_exercise_id, target)
    }
    const directSkillSeeds = [...skillsByExercise.entries()].flatMap(([exerciseId, skills]) =>
      [...skills.keys()].map((skillId) => [exerciseId, skillId] as const))
    for (const [rootId, skillId] of directSkillSeeds) {
      const expanded = new Set([rootId])
      const queue = [rootId]
      for (let index = 0; index < queue.length; index++) {
        const current = queue[index]
        for (const neighbor of exerciseNeighbors.get(current) ?? []) {
          if (exerciseNameById.has(neighbor)) addExerciseSkill(neighbor, skillId, 'related_skill')
          if (!expanded.has(neighbor)) {
            expanded.add(neighbor)
            queue.push(neighbor)
          }
        }
      }
    }
    const uploadedMediaByExercise = new Map((optionalRows(userExerciseMedia) as { exercise_id: string }[]).map((media: any) => [media.exercise_id, media]))
    const enhancedExercises = exerciseRows.map((exercise) => {
      const uploadedMedia = uploadedMediaByExercise.get(exercise.id)
      const categories = (categoryLinksByExercise.get(exercise.id) ?? [])
        .sort((a, b) => a.sort_index - b.sort_index)
        .map((link) => categoryNameById.get(link.category_id))
        .filter((name): name is string => Boolean(name))
      const relatedExercises = (relationshipsByExercise.get(exercise.id) ?? [])
        .flatMap((link) => {
          const related = exerciseNameById.get(link.relatedId)
          if (!related) return []
          return [{
            id: related.id,
            name: related.name,
            category: related.category ?? 'General',
            relationship_type: link.relationship_type,
            direction: link.direction,
            notes: link.notes ?? null,
          }]
        })
      const relatedSkills = [...(skillsByExercise.get(exercise.id) ?? new Map<string, string>())]
        .map(([skillId, relationshipType]) => {
          const profile = profileByExerciseSkill.get(`${exercise.id}|${skillId}`)
          return {
            id: skillId, name: skillNameById.get(skillId) ?? skillId,
            relationship_type: profile?.role === 'progression' && relationshipType === 'supporting' ? 'progression_related' : relationshipType,
            confidence: profile ? Number(profile.confidence) : undefined,
            progression_level: profile?.progression_level == null ? null : Number(profile.progression_level),
            rationale: profile?.rationale,
          }
        })
      const metric = trackingMetric(exercise.name, exercise.metric)
      return {
        ...exercise,
        metric,
        ...(metric !== exercise.metric && {
          default_reps: metric === 'reps' ? exercise.default_reps || '6-10' : null,
          default_hold: metric === 'hold' || metric === 'duration' ? exercise.default_hold || '10-20' : null,
        }),
        ...(uploadedMedia ? {
          library_media: {
            image_url: exercise.image_url, gif_url: exercise.gif_url, video_url: exercise.video_url,
            video_poster_url: exercise.video_poster_url, media_source_url: exercise.media_source_url, media_license: exercise.media_license,
          },
          image_url: uploadedMedia.image_url, gif_url: uploadedMedia.gif_url, video_url: uploadedMedia.video_url,
          video_poster_url: null, media_source_url: null, media_license: null, user_uploaded_media: true,
          user_media_items: (uploadedMedia.media_items ?? []).map(({ id, kind, url, created_at }: any) => ({ id, kind, url, created_at })),
        } : {}),
        categories: categories.length ? categories : [exercise.category ?? 'General'], related_exercises: relatedExercises, related_skills: relatedSkills,
      }
    })
    const stepsBySkill = groupBy(steps, (step) => step.skill_id)
    const skillsWithSteps = skillRows.map((s) => ({
      ...s,
      steps: (stepsBySkill.get(s.id) ?? []).map((st) => st.label),
    }))

    // Attach each template day's exercises.
    const pdays = must(planDays) as { key: string }[]
    const pexs = must(planExercises) as { day_key: string }[]
    const exercisesByDay = groupBy(pexs, (exercise) => exercise.day_key)
    const planTemplate = pdays.map((d) => ({
      ...d,
      exercises: exercisesByDay.get(d.key) ?? [],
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
