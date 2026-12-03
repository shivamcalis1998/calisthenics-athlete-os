'use client'

// ============================================================================
// Skill Detail — backend-driven (/api/skills), cached, autosaves. Edit the
// progression ladder (add / rename / reorder / delete rungs), the current rung,
// record, progress %, notes, visual and history — or delete the skill.
// Saving replaces the whole skills array (how /api/skills PUT works).
// ============================================================================
import { combineForm, formLabel } from '@/lib/formHistory'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useNavigate } from '@/components/router'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Visual } from '@/components/Pose'
import { ExerciseMedia } from '@/components/ExerciseMedia'
import { Icons } from '@/components/icons'
import { Card, CardHeader, Button, Input, Textarea, Select, Badge, RingProgress, EmptyState, ProgressBar } from '@/components/ui'
import { SkillDetailSkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'
import { VIS_OPTIONS } from '@/data/skillLibrary'
import { flattenExercises, targetLabel, orderDays, dayOrderIndex, type PlanDay } from '@/lib/plan'
import type { ExerciseLibraryItem } from '@/lib/exerciseCatalog'
import type { WorkoutLog } from '@/store/types'

interface SkillHist { d: string; t: string; sourceSessionId?: string; sourceExerciseId?: string }
interface Skill { id: string; name: string; vis?: string; pct: number; cur: number; pr: string; note: string; steps: string[]; stepExerciseIds?: (string | null)[]; completedSteps?: boolean[]; hist: SkillHist[] }
const exerciseKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '')
const firstTargetNumber = (value?: string | number | null) => Number(String(value ?? '').match(/[0-9]+/)?.[0] ?? 0)

function progressionEdges(exercises: ExerciseLibraryItem[]) {
  const edges = new Map<string, Set<string>>()
  const add = (easierId: string, harderId: string) => {
    if (!easierId || !harderId || easierId === harderId) return
    const harder = edges.get(easierId) ?? new Set<string>()
    harder.add(harderId)
    edges.set(easierId, harder)
  }
  const canonical = new Set(['progression', 'harder_variation', 'prerequisite'])
  const inverse = new Set(['easier_variation', 'regression'])
  for (const exercise of exercises) for (const relation of exercise.related_exercises ?? []) {
    if (canonical.has(relation.relationship_type)) {
      if (relation.direction === 'outgoing') add(exercise.id, relation.id)
      else add(relation.id, exercise.id)
    } else if (inverse.has(relation.relationship_type)) {
      if (relation.direction === 'outgoing') add(relation.id, exercise.id)
      else add(exercise.id, relation.id)
    }
  }
  return edges
}

function progressionPath(edges: Map<string, Set<string>>, easierId: string, harderId: string): string[] | null {
  if (easierId === harderId) return [easierId]
  const queue = [[easierId]]
  const visited = new Set([easierId])
  while (queue.length) {
    const path = queue.shift()!
    for (const next of edges.get(path[path.length - 1]) ?? []) {
      if (next === harderId) return [...path, next]
      if (visited.has(next)) continue
      visited.add(next)
      queue.push([...path, next])
    }
  }
  return null
}

