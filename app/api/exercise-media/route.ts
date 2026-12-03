import { apiError, json, withUser } from '@/lib/api/http'
import { NextResponse } from 'next/server'
import { createHash, randomUUID } from 'crypto'

export const dynamic = 'force-dynamic'

const normalize = (value: string) => value.toLocaleLowerCase('en').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
const uploadTypes: Record<string, { kind: 'image' | 'gif' | 'video'; ext: string; max: number }> = {
  'image/jpeg': { kind: 'image', ext: 'jpg', max: 12 * 1024 * 1024 },
  'image/png': { kind: 'image', ext: 'png', max: 12 * 1024 * 1024 },
  'image/webp': { kind: 'image', ext: 'webp', max: 12 * 1024 * 1024 },
  'image/gif': { kind: 'gif', ext: 'gif', max: 25 * 1024 * 1024 },
  'video/mp4': { kind: 'video', ext: 'mp4', max: 40 * 1024 * 1024 },
  'video/webm': { kind: 'video', ext: 'webm', max: 40 * 1024 * 1024 },
}

/** Resolve only an exact movement name. CrossFitOS media URLs are signed and
 * short-lived, so fetch them on demand instead of storing expired links. */
export async function GET(request: Request) {
  return withUser(async () => {
    const name = new URL(request.url).searchParams.get('name')?.trim().slice(0, 120)
    const key = process.env.CROSSFITOS_API_KEY
    if (!name || !key) return NextResponse.json({ media: null })

    const headers = { Authorization: `Bearer ${key}` }
    const search = await fetch(`https://crossfitos.com/api/v1/exercises?q=${encodeURIComponent(name)}&limit=50`, {
      headers,
      next: { revalidate: 6 * 60 * 60 },
    })
    if (!search.ok) return NextResponse.json({ media: null })
    const searchData = await search.json()
    const candidates = Array.isArray(searchData.data) ? searchData.data : []
    const matches = candidates.filter((exercise: { name?: string }) => normalize(exercise.name ?? '') === normalize(name))
    if (matches.length !== 1 || !matches[0].id) return NextResponse.json({ media: null })

    const detail = await fetch(`https://crossfitos.com/api/v1/exercises/${encodeURIComponent(matches[0].id)}`, {
      headers,
      next: { revalidate: 6 * 60 * 60 },
    })
    if (!detail.ok) return NextResponse.json({ media: null })
    const payload = await detail.json()
    const exercise = payload.data
    const frame = exercise.frames?.find((item: { name?: string }) => item.name === 'start') ?? exercise.frames?.[0]
    const media = {
      image_url: frame?.url ?? exercise.thumbnail?.url ?? null,
      video_url: exercise.clip?.url ?? null,
      video_poster_url: frame?.url ?? exercise.thumbnail?.url ?? null,
      media_source_url: `https://crossfitos.com/exercises/${encodeURIComponent(exercise.id)}`,
      media_license: 'CrossFitOS · CC BY-SA 4.0',
    }
    return NextResponse.json({ media }, { headers: { 'Cache-Control': 'private, max-age=1800' } })
  })
}

