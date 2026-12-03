'use client'

import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api/client'
import { ExerciseLibraryItem, exerciseCommonMistakes, exerciseHowToSteps, relatedExerciseLabel, type UserExerciseMediaItem } from '@/lib/exerciseCatalog'
import { Icons } from '@/components/icons'
import { Badge, Card, CardHeader, PageHeader } from '@/components/ui'
import type { WorkoutLog } from '@/store/types'
import { ExerciseMedia } from '@/components/ExerciseMedia'
import { isAdvancedSkillExercise } from '@/lib/exerciseVisual'

const skillHref = (id: string) => `/skills/${encodeURIComponent(id)}`
const exerciseKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '')

export default function ExerciseDetail() {
  const params = useParams<{ id: string }>()
  const id = decodeURIComponent(params.id)
  const searchParams = useSearchParams()
  const returnQuery = searchParams.toString()
  const libraryHref = returnQuery ? `/exercises?${returnQuery}` : '/exercises'
  const [exercises, setExercises] = useState<ExerciseLibraryItem[]>([])
  const [sessionLogs, setSessionLogs] = useState<WorkoutLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [uploadingMedia, setUploadingMedia] = useState(false)
  const [mediaMessage, setMediaMessage] = useState('')
  const mediaInput = useRef<HTMLInputElement>(null)
  const mediaGallery = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    Promise.all([api.catalog(), api.getSessions().catch(() => ({ logs: [] }))])
      .then(([catalog, sessions]) => {
        if (!active) return
        setExercises((catalog.exercises ?? []) as ExerciseLibraryItem[])
        setSessionLogs((sessions.logs ?? []) as WorkoutLog[])
      })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Could not load this exercise.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const exercise = useMemo(() => exercises.find((item) => item.id === id), [exercises, id])
  const relationGroups = useMemo(() => {
    if (!exercise) return []
    const groups = new Map<string, ExerciseLibraryItem['related_exercises']>()
    for (const link of exercise.related_exercises ?? []) {
      const label = relatedExerciseLabel(link)
      groups.set(label, [...(groups.get(label) ?? []), link])
    }
    return [...groups.entries()]
  }, [exercise])
  const usage = useMemo(() => {
    if (!exercise) return null
    const sessions = sessionLogs.flatMap((log) => {
      const records = log.exercises.filter((item) => item.exerciseId === exercise.id || exerciseKey(item.name) === exerciseKey(exercise.name))
      if (!records.some((item) => !item.skipped && item.sets.some((set) => set.done))) return []
      return [{ log, records, sets: records.flatMap((item) => item.sets).filter((set) => set.done) }]
    })
    const completedSets = sessions.flatMap((session) => session.sets)
    return {
      sessions,
      count: sessions.length,
      sets: completedSets.length,
      reps: completedSets.reduce((total, set) => total + (set.reps ?? 0), 0),
      hold: completedSets.reduce((total, set) => total + (set.holdSeconds ?? 0), 0),
      lastDate: sessions.map((session) => session.log.date).sort().slice(-1)[0] ?? null,
    }
  }, [exercise, sessionLogs])

  async function uploadExerciseMedia(fileList?: FileList | null) {
    if (!exercise || !fileList?.length) return
    const files = Array.from(fileList)
    let savedCount = 0
    let duplicateCount = 0
    setUploadingMedia(true)
    setMediaMessage('')
    try {
      for (const file of files) {
        const form = new FormData()
        form.set('exerciseId', exercise.id)
        form.set('file', file)
        const response = await fetch('/api/exercise-media', { method: 'POST', body: form })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || `Could not upload ${file.name}.`)
        if (result.duplicate) duplicateCount += 1
        else savedCount += 1
        setExercises((items) => items.map((item) => item.id === exercise.id ? {
          ...item, ...result.media, video_poster_url: null, media_source_url: null, media_license: null,
          user_uploaded_media: true, user_media_items: result.items as UserExerciseMediaItem[],
        } : item))
      }
      const refreshedCatalog = await api.refreshCatalog().catch(() => null)
      if (refreshedCatalog) setExercises((refreshedCatalog.exercises ?? []) as ExerciseLibraryItem[])
      window.dispatchEvent(new Event('exercise-media-updated'))
      setMediaMessage(`${savedCount} ${savedCount === 1 ? 'item saved' : 'items saved'}${duplicateCount ? ` · ${duplicateCount} exact ${duplicateCount === 1 ? 'duplicate was' : 'duplicates were'} skipped` : ''}. Swipe or scroll the gallery to browse them.`)
    } catch (uploadError) {
      setMediaMessage(uploadError instanceof Error ? uploadError.message : 'Could not upload this file.')
    } finally {
      setUploadingMedia(false)
      if (mediaInput.current) mediaInput.current.value = ''
    }
  }

  async function removeExerciseMedia(mediaId: string) {
    if (!exercise) return
    setUploadingMedia(true)
    setMediaMessage('')
    try {
      const response = await fetch(`/api/exercise-media?exerciseId=${encodeURIComponent(exercise.id)}&mediaId=${encodeURIComponent(mediaId)}`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not remove uploaded media.')
      setExercises((items) => items.map((item) => item.id === exercise.id ? {
        ...item,
        ...result.media,
        user_uploaded_media: result.user_uploaded_media,
        user_media_items: result.items as UserExerciseMediaItem[],
      } : item))
      const refreshedCatalog = await api.refreshCatalog().catch(() => null)
      if (refreshedCatalog) setExercises((refreshedCatalog.exercises ?? []) as ExerciseLibraryItem[])
      window.dispatchEvent(new Event('exercise-media-updated'))
      setMediaMessage('Media item removed.')
    } catch (removeError) {
      setMediaMessage(removeError instanceof Error ? removeError.message : 'Could not remove uploaded media.')
    } finally {
      setUploadingMedia(false)
    }
  }

  if (loading) return <Card className="h-64 animate-pulse" />
  if (error) return <Card className="p-5 text-sm text-red-300">{error}</Card>
  if (!exercise) return (
    <Card className="p-8 text-center">
      <h1 className="text-lg font-semibold text-white">Exercise not found</h1>
      <p className="mt-1 text-sm text-muted">This exercise may have been removed from the catalog.</p>
      <Link href="/exercises" className="mt-4 inline-flex text-sm font-semibold text-lime hover:text-lime-300">Back to Exercise Library</Link>
    </Card>
  )

  const metricTarget = exercise.metric === 'hold' || exercise.metric === 'duration'
    ? `${exercise.default_hold ?? '—'} sec`
    : `${exercise.default_reps ?? '—'} ${exercise.metric}`
  const howTo = exerciseHowToSteps(exercise)
  const commonMistakes = exerciseCommonMistakes(exercise)
  const uploadedMediaItems = (exercise.user_media_items ?? []).filter((item, index, items) => items.findIndex((candidate) => candidate.url === item.url) === index)
  const gallerySlides = [{ id: 'library-default', source: 'library' as const }, ...uploadedMediaItems.map((item) => ({ id: item.id, source: 'upload' as const, item }))]

  return (
    <div className="pb-24">
      <Link href={libraryHref} className="mb-4 inline-flex items-center gap-2 text-sm text-muted transition hover:text-lime">
        <Icons.ArrowRight size={15} className="rotate-180" /> Exercise Library
      </Link>
      <PageHeader title={exercise.name} subtitle={(exercise.categories ?? [exercise.category]).join(' · ')} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,.8fr)]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="relative aspect-video min-h-48 bg-ink-900 sm:min-h-64">
              {uploadedMediaItems.length ? (
                <div ref={mediaGallery} className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth">
                  {gallerySlides.map((slide, index) => (
                    <div key={slide.id} className="relative h-full w-full shrink-0 snap-center">
                      {slide.source === 'library' ? (
                        <ExerciseMedia media={exercise.library_media ?? exercise} title={exercise.name} movementPattern={exercise.movement_pattern} preferPose={isAdvancedSkillExercise(exercise.name, exercise.difficulty, exercise.categories)} className="absolute inset-0" />
                      ) : (
                        <ExerciseMedia media={{
                          image_url: slide.item.kind === 'image' ? slide.item.url : null,
                          gif_url: slide.item.kind === 'gif' ? slide.item.url : null,
                          video_url: slide.item.kind === 'video' ? slide.item.url : null,
                          user_uploaded_media: true,
                        }} title={exercise.name} movementPattern={exercise.movement_pattern} className="absolute inset-0" />
                      )}
                      {slide.source === 'upload' && <button type="button" onClick={() => void removeExerciseMedia(slide.item.id)} disabled={uploadingMedia} aria-label={`Remove uploaded media ${index}`} className="absolute left-3 top-3 z-10 rounded-lg border border-white/15 bg-black/70 p-2 text-white backdrop-blur transition hover:text-red-300 disabled:opacity-50"><Icons.Trash2 size={15} /></button>}
                      <span className="absolute right-3 top-3 z-10 rounded-lg border border-white/15 bg-black/70 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur">{slide.source === 'library' ? 'Repository / provider demo' : 'Your upload'} · {index + 1} / {gallerySlides.length}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <ExerciseMedia media={exercise} title={exercise.name} movementPattern={exercise.movement_pattern} preferPose={isAdvancedSkillExercise(exercise.name, exercise.difficulty, exercise.categories)} className="absolute inset-0" />
              )}
              {uploadedMediaItems.length > 1 && <>
                <button type="button" onClick={() => mediaGallery.current?.scrollBy({ left: -mediaGallery.current.clientWidth, behavior: 'smooth' })} aria-label="Previous demonstration" className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/20 bg-black/70 p-2 text-white backdrop-blur hover:bg-black"><Icons.ArrowRight size={17} className="rotate-180" /></button>
                <button type="button" onClick={() => mediaGallery.current?.scrollBy({ left: mediaGallery.current.clientWidth, behavior: 'smooth' })} aria-label="Next demonstration" className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/20 bg-black/70 p-2 text-white backdrop-blur hover:bg-black"><Icons.ArrowRight size={17} /></button>
              </>}
              {uploadingMedia && <div role="status" aria-live="polite" className="absolute inset-0 z-20 grid place-items-center bg-ink-900/80 p-4 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-ink-800/90 px-6 py-5 shadow-2xl">
                  <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-lime" />
                  <span className="text-sm font-semibold text-white">Updating exercise media…</span>
                  <span className="h-1.5 w-36 animate-pulse rounded-full bg-white/15" />
                </div>
              </div>}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3 sm:px-5">
              <Badge tone={exercise.difficulty === 'Elite' || exercise.difficulty === 'Advanced' ? 'amber' : exercise.difficulty === 'Beginner' ? 'blue' : 'muted'}>{exercise.difficulty}</Badge>
              {(exercise.equipment?.length ? exercise.equipment : ['Bodyweight']).map((item) => <Badge key={item}>{item}</Badge>)}
              <Badge tone="lime">{exercise.movement_pattern.replace(/_/g, ' ')}</Badge>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
              <Metric label="Training target" value={`${exercise.default_sets} × ${metricTarget}`} />
              <Metric label="Rest" value={`${exercise.rest_seconds} sec`} />
              <Metric label="Exercise type" value={exercise.exercise_type.replace(/_/g, ' ')} />
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <CardHeader title="Exercise demonstration media" subtitle="Add your own photo, animated GIF, or short video. Your upload is reused across this exercise everywhere in the app." icon="Upload" />
            <input ref={mediaInput} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" className="sr-only" onChange={(event) => void uploadExerciseMedia(event.target.files)} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" disabled={uploadingMedia} onClick={() => mediaInput.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-lime px-3.5 text-sm font-semibold text-ink-900 transition hover:bg-lime-300 disabled:cursor-wait disabled:opacity-60">
                <Icons.Upload size={15} />{uploadingMedia ? 'Saving…' : uploadedMediaItems.length ? 'Add more media' : 'Upload media'}
              </button>
              <span className="text-[11px] text-muted-soft">Select multiple files · JPG, PNG, WebP (12 MB), GIF (25 MB), MP4 or WebM (40 MB) each</span>
            </div>
            {mediaMessage && <p role="status" className="mt-3 text-xs text-muted">{mediaMessage}</p>}
          </Card>

          <Card className="p-4 sm:p-5">
            <CardHeader title="Step-by-step form" icon="BookOpen" />
            <p className="mt-3 text-sm leading-relaxed text-muted">{exercise.instructions || exercise.notes || `Use this guide to practice ${exercise.name} with controlled form.`}</p>
            <ol className="mt-4 space-y-3">
              {howTo.map((step, index) => {
                const splitAt = step.indexOf(':')
                const label = splitAt > 0 ? step.slice(0, splitAt) : `Step ${index + 1}`
                const detail = splitAt > 0 ? step.slice(splitAt + 1).trim() : step
                return (
                  <li key={`${index}-${step}`} className="flex items-start gap-3 text-sm leading-relaxed text-muted">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-lime/25 bg-lime/10 text-[11px] font-bold text-lime">{index + 1}</span>
                    <span><strong className="font-semibold text-white">{label}:</strong> {detail}</span>
                  </li>
                )
              })}
            </ol>
            <div className="mt-6 border-t border-line pt-4">
              <h2 className="text-sm font-semibold text-white">Common mistakes to avoid</h2>
              <ul className="mt-3 space-y-2">
                {commonMistakes.map((mistake) => <li key={mistake} className="flex items-start gap-2 text-sm leading-relaxed text-muted"><Icons.X size={15} className="mt-0.5 shrink-0 text-amber-300" />{mistake}</li>)}
              </ul>
            </div>
            {exercise.technique_cues?.length > 0 && (
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {exercise.technique_cues.map((cue) => <li key={cue} className="flex items-start gap-2 text-sm text-muted"><Icons.Check size={15} className="mt-0.5 shrink-0 text-lime" />{cue}</li>)}
              </ul>
            )}
            {exercise.safety_notes && <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-200/80">{exercise.safety_notes}</p>}
          </Card>

          {relationGroups.length > 0 && (
            <Card className="p-4 sm:p-5">
              <CardHeader title="Related exercise map" subtitle="Open a related movement to keep exploring the progression." icon="Network" />
              <div className="mt-4 space-y-4">
                {relationGroups.map(([label, links]) => (
                  <section key={label}>
                    <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-soft">{label}</h2>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {links.map((link) => (
                        <Link key={`${link.id}-${link.relationship_type}-${link.direction}`} href={`/exercises/${encodeURIComponent(link.id)}`} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-line bg-ink-700/70 px-3 py-2.5 transition hover:border-lime/30 hover:bg-ink-600">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-white">{link.name}</span>
                            <span className="mt-0.5 block truncate text-[11px] text-muted-soft">{link.category}{link.notes ? ` · ${link.notes}` : ''}</span>
                          </span>
                          <Icons.ArrowRight size={15} className="shrink-0 text-muted" />
                        </Link>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </Card>
          )}
        </div>

        <aside className="space-y-4">
          <Card className="p-4 sm:p-5">
            <CardHeader title="Your exercise history" subtitle="Actual completed sets from every logged workout source." icon="BarChart3" />
            {usage?.count ? (
              <>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Metric label="Sessions" value={String(usage.count)} />
                  <Metric label="Completed sets" value={String(usage.sets)} />
                  {usage.reps > 0 && <Metric label="Total reps" value={String(usage.reps)} />}
                  {usage.hold > 0 && <Metric label="Time held" value={`${Math.floor(usage.hold / 60)}m ${usage.hold % 60}s`} />}
                </div>
                {usage.lastDate && <p className="mt-3 text-[11px] text-muted">Last trained {usage.lastDate}</p>}
                <ul className="mt-3 divide-y divide-line">
                  {usage.sessions.slice(0, 4).map(({ log, records }) => {
                    const actual = records.flatMap((record) => record.sets.filter((set) => set.done).map((set) =>
                      record.metric === 'hold' || record.metric === 'duration' ? `${set.holdSeconds ?? 0}s` : `${set.reps ?? 0} ${record.metric === 'distance' ? 'distance' : 'reps'}`
                    )).join(' · ')
                    return <li key={`${log.id}-${exercise.id}`} className="py-2">
                      <div className="flex items-start justify-between gap-3 text-[11px]"><span className="min-w-0 truncate font-medium text-white">{log.title}</span><time className="shrink-0 text-muted-soft">{log.date}</time></div>
                      <p className="mt-1 break-words text-[10px] text-lime">{actual || 'Session recorded'}</p>
                    </li>
                  })}
                </ul>
                <Link href="/history" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-lime hover:underline">View all training history<Icons.ArrowRight size={13} /></Link>
              </>
            ) : <p className="mt-3 text-sm text-muted">No logged sets yet. Completed sessions will appear here.</p>}
          </Card>

          <Card className="p-4 sm:p-5">
            <CardHeader title="Movement details" icon="Activity" />
            <div className="mt-4 space-y-4">
              <TagList title="Category" values={exercise.categories ?? [exercise.category]} />
              <TagList title="Primary muscles" values={exercise.primary_muscles ?? []} />
              <TagList title="Secondary muscles" values={exercise.secondary_muscles ?? []} />
              <TagList title="Equipment" values={exercise.equipment?.length ? exercise.equipment : ['Bodyweight / no special equipment']} />
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <CardHeader title="Related skills" subtitle="Exercises connected to your existing Skills Lab." icon="Sparkles" />
            {exercise.related_skills?.length ? (
              <div className="mt-3 space-y-2">
                {exercise.related_skills.map((related) => (
                  <div key={related.id} className="rounded-xl border border-line bg-ink-800/40 p-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={skillHref(related.id)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime hover:underline">
                      {related.name}<Icons.ArrowRight size={12} />
                    </Link>
                    <span className="text-[10px] capitalize text-muted-soft">{related.relationship_type.replace(/_/g, ' ')}</span>
                    </div>
                    {related.rationale && <p className="mt-1 text-[11px] text-muted">{related.rationale}</p>}
                  </div>
                ))}
              </div>
            ) : <p className="mt-3 text-sm text-muted">No skill relationship is recorded for this exercise yet.</p>}
          </Card>

        </aside>
      </div>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-line bg-ink-700/60 p-3"><div className="text-[10px] font-semibold uppercase tracking-wide text-muted-soft">{label}</div><div className="mt-1 text-sm font-semibold text-white">{value}</div></div>
}

function TagList({ title, values }: { title: string; values: string[] }) {
  return <div><div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-soft">{title}</div><div className="flex flex-wrap gap-1.5">{values.length ? values.map((value) => <Badge key={value}>{value}</Badge>) : <span className="text-xs text-muted">Not specified</span>}</div></div>
}
