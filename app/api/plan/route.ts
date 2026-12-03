// ============================================================================
// GET /api/plan           — weekly split as day → sections[] → exercises[]
// PUT /api/plan { plan }  — replace the whole plan (sections + exercises + images)
//
// Day      = { key, label, title, focus, isRest, sections: Section[] }
// Section  = { id?, name, exercises: Exercise[] }
// Exercise = { id?, name, metric, sets, reps?, holdSeconds?, restSeconds,
//              weightKg?, notes?, skillTag?, imageUrl? }
// ============================================================================
import { randomUUID } from 'crypto'
import { withUser, json, readJson, must } from '@/lib/api/http'

export const dynamic = 'force-dynamic'

function mapExercise(e: any, catalog?: any, uploaded?: any) {
  return {
    id: e.id, name: e.name, metric: e.metric, sets: e.sets, reps: e.reps ?? undefined,
    holdSeconds: e.hold_seconds ?? undefined, restSeconds: e.rest_seconds,
    weightKg: e.weight_kg ?? undefined, notes: e.notes ?? undefined,
    skillTag: e.skill_tag ?? undefined,
    imageUrl: uploaded ? uploaded.image_url ?? undefined : catalog?.image_url ?? e.image_url ?? undefined,
    gifUrl: uploaded ? uploaded.gif_url ?? undefined : catalog?.gif_url ?? e.gif_url ?? undefined,
    videoUrl: uploaded ? uploaded.video_url ?? undefined : catalog?.video_url ?? e.video_url ?? undefined,
    videoPosterUrl: uploaded ? undefined : catalog?.video_poster_url ?? e.video_poster_url ?? undefined,
    movementPattern: catalog?.movement_pattern ?? undefined, userUploadedMedia: Boolean(uploaded),
    libraryMedia: catalog ? {
      image_url: catalog.image_url, gif_url: catalog.gif_url, video_url: catalog.video_url,
      video_poster_url: catalog.video_poster_url, media_source_url: catalog.media_source_url, media_license: catalog.media_license,
    } : undefined,
  }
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
    const [days, sections, exs, catalogResult, uploadedMediaResult] = await Promise.all([
      supabase.from('user_plan_days').select('*').eq('user_id', userId).order('sort'),
      supabase.from('user_plan_sections').select('*').eq('user_id', userId).order('sort'),
      supabase.from('user_plan_exercises').select('*').eq('user_id', userId).order('sort'),
      supabase.from('exercise_catalog').select('id,name,image_url,gif_url,video_url,video_poster_url,media_source_url,media_license,movement_pattern'),
      supabase.from('user_exercise_media').select('*').eq('user_id', userId),
    ])
    const catalogRows = catalogResult.data ?? []
    const uploadedMediaById = new Map((uploadedMediaResult.data ?? []).map((row: any) => [row.exercise_id, row]))
    const mediaById = new Map(catalogRows.map((row: any) => [row.id, row]))
    const mediaByName = new Map(catalogRows.map((row: any) => [row.name.trim().toLowerCase(), row]))
    const mapWithMedia = (exercise: any) => mapExercise(
      exercise,
      mediaById.get(exercise.id) ?? mediaByName.get(exercise.name.trim().toLowerCase()),
      uploadedMediaById.get(exercise.id) ?? uploadedMediaById.get(catalogRows.find((row: any) => row.name.trim().toLowerCase() === exercise.name.trim().toLowerCase())?.id),
    )
    const secRows = must(sections) as any[]
    const exRows = must(exs) as any[]
    const sectionsByDay = groupBy(secRows, (row) => row.day_key)
    const exercisesByDay = groupBy(exRows, (row) => row.day_key)
    const exercisesBySection = groupBy(exRows.filter((row) => row.section_id), (row) => row.section_id)

    const plan = (must(days) as any[]).map((d) => {
      const daySecs = sectionsByDay.get(d.key) ?? []
      const builtSections = daySecs.map((s) => ({
        id: s.id, name: s.name,
        exercises: (exercisesBySection.get(s.id) ?? []).filter((e) => e.day_key === d.key).map(mapWithMedia),
      }))
      // Any exercises not attached to a known section → a trailing "Exercises" group.
      const daySectionIds = new Set(daySecs.map((section) => section.id))
      const orphan = (exercisesByDay.get(d.key) ?? []).filter((e) => !daySectionIds.has(e.section_id))
      if (orphan.length) {
        builtSections.push({ id: `${d.key}-unsectioned`, name: 'Exercises', exercises: orphan.map(mapWithMedia) })
      }
      return { key: d.key, label: d.label, title: d.title, focus: d.focus, isRest: d.is_rest, sections: builtSections }
    })

    return json({ plan })
  })
}

export async function PUT(req: Request) {
  return withUser(async ({ supabase, userId }) => {
    const { plan } = await readJson<{ plan: any[] }>(req)
    if (!Array.isArray(plan)) throw new Error('`plan` array is required.')

    // Replace wholesale — sections & exercises cascade from the days delete.
    const del = await supabase.from('user_plan_days').delete().eq('user_id', userId)
    if (del.error) throw new Error(del.error.message)

    const dayRows = plan.map((d, i) => ({
      user_id: userId, key: d.key, label: d.label, title: d.title ?? '',
      focus: d.focus ?? '', is_rest: !!d.isRest, sort: i + 1,
    }))
    if (dayRows.length) {
      const r = await supabase.from('user_plan_days').insert(dayRows)
      if (r.error) throw new Error(r.error.message)
    }

    const sectionRows: any[] = []
    const exRows: any[] = []
    for (const d of plan) {
      ;(d.sections ?? []).forEach((s: any, si: number) => {
        const sectionId = s.id || randomUUID()
        sectionRows.push({ user_id: userId, id: sectionId, day_key: d.key, name: s.name ?? 'Section', sort: si + 1 })
        ;(s.exercises ?? []).forEach((e: any, ei: number) => {
          const row: Record<string, any> = {
            user_id: userId, day_key: d.key, section_id: sectionId, sort: ei + 1,
            name: e.name, metric: e.metric, sets: e.sets ?? 3, reps: e.reps ?? null,
            hold_seconds: e.holdSeconds ?? null, rest_seconds: e.restSeconds ?? 90,
            weight_kg: e.weightKg ?? null, notes: e.notes ?? null,
            skill_tag: e.skillTag ?? null, image_url: e.imageUrl ?? null,
            gif_url: e.gifUrl ?? null, video_url: e.videoUrl ?? null, video_poster_url: e.videoPosterUrl ?? null,
          }
          if (e.id) row.id = e.id
          exRows.push(row)
        })
      })
    }
    if (sectionRows.length) {
      const r = await supabase.from('user_plan_sections').insert(sectionRows)
      if (r.error) throw new Error(r.error.message)
    }
    if (exRows.length) {
      const r = await supabase.from('user_plan_exercises').insert(exRows)
      if (r.error) throw new Error(r.error.message)
    }
    return json({ ok: true })
  })
}