/** Upload a personal image/GIF/video for one catalog exercise. */
export async function POST(request: Request) {
  return withUser(async ({ supabase, userId }) => {
    const form = await request.formData().catch(() => null)
    const exerciseId = String(form?.get('exerciseId') ?? '').trim()
    const file = form?.get('file')
    if (!exerciseId || !(file instanceof File)) return apiError('Choose an exercise and a media file.', 400)
    const config = uploadTypes[file.type]
    if (!config) return apiError('Use JPG, PNG, WebP, GIF, MP4, or WebM.', 415)
    if (file.size > config.max) return apiError(`This file exceeds the ${Math.round(config.max / 1024 / 1024)} MB limit.`, 413)

    const { data: exercise, error: exerciseError } = await supabase.from('exercise_catalog').select('id').eq('id', exerciseId).maybeSingle()
    if (exerciseError) throw new Error(exerciseError.message)
    if (!exercise) return apiError('Exercise not found in the catalog.', 404)

    const { data: previous, error: previousError } = await supabase.from('user_exercise_media').select('*').eq('user_id', userId).eq('exercise_id', exerciseId).maybeSingle()
    if (previousError) throw new Error(`Exercise media setup is missing. Apply Supabase migrations 28 and 29 first. ${previousError.message}`)
    const bytes = new Uint8Array(await file.arrayBuffer())
    const contentHash = createHash('sha256').update(bytes).digest('hex')
    const oldItems = (previous?.media_items as Array<{ id: string; kind: 'image' | 'gif' | 'video'; url: string; path: string; content_hash?: string; created_at: string }> | undefined) ?? []
    if (oldItems.some((item) => item.content_hash === contentHash)) {
      return json({
        duplicate: true,
        media: { image_url: previous?.image_url, gif_url: previous?.gif_url, video_url: previous?.video_url },
        items: oldItems.map(({ id, kind, url, created_at }) => ({ id, kind, url, created_at })),
      })
    }

    const safeExerciseId = exerciseId.replace(/[^a-zA-Z0-9_-]/g, '_')
    const path = `${userId}/catalog/${safeExerciseId}/${randomUUID()}.${config.ext}`
    const bucket = supabase.storage.from('exercise-images')
    const uploaded = await bucket.upload(path, bytes, { contentType: file.type, upsert: false })
    if (uploaded.error) throw new Error(uploaded.error.message)
    const { data: publicFile } = bucket.getPublicUrl(path)
    const urlColumn = config.kind === 'image' ? 'image_url' : config.kind === 'gif' ? 'gif_url' : 'video_url'
    const pathColumn = config.kind === 'image' ? 'image_path' : config.kind === 'gif' ? 'gif_path' : 'video_path'
    const newItem = { id: randomUUID(), kind: config.kind, url: publicFile.publicUrl, path, content_hash: contentHash, created_at: new Date().toISOString() }
    const items = [...((previous?.media_items as typeof newItem[] | undefined) ?? []), newItem]
    const saved = await supabase.from('user_exercise_media').upsert({
      user_id: userId, exercise_id: exerciseId,
      image_url: null, image_path: null, gif_url: null, gif_path: null, video_url: null, video_path: null,
      [urlColumn]: publicFile.publicUrl, [pathColumn]: path, media_items: items, updated_at: newItem.created_at,
    }, { onConflict: 'user_id,exercise_id' })
    if (saved.error) {
      await bucket.remove([path])
      throw new Error(saved.error.message)
    }
    const current = { image_url: null, gif_url: null, video_url: null, [urlColumn]: publicFile.publicUrl }
    return json({ media: { image_url: current.image_url, gif_url: current.gif_url, video_url: current.video_url }, items: items.map(({ id, kind, url, created_at }) => ({ id, kind, url, created_at })), kind: config.kind })
  })
}

/** Remove one personal media item while preserving the other gallery items. */
export async function DELETE(request: Request) {
  return withUser(async ({ supabase, userId }) => {
    const params = new URL(request.url).searchParams
    const exerciseId = params.get('exerciseId')?.trim()
    const mediaId = params.get('mediaId')?.trim()
    if (!exerciseId || !mediaId) return apiError('Exercise and media item are required.', 400)
    const { data: previous, error } = await supabase.from('user_exercise_media').select('*').eq('user_id', userId).eq('exercise_id', exerciseId).maybeSingle()
    if (error) throw new Error(error.message)
    const items = (previous?.media_items ?? []) as Array<{ id: string; kind: 'image' | 'gif' | 'video'; url: string; path: string; created_at: string }>
    const removed = items.find((item) => item.id === mediaId)
    if (!removed) return apiError('That uploaded media item was not found.', 404)
    const remaining = items.filter((item) => item.id !== mediaId)
    const latest = remaining[remaining.length - 1]
    const nextFields = { image_url: null as string | null, image_path: null as string | null, gif_url: null as string | null, gif_path: null as string | null, video_url: null as string | null, video_path: null as string | null }
    if (latest) {
      const urlColumn = latest.kind === 'image' ? 'image_url' : latest.kind === 'gif' ? 'gif_url' : 'video_url'
      const pathColumn = latest.kind === 'image' ? 'image_path' : latest.kind === 'gif' ? 'gif_path' : 'video_path'
      nextFields[urlColumn] = latest.url
      nextFields[pathColumn] = latest.path
    }
    const update = remaining.length
      ? await supabase.from('user_exercise_media').update({ ...nextFields, media_items: remaining, updated_at: new Date().toISOString() }).eq('user_id', userId).eq('exercise_id', exerciseId)
      : await supabase.from('user_exercise_media').delete().eq('user_id', userId).eq('exercise_id', exerciseId)
    if (update.error) throw new Error(update.error.message)
    if (removed.path) await supabase.storage.from('exercise-images').remove([removed.path])
    const { data: fallback } = await supabase.from('exercise_catalog').select('image_url,gif_url,video_url,video_poster_url').eq('id', exerciseId).maybeSingle()
    const primary = latest ? { image_url: latest.kind === 'image' ? latest.url : null, gif_url: latest.kind === 'gif' ? latest.url : null, video_url: latest.kind === 'video' ? latest.url : null } : null
    return json({
      media: {
        image_url: primary?.image_url ?? fallback?.image_url ?? null,
        gif_url: primary?.gif_url ?? fallback?.gif_url ?? null,
        video_url: primary?.video_url ?? fallback?.video_url ?? null,
        video_poster_url: primary?.video_url ? null : fallback?.video_poster_url ?? null,
      },
      items: remaining.map(({ id, kind, url, created_at }) => ({ id, kind, url, created_at })),
      user_uploaded_media: remaining.length > 0,
    })
  })
}
