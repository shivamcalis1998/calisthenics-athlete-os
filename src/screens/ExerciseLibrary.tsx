'use client'

import { combineForm, formLabel } from '@/lib/formHistory'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api/client'
import { exercisePrimaryVisual, type ExerciseLibraryItem } from '@/lib/exerciseCatalog'
import { Icons } from '@/components/icons'
import { Badge, Card, Input, PageHeader, Select } from '@/components/ui'
import { cacheGet, cacheSet } from '@/lib/cache'
import { buildAdaptiveSession, type RecoverySnapshot, type RecentWorkout } from '@/lib/adaptiveCoach'
import { type PlanDay, type PlanExercise } from '@/lib/plan'
import { ExerciseMedia } from '@/components/ExerciseMedia'
import { isAdvancedSkillExercise } from '@/lib/exerciseVisual'
import type { Skill, WorkoutLog } from '@/store/types'
import WorkoutMode from '@/components/WorkoutMode'
import { toast } from '@/components/Toast'

const localISODate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '')

function linkedSkill(exercise: ExerciseLibraryItem, skills: Skill[]): string | undefined {
  return linkedSkills(exercise, skills)[0]
}

function linkedSkills(exercise: ExerciseLibraryItem, skills: Skill[]): string[] {
  const references = [
    ...(exercise.related_skills ?? []).flatMap((item) => [item.id, item.name]),
    ...(exercise.skill_tags ?? []),
    exercise.skill_tag ?? '',
  ].map(normalize).filter(Boolean)
  return skills.filter((skill) => references.some((reference) => reference === normalize(skill.id) || reference === normalize(skill.name))).map((skill) => skill.id)
}

function makeLibrarySession(selected: ExerciseLibraryItem[], skills: Skill[], title: string): PlanDay {
  const groups = new Map<string, PlanExercise[]>()
  selected.forEach((exercise) => {
    const section = exercise.primary_muscles?.[0] || exercise.categories?.[0] || exercise.category || 'Other'
    const planExercise: PlanExercise = {
      id: exercise.id,
      name: exercise.name,
      metric: exercise.metric,
      sets: Math.max(1, exercise.default_sets || 1),
      reps: exercise.default_reps ?? undefined,
      holdSeconds: exercise.default_hold ?? undefined,
      restSeconds: exercise.rest_seconds || 0,
      notes: exercise.notes ?? undefined,
      skillTag: linkedSkill(exercise, skills),
      imageUrl: exercise.image_url ?? undefined,
      gifUrl: exercise.gif_url ?? undefined,
      videoUrl: exercise.video_url ?? undefined,
      videoPosterUrl: exercise.video_poster_url ?? undefined,
      movementPattern: exercise.movement_pattern,
      userUploadedMedia: exercise.user_uploaded_media,
    }
    groups.set(section, [...(groups.get(section) ?? []), planExercise])
  })
  const sections = [...groups.entries()].map(([name, exercises]) => ({
    id: `skill-lab-${normalize(name) || 'other'}`,
    name,
    exercises,
  }))
  const focus = sections.map((section) => section.name).join(' · ')
  return { key: 'skill-lab', label: 'Skill Lab', title, focus, isRest: false, sections }
}

