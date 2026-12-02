'use client'

import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api/client'
import { ExerciseLibraryItem, exerciseCommonMistakes, exerciseHowToSteps, relatedExerciseLabel } from '@/lib/exerciseCatalog'
import { Icons } from '@/components/icons'
import { Badge, Card, CardHeader, PageHeader } from '@/components/ui'
import type { WorkoutLog } from '@/store/types'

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

  return (
    <div className="pb-24">
      <Link href={libraryHref} className="mb-4 inline-flex items-center gap-2 text-sm text-muted transition hover:text-lime">
        <Icons.ArrowRight size={15} className="rotate-180" /> Exercise Library
      </Link>
      <PageHeader title={exercise.name} subtitle={(exercise.categories ?? [exercise.category]).join(' · ')} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,.8fr)]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="relative grid min-h-48 place-items-center bg-gradient-to-br from-lime/10 via-ink-700 to-ink-800 p-6 sm:min-h-64">
              {exercise.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={exercise.image_url} alt={exercise.name} className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div className="grid h-20 w-20 place-items-center rounded-3xl border border-lime/20 bg-ink-700/90 text-lime shadow-card"><Icons.Dumbbell size={34} /></div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-900/90 to-transparent p-4 pt-12">
                <div className="flex flex-wrap gap-2">
                  <Badge tone={exercise.difficulty === 'Elite' || exercise.difficulty === 'Advanced' ? 'amber' : exercise.difficulty === 'Beginner' ? 'blue' : 'muted'}>{exercise.difficulty}</Badge>
                  {(exercise.equipment?.length ? exercise.equipment : ['Bodyweight']).map((item) => <Badge key={item}>{item}</Badge>)}
                  <Badge tone="lime">{exercise.movement_pattern.replace(/_/g, ' ')}</Badge>
                </div>
              </div>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
              <Metric label="Training target" value={`${exercise.default_sets} × ${metricTarget}`} />
              <Metric label="Rest" value={`${exercise.rest_seconds} sec`} />
              <Metric label="Exercise type" value={exercise.exercise_type.replace(/_/g, ' ')} />
            </div>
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

          {exercise.video_url && (
            <Card className="p-4 sm:p-5">
              <CardHeader title="Video reference" icon="Play" />
              <a href={exercise.video_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-lime hover:text-lime-300">Open video reference<Icons.ArrowRight size={14} /></a>
            </Card>
          )}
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
