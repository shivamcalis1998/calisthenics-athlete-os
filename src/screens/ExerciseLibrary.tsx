'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api/client'
import { ExerciseLibraryItem } from '@/lib/exerciseCatalog'
import { Icons } from '@/components/icons'
import { Badge, Card, Input, PageHeader, Select } from '@/components/ui'

export default function ExerciseLibrary() {
  const [exercises, setExercises] = useState<ExerciseLibraryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const router = useRouter()
  const searchParams = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const category = searchParams.get('category') ?? ''
  const difficulty = searchParams.get('difficulty') ?? ''
  const equipment = searchParams.get('equipment') ?? ''
  const muscle = searchParams.get('muscle') ?? ''
  const skill = searchParams.get('skill') ?? ''
  const filterQuery = searchParams.toString()

  const setFilter = useCallback((key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString())
    if (value) next.set(key, value)
    else next.delete(key)
    const queryString = next.toString()
    router.replace(queryString ? `/exercises?${queryString}` : '/exercises', { scroll: false })
  }, [router, searchParams])

  const clearFilters = useCallback(() => router.replace('/exercises', { scroll: false }), [router])

  useEffect(() => {
    let active = true
    api.catalog()
      .then((catalog) => {
        if (active) setExercises((catalog.exercises ?? []) as ExerciseLibraryItem[])
      })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Could not load the exercise library.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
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

  return (
    <div className="pb-24">
      <PageHeader title="Exercise Library" subtitle="Explore calisthenics movements, progressions, supporting work, and skill links." />

      <Card className="mb-5 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="relative sm:col-span-2 lg:col-span-3">
            <span className="sr-only">Search exercises</span>
            <Icons.Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input value={query} onChange={(event) => setFilter('q', event.target.value)} className="pl-9" placeholder="Search exercises, equipment, muscles, or skills" />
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
      {!loading && !error && filtered.length === 0 && (
        <Card className="p-8 text-center">
          <div className="font-semibold text-white">No exercises match these filters</div>
          <p className="mt-1 text-sm text-muted">Try another search or clear the filters.</p>
        </Card>
      )}
      {loading && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 9 }, (_, i) => <Card key={i} className="h-36 animate-pulse" />)}</div>}
      {!loading && filtered.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((exercise) => (
            <Link key={exercise.id} href={`/exercises/${encodeURIComponent(exercise.id)}${filterQuery ? `?${filterQuery}` : ''}`} className="block min-w-0">
              <Card hover className="h-full min-w-0 p-4 transition-colors hover:border-lime/30">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-ink-600 text-lime"><Icons.Dumbbell size={18} /></span>
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-white">{exercise.name}</h2>
                      <p className="mt-0.5 truncate text-xs text-muted">{(exercise.categories ?? [exercise.category]).join(' · ')}</p>
                    </div>
                  </div>
                  <Icons.ArrowRight size={16} className="mt-1 shrink-0 text-muted-soft" />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone={exercise.difficulty === 'Elite' || exercise.difficulty === 'Advanced' ? 'amber' : exercise.difficulty === 'Beginner' ? 'blue' : 'muted'}>{exercise.difficulty}</Badge>
                  {exercise.equipment?.slice(0, 1).map((item) => <Badge key={item}>{item}</Badge>)}
                  {exercise.related_skills?.slice(0, 1).map((item) => <Badge key={item.id} tone="lime">{item.name}</Badge>)}
                </div>
                <div className="mt-3 text-[11px] text-muted-soft">
                  {exercise.metric === 'hold' ? `${exercise.default_sets} sets · ${exercise.default_hold ?? '—'} sec` : exercise.metric === 'duration' ? `Duration · ${exercise.default_hold ?? '—'} sec` : `${exercise.default_sets} sets · ${exercise.default_reps ?? '—'} ${exercise.metric}`}
                  {exercise.related_exercises?.length ? ` · ${exercise.related_exercises.length} related` : ''}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