export default function ExerciseLibrary() {
  const [exercises, setExercises] = useState<ExerciseLibraryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>(() => cacheGet<string[]>('exercise-library-selection') ?? [])
  const [activeWorkout, setActiveWorkout] = useState<PlanDay | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [lastSession, setLastSession] = useState<WorkoutLog | null>(null)
  const [sessionLogs, setSessionLogs] = useState<WorkoutLog[]>([])
  const practice = useMemo(() => {
    const byName = new Map<string, ReturnType<typeof combineForm>>()
    for (const log of sessionLogs) for (const ex of log.exercises) {
      const key = ex.name.trim().toLowerCase()
      byName.set(key, combineForm([byName.get(key), ex.form]))
    }
    return byName
  }, [sessionLogs])
  const [progressionUpdates, setProgressionUpdates] = useState<string[]>([])
  const [trackedSkills, setTrackedSkills] = useState<string[]>([])
  const [progressionBaseline, setProgressionBaseline] = useState<Record<string, boolean[]>>({})
  const [workoutLaunchAt, setWorkoutLaunchAt] = useState(0)
  const searchParams = useSearchParams()
  const urlQuery = searchParams.get('q') ?? ''
  const [query, setQuery] = useState(urlQuery)
  useEffect(() => { setQuery(urlQuery) }, [urlQuery])
  const category = searchParams.get('category') ?? ''
  const difficulty = searchParams.get('difficulty') ?? ''
  const equipment = searchParams.get('equipment') ?? ''
  const muscle = searchParams.get('muscle') ?? ''
  const skill = searchParams.get('skill') ?? ''
  const filterQuery = searchParams.toString()

  const setFilter = useCallback((key: string, value: string) => {
    const next = new URLSearchParams(window.location.search)
    if (value) next.set(key, value)
    else next.delete(key)
    const queryString = next.toString()
    window.history.replaceState(null, '', queryString ? `/exercises?${queryString}` : '/exercises')
  }, [])

  const clearFilters = useCallback(() => { setQuery(''); window.history.replaceState(null, '', '/exercises') }, [])

  useEffect(() => {
    let active = true
    Promise.all([api.catalog(), api.getSessions().catch(() => ({ logs: [] }))])
      .then(([catalog, sessions]) => {
        if (!active) return
        setExercises((catalog.exercises ?? []) as ExerciseLibraryItem[])
        setSessionLogs((sessions.logs ?? []) as WorkoutLog[])
      })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Could not load the exercise library.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const refreshMedia = () => {
      void api.refreshCatalog().then((catalog) => setExercises((catalog.exercises ?? []) as ExerciseLibraryItem[])).catch(() => undefined)
    }
    window.addEventListener('exercise-media-updated', refreshMedia)
    return () => window.removeEventListener('exercise-media-updated', refreshMedia)
  }, [])

  const options = useMemo(() => {
    const categories = new Set<string>()
    const equipmentOptions = new Set<string>()
    const muscleOptions = new Set<string>()
    const skills = new Set<string>()
    exercises.forEach((exercise) => {
      ;(exercise.categories ?? [exercise.category]).forEach((value) => value && categories.add(value))
      ;(exercise.equipment ?? []).forEach((value) => value && equipmentOptions.add(value))
      ;[...(exercise.primary_muscles ?? []), ...(exercise.secondary_muscles ?? [])].forEach((value) => value && muscleOptions.add(value))
      ;(exercise.related_skills ?? []).forEach((value) => value.name && skills.add(value.name))
    })
    return {
      categories: [...categories].sort(),
      equipment: [...equipmentOptions].sort(),
      muscles: [...muscleOptions].sort(),
      skills: [...skills].sort(),
    }
  }, [exercises])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return exercises.filter((exercise) => {
      const categories = exercise.categories ?? [exercise.category]
      const allMuscles = [...(exercise.primary_muscles ?? []), ...(exercise.secondary_muscles ?? [])]
      const matchesQuery = !q || [
        exercise.name, exercise.category, exercise.movement_pattern,
        ...(categories ?? []), ...(exercise.equipment ?? []), ...allMuscles,
        ...(exercise.related_skills ?? []).map((related) => related.name),
      ].some((value) => value?.toLowerCase().includes(q))
      return matchesQuery
        && (!category || categories.includes(category))
        && (!difficulty || exercise.difficulty === difficulty)
        && (!equipment || (exercise.equipment ?? []).includes(equipment))
        && (!muscle || allMuscles.includes(muscle))
        && (!skill || (exercise.related_skills ?? []).some((related) => related.name === skill))
    })
  }, [exercises, query, category, difficulty, equipment, muscle, skill])

  const selectedExercises = useMemo(() => selectedIds.flatMap((id) => {
    const exercise = exercises.find((item) => item.id === id)
    return exercise ? [exercise] : []
  }), [exercises, selectedIds])
  const usageByExercise = useMemo(() => {
    const byId = new Map(exercises.map((exercise) => [exercise.id, exercise.id]))
    const byName = new Map<string, string[]>()
    for (const exercise of exercises) {
      const key = normalize(exercise.name)
      const ids = byName.get(key) ?? []
      ids.push(exercise.id)
      byName.set(key, ids)
    }
    const totals = new Map(exercises.map((exercise) => [exercise.id, { sessions: 0, sets: 0, reps: 0, hold: 0, lastDate: null as string | null }]))
    for (const log of sessionLogs) {
      const perExercise = new Map<string, { valid: boolean; sets: WorkoutLog['exercises'][number]['sets'] }>()
      for (const item of log.exercises) {
        const ids = new Set<string>()
        if (item.exerciseId && byId.has(item.exerciseId)) ids.add(item.exerciseId)
        for (const id of byName.get(normalize(item.name)) ?? []) ids.add(id)
        const doneSets = item.sets.filter((set) => set.done)
        for (const id of ids) {
          const current = perExercise.get(id) ?? { valid: false, sets: [] }
          current.valid ||= !item.skipped && doneSets.length > 0
          current.sets.push(...doneSets)
          perExercise.set(id, current)
        }
      }
      for (const [id, row] of perExercise) {
        if (!row.valid) continue
        const total = totals.get(id)!
        total.sessions++
        total.sets += row.sets.length
        total.reps += row.sets.reduce((sum, set) => sum + (set.reps ?? 0), 0)
        total.hold += row.sets.reduce((sum, set) => sum + (set.holdSeconds ?? 0), 0)
        if (!total.lastDate || log.date > total.lastDate) total.lastDate = log.date
      }
    }
    return totals
  }, [exercises, sessionLogs])
  const sessionTitle = [muscle, difficulty, skill].filter(Boolean).join(' · ') || 'Selected exercises'

  const toggleSelected = (exerciseId: string) => {
    setTrackedSkills([])
    setSelectedIds((current) => {
      const next = current.includes(exerciseId) ? current.filter((id) => id !== exerciseId) : [...current, exerciseId]
      cacheSet('exercise-library-selection', next)
      return next
    })
  }

  const startSelectedWorkout = async (mode: 'adaptive' | 'full') => {
    if (!selectedExercises.length || preparing) return
    setPreparing(true)
    setLastSession(null)
    setProgressionUpdates([])
    try {
      const [recoveryResult, sessionResult, skillResult] = await Promise.all([
        api.getRecovery().catch(() => ({ entries: [] })),
        api.getSessions().catch(() => ({ logs: [] })),
        api.getSkills().catch(() => ({ skills: [] })),
      ])
      const skills = (skillResult.skills ?? []) as Skill[]
      const baseDay = makeLibrarySession(selectedExercises, skills, `${sessionTitle} · ${mode === 'adaptive' ? 'Adaptive' : 'Full'}`)
      const recoveryEntries = (recoveryResult.entries ?? []) as RecoverySnapshot[]
      const checkIn = recoveryEntries.find((entry) => entry.date === localISODate())
      const logs = (sessionResult.logs ?? []) as WorkoutLog[]
      const coach = buildAdaptiveSession(baseDay, checkIn, logs as RecentWorkout[])
      const day = mode === 'adaptive' ? coach.day : baseDay
      const linked = [...new Set(selectedExercises.flatMap((exercise) => linkedSkills(exercise, skills)))]
      setTrackedSkills(linked.map((id) => skills.find((item) => item.id === id)?.name ?? id))
      setProgressionBaseline(Object.fromEntries(skills.filter((item) => linked.includes(item.id)).map((item) => [
        item.id, item.completedSteps ?? item.steps.map((_, index) => index < item.cur),
      ])))
      setWorkoutLaunchAt(Date.now())
      setActiveWorkout(day)
      if (mode === 'adaptive') {
        if (coach.changes.length) toast.info(`${coach.status}: targets adjusted for your recovery and recent sessions.`)
        else if (!checkIn) toast.info('No recovery check-in today; your selected exercise targets will be used.')
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not prepare this workout.')
    } finally {
      setPreparing(false)
    }
  }

  const closeSelectedWorkout = async () => {
    const startedAt = workoutLaunchAt
    setActiveWorkout(null)
    try {
      const [sessionResult, skillResult] = await Promise.all([api.getSessions(), api.getSkills()])
      const logs = (sessionResult.logs ?? []) as WorkoutLog[]
      setSessionLogs(logs)
      const latest = logs
        .filter((log) => log.dayKey === 'skill-lab' && (!log.startedAt || new Date(log.startedAt).getTime() >= startedAt - 2000))
        .sort((a, b) => (b.startedAt ?? b.date).localeCompare(a.startedAt ?? a.date))[0]
      if (latest) setLastSession(latest)
      const skills = (skillResult.skills ?? []) as Skill[]
      cacheSet('sessions', logs)
      cacheSet('skills', skills)
      setProgressionUpdates(skills.flatMap((item) => {
        const before = progressionBaseline[item.id]
        if (!before) return []
        const after = item.completedSteps ?? item.steps.map((_, index) => index < item.cur)
        const newlyCompleted = after.flatMap((done, index) => done && !before[index] ? [item.steps[index]] : [])
        return newlyCompleted.length ? [`${item.name}: ${newlyCompleted.join(', ')}`] : []
      }))
    } catch { /* workout is already saved by the trainer */ }
  }

  return (
    <div className="pb-24">
      <PageHeader title="Exercise Library" subtitle="Explore calisthenics movements, progressions, supporting work, and skill links." />

      <Card className="mb-5 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="relative sm:col-span-2 lg:col-span-3">
            <span className="sr-only">Search exercises</span>
            <Icons.Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input value={query} onChange={(event) => { setQuery(event.target.value); setFilter('q', event.target.value) }} className="pl-9" placeholder="Search exercises, equipment, muscles, or skills" />
          </label>
          <Select aria-label="Filter by category" value={category} onChange={(event) => setFilter('category', event.target.value)}>
            <option value="">All categories</option>
            {options.categories.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select aria-label="Filter by difficulty" value={difficulty} onChange={(event) => setFilter('difficulty', event.target.value)}>
            <option value="">All difficulty levels</option>
            {['Beginner', 'Intermediate', 'Advanced', 'Elite'].map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select aria-label="Filter by equipment" value={equipment} onChange={(event) => setFilter('equipment', event.target.value)}>
            <option value="">All equipment</option>
            {options.equipment.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select aria-label="Filter by muscle group" value={muscle} onChange={(event) => setFilter('muscle', event.target.value)}>
            <option value="">All muscle groups</option>
            {options.muscles.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select aria-label="Filter by skill" value={skill} onChange={(event) => setFilter('skill', event.target.value)}>
            <option value="">All skills</option>
            {options.skills.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <div className="flex items-center justify-between text-xs text-muted sm:col-span-2 lg:col-span-1">
            <span>{loading ? 'Loading library…' : `${filtered.length} of ${exercises.length} exercises`}</span>
            {(query || category || difficulty || equipment || muscle || skill) && (
              <button className="font-semibold text-lime hover:text-lime-300" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
        </div>
      </Card>

      {error && <Card className="mb-4 border-red-500/30 p-4 text-sm text-red-300">{error}</Card>}
      {lastSession && <Card className="mb-5 border-lime/20 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-lime">Workout results</p><h2 className="mt-1 text-base font-bold text-white">{lastSession.title}</h2><p className="mt-1 text-xs text-muted">{lastSession.date} · {lastSession.totalSets} sets · {Math.floor(lastSession.durationSeconds / 60)} min</p></div>
          <Link href="/history" className="inline-flex items-center gap-1 text-xs font-semibold text-lime hover:underline">All history<Icons.ChevronRight size={13} /></Link>
        </div>
        {progressionUpdates.length > 0 && <div className="mt-3 rounded-xl border border-lime/20 bg-lime/5 px-3 py-2 text-xs text-lime">Skill progression advanced: {progressionUpdates.join(' · ')}</div>}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {lastSession.exercises.map((item, index) => {
            const performed = item.sets.filter((set) => set.done)
            const target = item.metric === 'hold' || item.metric === 'duration' ? `${item.targetHold ?? '—'} sec` : item.targetReps ?? '—'
            return <div key={`${item.exerciseId}-${index}`} className="rounded-xl border border-line bg-ink-800/45 px-3 py-2.5">
              <p className="truncate text-xs font-semibold text-white">{item.name}</p>
              <p className="mt-1 text-[10px] text-muted">{item.form && <>{formLabel(item.form)} · </>}Target: {item.targetSets ?? '—'} × {target}</p>
              <p className="mt-1 text-[11px] font-medium text-lime">Done: {performed.length ? performed.map((set) => item.metric === 'hold' || item.metric === 'duration' ? `${set.holdSeconds ?? 0}s` : `${set.reps ?? 0} reps`).join(' · ') : 'No sets logged'}</p>
            </div>
          })}
        </div>
      </Card>}
      {!loading && !error && filtered.length === 0 && (
        <Card className="p-8 text-center">
          <div className="font-semibold text-white">No exercises match these filters</div>
          <p className="mt-1 text-sm text-muted">Try another search or clear the filters.</p>
        </Card>
      )}
      {loading && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 9 }, (_, i) => <Card key={i} className="h-36 animate-pulse" />)}</div>}
      {!loading && filtered.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((exercise) => {
            const selected = selectedIds.includes(exercise.id)
            return <Card key={exercise.id} hover className={`h-full min-w-0 p-4 transition-colors ${selected ? 'border-lime/40 bg-lime/[0.035]' : 'hover:border-lime/30'}`}>
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/exercises/${encodeURIComponent(exercise.id)}${filterQuery ? `?${filterQuery}` : ''}`} className="flex min-w-0 flex-1 items-start gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-lime/50">
                    <ExerciseMedia media={exercisePrimaryVisual(exercise)} title={exercise.name} movementPattern={exercise.movement_pattern} preferPose={isAdvancedSkillExercise(exercise.name, exercise.difficulty, exercise.categories)} compact className="h-12 w-12 shrink-0 rounded-xl border border-line" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-white">{exercise.name}</span><span className="mt-0.5 block truncate text-xs text-muted">{formLabel(practice.get(exercise.name.trim().toLowerCase()))}</span><span className="block text-xs text-muted">{(exercise.categories ?? [exercise.category]).join(' · ')}</span></span>
                    <Icons.ArrowRight size={16} className="mt-1 shrink-0 text-muted-soft" />
                  </Link>
                  <button type="button" onClick={() => toggleSelected(exercise.id)} aria-pressed={selected} aria-label={`${selected ? 'Remove' : 'Add'} ${exercise.name} ${selected ? 'from' : 'to'} workout`} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${selected ? 'border-lime/40 bg-lime text-ink-900' : 'border-line bg-ink-700 text-muted hover:border-lime/40 hover:text-lime'}`}>
                    {selected ? <Icons.Check size={17} strokeWidth={3} /> : <Icons.Plus size={17} />}
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone={exercise.difficulty === 'Elite' || exercise.difficulty === 'Advanced' ? 'amber' : exercise.difficulty === 'Beginner' ? 'blue' : 'muted'}>{exercise.difficulty}</Badge>
                  {exercise.equipment?.slice(0, 1).map((item) => <Badge key={item}>{item}</Badge>)}
                  {exercise.related_skills?.map((item) => <Badge key={item.id} tone="lime">{item.name}</Badge>)}
                </div>
                <div className="mt-3 text-[11px] text-muted-soft">
                  {exercise.metric === 'hold' ? `${exercise.default_sets} sets · ${exercise.default_hold ?? '—'} sec` : exercise.metric === 'duration' ? `Duration · ${exercise.default_hold ?? '—'} sec` : `${exercise.default_sets} sets · ${exercise.default_reps ?? '—'} ${exercise.metric}`}
                  {exercise.related_exercises?.length ? ` · ${exercise.related_exercises.length} related` : ''}
                </div>
                {(() => {
                  const usage = usageByExercise.get(exercise.id)
                  return usage?.sessions ? <p className="mt-2 text-[10px] font-medium text-muted">Your usage · {usage.sessions} session{usage.sessions === 1 ? '' : 's'} · {usage.sets} sets{usage.reps ? ` · ${usage.reps} reps` : ''}{usage.hold ? ` · ${usage.hold}s held` : ''}{usage.lastDate ? ` · last ${usage.lastDate}` : ''}</p> : null
                })()}
              </Card>
          })}
        </div>
      )}

      {selectedExercises.length > 0 && <div className="fixed inset-x-0 bottom-16 z-40 px-3 sm:bottom-4 sm:px-5">
        <Card className="mx-auto max-w-4xl border-lime/25 bg-[#111410]/95 p-3 shadow-2xl backdrop-blur-xl sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-white">{selectedExercises.length} exercise{selectedExercises.length === 1 ? '' : 's'} selected</span><Badge tone="lime">{new Set(selectedExercises.map((item) => item.primary_muscles?.[0] || item.categories?.[0] || item.category)).size} muscle sections</Badge></div>
              <p className="mt-1 truncate text-[11px] text-muted">Grouped by primary muscle. Adaptive mode uses today&apos;s recovery and recent performance.</p>
              {trackedSkills.length > 0 && <p className="mt-1 truncate text-[10px] text-lime/80">Progression linked: {trackedSkills.join(' · ')}</p>}
            </div>
            <div className="flex shrink-0 gap-2">
              <button type="button" disabled={preparing} onClick={() => void startSelectedWorkout('full')} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white/[0.04] px-3 text-xs font-semibold text-white transition hover:bg-white/10 disabled:opacity-50 sm:flex-none"><Icons.Dumbbell size={15} />Full workout</button>
              <button type="button" disabled={preparing} onClick={() => void startSelectedWorkout('adaptive')} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 px-3 text-xs font-bold text-ink-900 shadow-go transition hover:brightness-105 disabled:opacity-50 sm:flex-none"><Icons.Sparkles size={15} />{preparing ? 'Preparing…' : 'Adaptive workout'}</button>
              <button type="button" onClick={() => { setSelectedIds([]); setTrackedSkills([]); cacheSet('exercise-library-selection', []) }} aria-label="Clear selected exercises" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line text-muted hover:text-white"><Icons.X size={16} /></button>
            </div>
          </div>
        </Card>
      </div>}

      {activeWorkout && <WorkoutMode day={activeWorkout} onPersistDone={() => undefined} onClose={() => void closeSelectedWorkout()} />}
    </div>
  )
}