export default function SkillDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [skills, setSkills] = useState<Skill[]>(() => cacheGet<Skill[]>('skills') ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('skills'))
  const [histText, setHistText] = useState('')
  const [stepResult, setStepResult] = useState('')
  const [savingStep, setSavingStep] = useState(false)
  const [editLadder, setEditLadder] = useState(false)
  const [planDays, setPlanDays] = useState<PlanDay[]>(() => cacheGet<PlanDay[]>('plan-days') ?? [])
  const [catalogExercises, setCatalogExercises] = useState<ExerciseLibraryItem[]>([])
  const [sessionLogs, setSessionLogs] = useState<WorkoutLog[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    try { const r = await api.getSkills(); const s = (r.skills ?? []) as Skill[]; setSkills(s); cacheSet('skills', s) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => { setStepResult('') }, [id])
  useEffect(() => {
    api.getPlan().then((r) => { const p = (r.plan ?? []) as PlanDay[]; setPlanDays(p); cacheSet('plan-days', p) }).catch(() => { /* non-blocking */ })
  }, [])
  useEffect(() => {
    Promise.all([api.catalog(), api.getSessions()]).then(([catalog, sessions]) => {
      setCatalogExercises((catalog.exercises ?? []) as ExerciseLibraryItem[])
      setSessionLogs((sessions.logs ?? []) as WorkoutLog[])
    }).catch(() => { /* skill progress itself remains available */ })
  }, [])

  const skill = skills.find((s) => s.id === id)
  const skillExercises = useMemo(() => catalogExercises.filter((exercise) =>
    (exercise.related_skills ?? []).some((related) => related.id === id)
    || (exercise.skill_tags ?? []).includes(id)
    || exercise.skill_tag === id
    || (skill?.stepExerciseIds ?? []).includes(exercise.id)), [catalogExercises, id, skill?.stepExerciseIds])
  const skillForm = useMemo(() => {
    const names = new Set(skillExercises.map(e => exerciseKey(e.name)))
    const ids = new Set(skillExercises.map(e => e.id))
    return combineForm(sessionLogs.flatMap(log => log.exercises.filter(e => ids.has(e.exerciseId ?? '') || names.has(exerciseKey(e.name))).map(e => e.form)))
  }, [sessionLogs, skillExercises])
  const exerciseUsage = useMemo(() => skillExercises.map((exercise) => {
    const matches = sessionLogs.flatMap((log) => {
      const logged = log.exercises.filter((item) => item.exerciseId === exercise.id || exerciseKey(item.name) === exerciseKey(exercise.name))
      if (!logged.length) return []
      const sets = logged.flatMap((item) => item.sets).filter((set) => set.done)
      return [{ date: log.date, sets }]
    })
    return {
      exercise, sessions: matches.length,
      sets: matches.reduce((sum, match) => sum + match.sets.length, 0),
      reps: matches.reduce((sum, match) => sum + match.sets.reduce((n, set) => n + (set.reps ?? 0), 0), 0),
      holdSeconds: matches.reduce((sum, match) => sum + match.sets.reduce((n, set) => n + (set.holdSeconds ?? 0), 0), 0),
      lastDate: matches.map((match) => match.date).sort().slice(-1)[0] ?? null,
    }
  }).sort((a, b) => b.sessions - a.sessions || a.exercise.name.localeCompare(b.exercise.name)), [skillExercises, sessionLogs])
  const rungAttempts = useMemo(() => {
    if (!skill) return []
    const planExercises = planDays.flatMap(flattenExercises)
    const harderEdges = progressionEdges(catalogExercises)
    const catalogById = new Map(catalogExercises.map((exercise) => [exercise.id, exercise]))
    const catalogByName = new Map(catalogExercises.map((exercise) => [exerciseKey(exercise.name), exercise]))
    const planById = new Map(planExercises.map((exercise) => [exercise.id, exercise]))
    const planByName = new Map(planExercises.map((exercise) => [exerciseKey(exercise.name), exercise]))
    return skill.steps.map((step, index) => {
      const stepExerciseId = skill.stepExerciseIds?.[index]
      const stepExercise = (stepExerciseId ? catalogById.get(stepExerciseId) : undefined)
        ?? catalogByName.get(exerciseKey(step))
      const candidates = sessionLogs.flatMap((log) => log.exercises.flatMap((logged) => {
        if (logged.skipped || !logged.sets.some((set) => set.done)) return []
        const performedExercise = (logged.exerciseId ? catalogById.get(logged.exerciseId) : undefined)
          ?? catalogByName.get(exerciseKey(logged.name))
        const path = stepExercise && performedExercise
          ? progressionPath(harderEdges, stepExercise.id, performedExercise.id)
          : null
        const stepLevel = stepExercise?.related_skills?.find((related) => related.id === id)?.progression_level
          ?? (['planche', 'pseudoplanche', 'ninety', 'hspu', 'ringdips', 'muscleup', 'ringmuscleup', 'frontlever', 'backlever', 'onearm', 'handstand', 'humanflag', 'lsit', 'dragonflag', 'pistol'].includes(id) ? index : null)
        const performedLevel = performedExercise?.related_skills?.find((related) => related.id === id)?.progression_level
        const levelMatch = stepLevel != null && performedLevel != null && performedLevel >= stepLevel
        const directMatch = Boolean(stepExercise && (logged.exerciseId === stepExercise.id || performedExercise?.id === stepExercise.id))
          || (!stepExerciseId && exerciseKey(logged.name) === exerciseKey(step))
        if (!directMatch && !path && !levelMatch) return []
        return [{ log, logged, performedExercise, path, levelMatch: !directMatch && !path && levelMatch }]
      }))
      candidates.sort((a, b) => (b.log.startedAt || b.log.date).localeCompare(a.log.startedAt || a.log.date))
      const latest = candidates[0]
      if (!latest) return null

      const { log, logged: logExercise, performedExercise, path, levelMatch } = latest
      const planExercise = (logExercise.exerciseId ? planById.get(logExercise.exerciseId) : undefined)
        ?? planByName.get(exerciseKey(logExercise.name))
      const catalogExercise = performedExercise
      const requiredSets = logExercise.targetSets ?? planExercise?.sets ?? catalogExercise?.default_sets ?? 1
      const metric = logExercise.metric ?? catalogExercise?.metric
      const isHold = metric === 'hold' || metric === 'duration'
      const target = isHold
        ? logExercise.targetHold ?? planExercise?.holdSeconds ?? catalogExercise?.default_hold
        : logExercise.targetReps ?? planExercise?.reps ?? catalogExercise?.default_reps
      const requiredDose = firstTargetNumber(target)
      const doneSets = logExercise.sets.filter((set) => set.done)
      const qualifyingSets = doneSets.filter((set) => {
        const amount = isHold ? set.holdSeconds ?? 0 : set.reps ?? 0
        return requiredDose > 0 && amount >= requiredDose
      }).length
      const targetMet = requiredDose > 0 && requiredSets != null && qualifyingSets >= requiredSets
      const actuals = doneSets.map((set) => isHold ? `${set.holdSeconds ?? 0}s` : `${set.reps ?? 0} reps`).join(' · ')
      const targetLabel = requiredDose > 0 && requiredSets != null
        ? `${requiredSets} × ≥${requiredDose}${isHold ? ' sec' : ' reps'} per set`
        : 'target details unavailable'
      const remaining = requiredSets != null && requiredDose > 0 ? Math.max(0, requiredSets - qualifyingSets) : null
      const pathNames = path?.map((exerciseId) => catalogById.get(exerciseId)?.name ?? exerciseId) ?? []
      return {
        date: log.date, log, exerciseName: logExercise.name, actuals, pathNames, levelMatch,
        targetMet, targetLabel,
        qualifyingSets, requiredSets, remaining,
      }
    })
  }, [skill, planDays, catalogExercises, sessionLogs])

  const scheduleSave = (arr: Skill[]) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { api.saveSkills(arr).catch(() => toast.error('Could not save')) }, 700)
  }
  const saveNow = (arr: Skill[]) => { if (timer.current) clearTimeout(timer.current); return api.saveSkills(arr) }

  const apply = (fn: (s: Skill) => Skill) => setSkills((prev) => {
    const next = prev.map((s) => {
      if (s.id !== id) return s
      const changed = fn(s)
      const completedSteps = changed.completedSteps ?? changed.steps.map((_, index) => index < changed.cur)
      const firstIncomplete = completedSteps.findIndex((completed) => !completed)
      const current = firstIncomplete < 0 ? completedSteps.length : firstIncomplete
      const pct = completedSteps.length ? Math.round(completedSteps.filter(Boolean).length * 100 / completedSteps.length) : 0
      return { ...changed, completedSteps, cur: current, pct }
    })
    cacheSet('skills', next); scheduleSave(next); return next
  })
  const update = (patch: Partial<Skill>) => apply((s) => ({ ...s, ...patch }))

  if (loading && skills.length === 0) return <SkillDetailSkeleton />

  if (!skill) {
    return <div className="animate-fade-in"><Card className="p-8"><EmptyState icon="SearchX" title="Skill not found" description="It may have been removed." action={<Link to="/skills" className="text-sm font-semibold text-lime">← Back to Skills Lab</Link>} /></Card></div>
  }
  const completedSteps = skill.completedSteps ?? skill.steps.map((_, index) => index < skill.cur)
  const firstIncomplete = completedSteps.findIndex((completed) => !completed)
  const cur = firstIncomplete < 0 ? completedSteps.length : firstIncomplete
  const progressPct = skill.steps.length ? Math.round(completedSteps.filter(Boolean).length * 100 / skill.steps.length) : 0
  const nextStepIndex = skill.steps.findIndex((_, index) => index > cur && !completedSteps[index])
  const completeStep = () => {
    const result = stepResult.trim()
    if (!result) { toast.error('Enter the time or reps you achieved'); return }
    if (cur >= skill.steps.length) { toast.success('All progression steps are complete'); return }
    const nextCompleted = [...completedSteps]
    nextCompleted[cur] = true
    const nextIncomplete = nextCompleted.findIndex((completed) => !completed)
    const nextCur = nextIncomplete < 0 ? nextCompleted.length : nextIncomplete
    const nextPct = nextCompleted.length ? Math.round(nextCompleted.filter(Boolean).length * 100 / nextCompleted.length) : 0
    const next = skills.map((s) => s.id === id ? {
      ...s,
      cur: nextCur,
      pct: nextPct,
      completedSteps: nextCompleted,
      pr: result,
      hist: [...(s.hist ?? []), { d: new Date().toISOString().slice(0, 10), t: `${s.steps[cur]} — ${result}` }],
    } : s)
    if (timer.current) clearTimeout(timer.current)
    setSkills(next); cacheSet('skills', next)
    setStepResult('')
    setSavingStep(true)
    saveNow(next).then(() => {
      toast.success(nextCompleted.every(Boolean) ? 'Skill mastered!' : 'Step saved. Next step unlocked.')
    }).catch(() => { setStepResult(result); toast.error('Could not save step') }).finally(() => setSavingStep(false))
  }
  const addHist = () => {
    const t = histText.trim(); if (!t) return
    apply((s) => ({ ...s, hist: [...s.hist, { d: new Date().toISOString().slice(0, 10), t }] }))
    setHistText(''); toast.success('Added to history')
  }

  // --- ladder editing -------------------------------------------------------
  const setStep = (i: number, label: string) => apply((s) => { const steps = [...s.steps]; steps[i] = label; return { ...s, steps } })
  const setStepExercise = (i: number, exerciseId: string) => apply((s) => {
    const stepExerciseIds = [...(s.stepExerciseIds ?? Array(s.steps.length).fill(null))]
    stepExerciseIds[i] = exerciseId || null
    return { ...s, stepExerciseIds }
  })
  const addStep = () => apply((s) => {
    const steps = [...s.steps, `Step ${s.steps.length + 1}`]
    return {
      ...s, steps,
      completedSteps: [...(s.completedSteps ?? s.steps.map((_, index) => index < s.cur)), false],
      stepExerciseIds: [...(s.stepExerciseIds ?? Array(s.steps.length).fill(null)), null],
    }
  })
  const removeStep = (i: number) => apply((s) => {
    if (s.steps.length <= 1) { toast.error('Keep at least one step'); return s }
    const steps = s.steps.filter((_, j) => j !== i)
    const completedSteps = (s.completedSteps ?? s.steps.map((_, index) => index < s.cur)).filter((_, j) => j !== i)
    const stepExerciseIds = (s.stepExerciseIds ?? Array(s.steps.length).fill(null)).filter((_, j) => j !== i)
    return { ...s, steps, completedSteps, stepExerciseIds }
  })
  const moveStep = (i: number, dir: -1 | 1) => apply((s) => {
    const j = i + dir; if (j < 0 || j >= s.steps.length) return s
    const steps = [...s.steps];[steps[i], steps[j]] = [steps[j], steps[i]]
    const completedSteps = [...(s.completedSteps ?? s.steps.map((_, index) => index < s.cur))]
    ;[completedSteps[i], completedSteps[j]] = [completedSteps[j], completedSteps[i]]
    const stepExerciseIds = [...(s.stepExerciseIds ?? Array(s.steps.length).fill(null))]
    ;[stepExerciseIds[i], stepExerciseIds[j]] = [stepExerciseIds[j], stepExerciseIds[i]]
    return { ...s, steps, completedSteps, stepExerciseIds }
  })

  const deleteSkill = () => {
    if (!confirm(`Delete “${skill.name}” and its progress? This can't be undone.`)) return
    const next = skills.filter((s) => s.id !== id)
    setSkills(next); cacheSet('skills', next)
    saveNow(next).then(() => { toast.success('Skill deleted'); navigate('/skills') }).catch(() => toast.error('Could not delete'))
  }

  // Coordination: every weekly-plan exercise tagged with this skill.
  const relatedExerciseIds = new Set(skillExercises.map((exercise) => exercise.id))
  const relatedExerciseNames = new Set(skillExercises.map((exercise) => exerciseKey(exercise.name)))
  const linked = orderDays(planDays)
    .flatMap((d) => flattenExercises(d).filter((e) =>
      e.skillTag === id || relatedExerciseIds.has(e.id) || relatedExerciseNames.has(exerciseKey(e.name))
    ).map((e) => ({ day: `Day ${dayOrderIndex(d.key)}`, ex: e })))

  return (
    <Stagger className="pb-16">
      <Link to="/skills" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-white"><Icons.ChevronLeft size={16} /> Skills Lab</Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[28px]">{skill.name}</h1>
          <p className="text-xs text-lime">Linked exercise practice · {formLabel(skillForm)}</p>
          <p className="mt-1 text-sm text-muted">{skill.steps[cur] ?? 'All steps complete'} · {progressPct}% progress</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link to={`/exercises?skill=${encodeURIComponent(skill.name)}`} className="inline-flex h-9 items-center gap-2 rounded-xl border border-lime/30 bg-lime/10 px-3 text-xs font-semibold text-lime transition hover:bg-lime/15"><Icons.Dumbbell size={15} />Build skill workout</Link>
          <Button variant="danger" size="sm" icon="Trash2" onClick={deleteSkill}>Delete</Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Hero visual */}
        <Card className="relative overflow-hidden lg:row-span-2">
          <div className="relative h-56 bg-gradient-to-b from-ink-600 to-ink-800 [&>div]:h-full [&_img]:h-full [&_img]:w-full [&_img]:object-cover [&_svg]:h-full [&_svg]:w-full sm:h-72">
            <Visual vis={skill.vis ?? ''} alt={skill.name} />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-800 via-transparent to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4">
              <div>
                <Badge tone="lime">{cur >= skill.steps.length ? 'Mastered' : `Level ${cur + 1} / ${skill.steps.length}`}</Badge>
                <h2 className="mt-1.5 text-xl font-bold text-white">{skill.steps[cur] ?? skill.steps[cur - 1] ?? '—'}</h2>
              </div>
              <RingProgress value={progressPct} size={78} stroke={8} label={`${progressPct}%`} />
            </div>
          </div>
          {/* Name + visual editor */}
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <label className="block"><span className="label mb-1.5 block">Skill name</span>
              <Input className="h-11" value={skill.name} onChange={(e) => update({ name: e.target.value })} /></label>
            <label className="block"><span className="label mb-1.5 block">Illustration</span>
              <Select className="h-11" value={skill.vis ?? ''} onChange={(e) => update({ vis: e.target.value })}>
                {VIS_OPTIONS.some((o) => o.value === (skill.vis ?? '')) ? null : <option value={skill.vis ?? ''}>Current</option>}
                {VIS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select></label>
          </div>
        </Card>

        {/* Progression ladder */}
        <Card className="p-5">
          <CardHeader title="Progression ladder" subtitle={editLadder ? 'Rename, map an exercise, reorder or remove rungs' : 'Each rung shows your latest logged attempt against its workout target'} icon="ListOrdered" className="px-0 pt-0"
            action={<Button variant={editLadder ? 'primary' : 'ghost'} size="sm" icon={editLadder ? 'Check' : 'Pencil'} onClick={() => setEditLadder((v) => !v)}>{editLadder ? 'Done' : 'Edit'}</Button>} />
          <ol className="mt-4 space-y-1.5">
            {skill.steps.map((st, i) => (
              <li key={i}>
                {(() => {
                  const mapped = (skill.stepExerciseIds?.[i]
                    ? catalogExercises.find((exercise) => exercise.id === skill.stepExerciseIds?.[i])
                    : undefined) ?? catalogExercises.find((exercise) => exerciseKey(exercise.name) === exerciseKey(st))
                  return !editLadder ? (
                    <div className="mb-1.5 flex items-center gap-3 rounded-xl border border-line/70 bg-ink-800/35 p-2">
                      <ExerciseMedia media={mapped} title={mapped?.name ?? st} movementPattern={mapped?.movement_pattern} preferPose={!mapped} compact className="h-14 w-14 shrink-0 rounded-lg border border-line" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{mapped?.name ?? st}</div>
                        <div className="text-[10px] text-muted-soft">{mapped ? 'Exercise library demonstration' : 'Movement illustration · exact demonstration unavailable'}</div>
                      </div>
                    </div>
                  ) : null
                })()}
                {editLadder ? (
                  <div className="flex min-w-0 items-start gap-2 rounded-xl border border-line px-2 py-1.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-500 text-[11px] font-bold text-muted-soft">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <Input className="h-9 w-full" value={st} onChange={(e) => setStep(i, e.target.value)} />
                      <Select aria-label={`Exercise mapped to ${st}`} className="mt-1.5 h-8 w-full text-[11px]" value={skill.stepExerciseIds?.[i] ?? ''} onChange={(e) => setStepExercise(i, e.target.value)}>
                        <option value="">Auto-match exercise name</option>
                        {catalogExercises.some((exercise) => (exercise.related_skills ?? []).some((related) => related.id === skill.id)) && (
                          <optgroup label="Already linked to this skill">
                            {catalogExercises.filter((exercise) => (exercise.related_skills ?? []).some((related) => related.id === skill.id)).map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}
                          </optgroup>
                        )}
                        <optgroup label="All exercise library movements">
                          {catalogExercises.filter((exercise) => !(exercise.related_skills ?? []).some((related) => related.id === skill.id)).map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}
                        </optgroup>
                      </Select>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <button onClick={() => moveStep(i, -1)} disabled={i === 0} className="rounded-md p-1.5 text-muted hover:bg-ink-600 hover:text-white disabled:opacity-30" aria-label="Move up"><Icons.ChevronUp size={15} /></button>
                      <button onClick={() => moveStep(i, 1)} disabled={i === skill.steps.length - 1} className="rounded-md p-1.5 text-muted hover:bg-ink-600 hover:text-white disabled:opacity-30" aria-label="Move down"><Icons.ChevronDown size={15} /></button>
                      <button onClick={() => removeStep(i)} className="rounded-md p-1.5 text-red-300/80 hover:bg-red-500/15 hover:text-red-300" aria-label="Remove"><Icons.Trash2 size={15} /></button>
                    </div>
                  </div>
                ) : (
                  <div className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left ${i === cur ? 'border-lime/40 bg-lime/10' : 'border-line'}`}>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${completedSteps[i] ? 'bg-lime text-ink-900' : i === cur ? 'border-2 border-lime text-lime' : 'bg-ink-500 text-muted-soft'}`}>
                      {completedSteps[i] ? <Icons.Check size={13} strokeWidth={3} /> : i + 1}
                    </span>
                    <span className="flex-1 text-sm font-medium text-white">{st}</span>
                    {completedSteps[i] ? <Badge tone="lime">Complete</Badge> : i === cur ? <Badge tone="lime">Current</Badge> : null}
                  </div>
                )}
                {!editLadder && (() => {
                  const directAttempt = rungAttempts[i]
                  const coveringIndex = completedSteps[i] && !directAttempt?.targetMet
                    ? rungAttempts.findIndex((candidate, candidateIndex) => candidateIndex > i && candidate?.targetMet)
                    : -1
                  const attempt = coveringIndex >= 0 ? rungAttempts[coveringIndex] : directAttempt
                  if (!attempt) return <p className="ml-10 mt-1 px-2 text-[11px] text-muted-soft">{completedSteps[i] ? 'This rung is complete. Its workout record is available in Training History.' : 'No logged exercise has matched this rung’s skill-specific progression path or rank yet. Supporting exercises still appear in Related exercise usage.'}</p>
                  const progressText = coveringIndex >= 0
                    ? 'This easier rung was completed automatically because the harder rung target was met.'
                    : attempt.targetMet
                    ? completedSteps[i]
                      ? 'This performance met the rung target; the rung is complete.'
                      : 'This performance meets the rung target. Progress will update after session sync.'
                      : attempt.remaining != null
                        ? `${attempt.qualifyingSets}/${attempt.requiredSets} sets met the target. ${attempt.remaining} more qualifying ${attempt.remaining === 1 ? 'set' : 'sets'} needed (${attempt.targetLabel}).`
                        : `Target for this attempt: ${attempt.targetLabel}.`
                  return (
                    <div className="ml-10 mt-1 rounded-lg border border-line/70 bg-ink-800/45 px-2.5 py-2 text-[11px]">
                      <p className="text-muted"><span className="font-semibold text-white">Latest workout · {attempt.date}</span> · {attempt.exerciseName}{attempt.actuals ? ` · Did ${attempt.actuals}` : ''}</p>
                      {coveringIndex >= 0 && <p className="mt-0.5 text-muted-soft">Covered by harder step: {skill.steps[coveringIndex]}.</p>}
                      {attempt.pathNames.length > 1 && <p className="mt-0.5 text-muted-soft">Matched by progression: {attempt.pathNames.join(' → ')}</p>}
                      {attempt.levelMatch && <p className="mt-0.5 text-muted-soft">Matched by skill level: this variation ranks at or above this ladder rung.</p>}
                      <p className={`mt-0.5 ${attempt.targetMet ? 'text-lime' : 'text-amber-200'}`}>
                        {completedSteps[i] && !attempt.targetMet ? `Latest attempt is below target; this rung was completed earlier. ${progressText}` : progressText}
                      </p>
                      {attempt.log && <Link to={`/history?session=${encodeURIComponent(attempt.log.id)}`} className="mt-1 inline-flex font-semibold text-lime hover:underline">View this workout</Link>}
                    </div>
                  )
                })()}
              </li>
            ))}
          </ol>
          {editLadder && <Button variant="secondary" size="sm" icon="Plus" className="mt-3" onClick={addStep}>Add step</Button>}
        </Card>

        {/* Stats */}
        <Card className="p-5">
          <CardHeader title="Skill stats" icon="Gauge" className="px-0 pt-0" />
          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className="label mb-1.5 block">Current step</span>
                <div className="flex min-h-11 items-center rounded-xl border border-line bg-ink-700/60 px-3.5 text-sm font-medium text-white">{skill.steps[cur] ?? 'All steps complete'}</div>
              </div>
              <div>
                <span className="label mb-1.5 block">Next step</span>
                <div className="flex min-h-11 items-center rounded-xl border border-line bg-ink-700/60 px-3.5 text-sm font-medium text-white">
                  {cur >= skill.steps.length ? 'Mastered' : nextStepIndex >= 0 ? skill.steps[nextStepIndex] : 'No later steps remain'}
                </div>
              </div>
            </div>
            {cur < skill.steps.length && (
              <div>
                <label className="label mb-1.5 block" htmlFor="step-result">Result for {skill.steps[cur]}</label>
                <Input id="step-result" className="h-11" value={stepResult} disabled={savingStep} onChange={(e) => setStepResult(e.target.value)} placeholder="e.g. 20 sec or 8 reps" />
                <p className="mt-1 text-[11px] text-muted-soft">Enter your best hold time, reps, or other result.</p>
              </div>
            )}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="label">Completed steps</span>
                <span className="text-sm font-bold text-lime">{progressPct}%</span>
              </div>
              <ProgressBar value={progressPct} />
              <p className="mt-1 text-[11px] text-muted-soft">{completedSteps.filter(Boolean).length} of {skill.steps.length} steps complete</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted">Latest result: <span className="font-medium text-white">{skill.pr || '—'}</span></p>
              {cur < skill.steps.length && <Button variant="primary" icon="Check" disabled={savingStep} onClick={completeStep}>{savingStep ? 'Saving…' : 'Save & complete step'}</Button>}
              {cur >= skill.steps.length && <Badge tone="lime">All steps complete</Badge>}
            </div>
          </div>
        </Card>

        {/* Notes */}
        <Card className="p-5">
          <CardHeader title="Notes" icon="StickyNote" className="px-0 pt-0" />
          <Textarea className="mt-4" rows={4} value={skill.note} onChange={(e) => update({ note: e.target.value })} placeholder="Cues, form notes, reminders…" />
        </Card>

        {/* History */}
        <Card className="p-5">
          <CardHeader title="Training history" icon="History" className="px-0 pt-0" />
          <form onSubmit={(e) => { e.preventDefault(); addHist() }} className="mt-4 flex gap-2">
            <Input value={histText} onChange={(e) => setHistText(e.target.value)} placeholder="e.g. Held tuck planche 6 sec" />
            <Button type="submit" variant="secondary" icon="Plus">Add</Button>
          </form>
          {skill.hist.length ? (
            <ul className="mt-4 space-y-1.5">
              {[...skill.hist].reverse().map((x, i) => (
                <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm">
                  <span className="shrink-0 text-xs text-muted-soft">{x.d}</span>
                  <span className="min-w-0 flex-1 text-white">{x.t}</span>
                  {x.sourceSessionId && <Link to={`/history?session=${encodeURIComponent(x.sourceSessionId)}`} className="shrink-0 text-[11px] font-semibold text-lime hover:underline">View session</Link>}
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-xs text-muted-soft">No history yet. Add a note after a session.</p>}
        </Card>
      </div>

      {/* Coordination — how this skill is trained in the weekly plan */}
      <Card className="mt-4 p-5">
        <CardHeader
          title="In your training plan"
          subtitle={linked.length ? `Trained ${linked.length}× a week — these plan exercises build ${skill.name}` : undefined}
          icon="CalendarRange" className="px-0 pt-0"
          action={<Link to="/plan" className="inline-flex items-center gap-1 text-xs font-semibold text-lime hover:underline">Edit plan <Icons.ChevronRight size={13} /></Link>}
        />
        {linked.length ? (
          <ul className="mt-4 divide-y divide-line">
            {linked.map((l, i) => (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <span className="w-16 shrink-0"><Badge tone="muted">{l.day}</Badge></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{l.ex.name}</p>
                  <p className="truncate text-[11px] text-muted-soft">{l.ex.sectionName} · {l.ex.sets} × {targetLabel(l.ex)}{l.ex.notes ? ` · ${l.ex.notes}` : ''}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-ink-700/40 p-4 text-center">
            <p className="text-sm text-muted">No plan exercises are linked to this skill yet.</p>
            <p className="mt-1 text-[12px] text-muted-soft">Open the <Link to="/plan" className="font-semibold text-lime hover:underline">Training Plan</Link>, add or edit an exercise, and set <span className="text-white">Develops skill → {skill.name}</span>.</p>
          </div>
        )}
      </Card>

      <Card className="mt-4 p-5">
        <CardHeader title="Related exercise usage" subtitle="Direct, supporting, easier, harder, and alternative movements linked to this skill." icon="Network" />
        {exerciseUsage.length ? (
          <ul className="mt-3 divide-y divide-line">
            {exerciseUsage.map((usage) => {
              const skillProfile = usage.exercise.related_skills?.find((item) => item.id === skill.id)
              const skillRelation = skillProfile?.relationship_type
              const exerciseRelations = [...new Set((usage.exercise.related_exercises ?? []).map((item) => item.relationship_type.replace(/_/g, ' ')))]
              const relation = skillRelation && skillRelation !== 'related_skill' && skillRelation !== 'progression_step'
                ? skillRelation.replace(/_/g, ' ')
                : skillRelation === 'progression_step' ? 'mapped ladder step' : exerciseRelations.join(' · ') || 'related exercise'
              const volume = [
                usage.reps ? `${usage.reps} reps` : null,
                usage.holdSeconds ? `${usage.holdSeconds}s held` : null,
              ].filter(Boolean).join(' · ')
              return (
                <li key={usage.exercise.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <Link to={`/exercises/${encodeURIComponent(usage.exercise.id)}`} className="text-sm font-semibold text-white hover:text-lime">{usage.exercise.name}</Link>
                    <p className="mt-0.5 text-[10px] capitalize text-muted-soft">{relation}{usage.lastDate ? ` · last trained ${usage.lastDate}` : ' · not logged yet'}</p>
                    {skillProfile?.rationale && <p className="mt-1 text-[10px] text-muted">{skillProfile.rationale}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="muted">{usage.sessions} sessions</Badge>
                    <Badge tone="muted">{usage.sets} sets</Badge>
                    {volume && <Badge tone="lime">{volume}</Badge>}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">No library exercises are linked yet. Map ladder steps in Edit, or add skill relationships in the Exercise Library.</p>
        )}
      </Card>
    </Stagger>
  )
}
