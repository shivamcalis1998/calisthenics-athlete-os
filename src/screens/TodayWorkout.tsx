'use client'

// ============================================================================
// Today's Workout — backend-driven. Reads the user's edited plan (day →
// sections → exercises, with images) and launches the trainer with the SAME
// exercises. Completion ticks persist to /api/day-completions.
// ============================================================================
import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useSearchParams } from 'next/navigation'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Link } from '@/components/router'
import { Icons } from '@/components/icons'
import { Card, EmptyState, RingProgress, Badge, ProgressBar } from '@/components/ui'
import { TodaySkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import WorkoutMode from '@/components/WorkoutMode'
import { dayCount, flattenExercises, targetLabel, orderDays, dayOrderIndex, cycleTodayKey, cycleShortLabel, planExerciseVisualMedia, type PlanDay } from '@/lib/plan'
import { buildAdaptiveSession, type RecoverySnapshot, type RecentWorkout } from '@/lib/adaptiveCoach'
import type { WorkoutLog } from '@/store/types'
import { ExerciseMedia } from '@/components/ExerciseMedia'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const todayISO = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}` }
const todayDateStr = () => { const n = new Date(); return `${n.getDate()} ${MONTHS[n.getMonth()]} ${n.getFullYear()}` }
const sessionLocalDate = (log: WorkoutLog) => {
  if (!log.startedAt) return log.date
  const date = new Date(log.startedAt)
  if (Number.isNaN(date.getTime())) return log.date
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const phaseName = (w: number) => (w <= 4 ? 'Foundation' : w <= 8 ? 'Strength & Skill' : 'Consolidation')

export default function TodayWorkout() {
  const params = useSearchParams()

  type TodayCache = { plan: PlanDay[]; dayDone: Record<string, string[]>; currentWeek: number }
  const [plan, setPlan] = useState<PlanDay[]>(() => cacheGet<TodayCache>('today')?.plan ?? [])
  const [dayDone, setDayDone] = useState<Record<string, string[]>>(() => cacheGet<TodayCache>('today')?.dayDone ?? {})
  const [currentWeek, setCurrentWeek] = useState(() => cacheGet<TodayCache>('today')?.currentWeek ?? 1)
  const [loading, setLoading] = useState(() => !cacheHas('today'))
  const [coachLoading, setCoachLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [recoveryEntries, setRecoveryEntries] = useState<RecoverySnapshot[]>([])
  const [recentWorkouts, setRecentWorkouts] = useState<RecentWorkout[]>([])
  const [sessionLogs, setSessionLogs] = useState<WorkoutLog[]>([])
  const [sel, setSel] = useState<string>('')
  const [wm, setWm] = useState<{ open: boolean; startId?: string; mode?: 'adaptive' | 'full' }>({ open: false })

  const load = useCallback(async () => {
    setError(null)
    setCoachLoading(true)
    try {
      let planRes = await api.getPlan()
      if (!planRes.plan || planRes.plan.length === 0) { await api.provision(); planRes = await api.getPlan() }
      const [dc, prog, recovery, sessions] = await Promise.all([
        api.getDayCompletions(),
        api.getProgramme().catch(() => ({ currentWeek: 1 })),
        api.getRecovery().catch(() => ({ entries: [] })),
        api.getSessions().catch(() => ({ logs: [] })),
      ])
      const bundle: TodayCache = { plan: planRes.plan as PlanDay[], dayDone: dc.dayDone ?? {}, currentWeek: prog.currentWeek ?? 1 }
      setPlan(bundle.plan); setDayDone(bundle.dayDone); setCurrentWeek(bundle.currentWeek)
      setRecoveryEntries((recovery.entries ?? []) as RecoverySnapshot[])
      const logs = (sessions.logs ?? []) as WorkoutLog[]
      setSessionLogs(logs)
      setRecentWorkouts(logs as RecentWorkout[])
      cacheSet('today', bundle)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workout.')
    } finally { setLoading(false); setCoachLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const refreshMedia = () => { void api.refreshCatalog().then(() => load()).catch(() => undefined) }
    window.addEventListener('exercise-media-updated', refreshMedia)
    return () => window.removeEventListener('exercise-media-updated', refreshMedia)
  }, [load])

  const tKey = cycleTodayKey(plan)

  useEffect(() => {
    const qp = params.get('day')
    if (qp) setSel(qp)
  }, [params])
  useEffect(() => { if (!sel && plan.length) setSel(cycleTodayKey(plan)) }, [plan, sel])

  if (loading) return <TodaySkeleton />
  if (error) {
    return <div className="animate-fade-in"><div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div></div>
  }

  const dd = plan.find((d) => d.key === sel) ?? plan.find((d) => d.key === tKey) ?? plan[0]
  if (!dd) return <div className="animate-fade-in"><Card className="p-10"><EmptyState icon="ClipboardCheck" title="No plan yet" description="Build your cycle in the Plan Builder." /></Card></div>

  const selIso = todayISO()
  const latestSession = sessionLogs
    .filter((log) => log.dayKey === dd.key && sessionLocalDate(log) === selIso)
    .sort((a, b) => (b.startedAt ?? b.date).localeCompare(a.startedAt ?? a.date))[0]
  const exIds = flattenExercises(dd).map((e) => e.id)
  const doneIds = (dayDone[selIso] ?? []).filter((id) => exIds.includes(id))
  const pct = exIds.length ? Math.round((doneIds.length / exIds.length) * 100) : 0
  const isToday = dd.key === tKey
  const utcIso = new Date().toISOString().slice(0, 10)
  const checkIn = recoveryEntries.find((entry) => entry.date === selIso) ?? recoveryEntries.find((entry) => entry.date === utcIso)
  const coach = buildAdaptiveSession(dd, checkIn, recentWorkouts)
  const workoutDay = coach.day

  const toggle = (id: string) => {
    const has = (dayDone[selIso] ?? []).includes(id)
    setDayDone((m) => {
      const cur = new Set(m[selIso] ?? [])
      has ? cur.delete(id) : cur.add(id)
      return { ...m, [selIso]: [...cur] }
    })
    void api.toggleDayCompletion(selIso, id, !has).catch(() => void load())
  }

  const persistDone = (ids: string[]) => {
    setDayDone((m) => ({ ...m, [selIso]: ids }))
    void api.setDayCompletions(selIso, ids).catch(() => void load())
  }

  return (
    <Stagger className="w-full min-w-0 overflow-x-clip pb-20">
      {/* header */}
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[28px]">{isToday ? "Today's Workout" : dd.title}</h1>
          <p className="mt-1 text-sm text-muted">{todayDateStr()} · Day {dayOrderIndex(dd.key)} of {plan.length} · Week {currentWeek} of 12 · {phaseName(currentWeek)}</p>
        </div>
      </div>

      <div className="mb-4 grid gap-2.5 sm:grid-cols-2">
            <button disabled={coachLoading || dayCount(dd) === 0} onClick={() => setWm({ open: true, mode: 'adaptive' })}
              className="group flex min-h-[62px] items-center gap-3 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 px-4 py-3 text-left text-ink-900 shadow-go transition hover:-translate-y-px hover:brightness-105 disabled:cursor-wait disabled:opacity-60">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-black/10"><Icons.Sparkles size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Start Adaptive Workout</span>
                <span className="mt-0.5 block text-[11px] font-medium text-ink-900/75">Use today&apos;s coach recommendations</span>
              </span>
              <Icons.ArrowRight size={17} className="shrink-0 transition-transform group-hover:translate-x-0.5" />
            </button>
            <button disabled={coachLoading || dayCount(dd) === 0} onClick={() => setWm({ open: true, mode: 'full' })}
              className="group flex min-h-[62px] items-center gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-4 py-3 text-left text-white transition hover:border-white/20 hover:bg-white/[0.06] disabled:cursor-wait disabled:opacity-60">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-muted"><Icons.Dumbbell size={17} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Start Full Workout</span>
                <span className="mt-0.5 block text-[11px] text-muted">Follow your original plan</span>
              </span>
              <Icons.ArrowRight size={17} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
            </button>
          </div>
      {/* day strip */}
      <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
        {orderDays(plan).map((d) => {
          const on = d.key === sel
          const isTod = d.key === tKey
          return (
            <motion.button key={d.key} onClick={() => setSel(d.key)} whileTap={{ scale: 0.94 }}
              className={`flex shrink-0 flex-col items-center rounded-xl px-3.5 py-2 transition ${
                on ? 'border border-lime/40 bg-lime/15 text-lime' : isTod ? 'glass-chip border-lime/25 text-white' : 'glass-chip text-muted hover:text-white'}`}>
              <b className="text-base font-bold leading-none">{dayOrderIndex(d.key)}</b>
              <span className="mt-1 whitespace-nowrap text-[11px]">{cycleShortLabel(d)}</span>
            </motion.button>
          )
        })}
      </div>

      {/* hero summary */}
      <Card className="mb-4 flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge tone="lime">{dd.isRest ? 'Recovery' : dd.title}</Badge>
          <h2 className="mt-2 text-xl font-bold text-white">{dd.title}</h2>
          <p className="mt-1 text-sm text-muted">{dd.focus || 'Rest and recover.'}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5"><Icons.List size={14} className="text-lime" /> {dayCount(dd)} exercises</span>
            <span className="inline-flex items-center gap-1.5"><Icons.Layers size={14} className="text-lime" /> {dd.sections.length} sections</span>
          </div>
        </div>
        <RingProgress value={pct} size={92} stroke={9} label={`${pct}%`} sublabel={`${doneIds.length}/${exIds.length}`} />
      </Card>

      <Card className="relative mb-4 overflow-hidden border-lime/20 bg-gradient-to-br from-[#171B1B] via-[#111414] to-[#14190F] p-0">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-lime/[0.06] blur-3xl" />
        <div className="relative p-4 sm:p-5 lg:p-6">
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-lime/20 bg-lime/10 text-lime shadow-[0_0_24px_rgba(201,229,0,0.08)]"><Icons.Sparkles size={20} /></span>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-lime">Personalized for today</p>
                <h2 className="mt-0.5 truncate text-lg font-bold tracking-tight text-white">Adaptive Coach</h2>
              </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
              {coach.score != null && (
                <div className="flex min-w-[124px] items-center gap-2.5 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-2">
                  <span className="text-lg font-bold leading-none text-white">{coach.score}%</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-muted">Recovery</span>
                    <ProgressBar value={coach.score} className="mt-1 !h-1 w-16" />
                  </span>
                </div>
              )}
              <Badge className="max-w-full whitespace-normal text-center" tone={coach.score == null ? 'muted' : coach.score < 60 ? 'red' : coach.score < 80 ? 'amber' : 'lime'}>
                {coach.status}
              </Badge>
            </div>
          </div>

          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#CDD1D2]">{coach.reason}</p>

          {coach.changes.length > 0 ? (
            <section className="mt-5 border-t border-white/[0.08] pt-4">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">Today&apos;s adjustments</h3>
                  <p className="mt-0.5 text-xs text-muted">Every exercise change is listed below.</p>
                </div>
                <Badge tone="muted">{coach.changes.length} {coach.changes.length === 1 ? 'change' : 'changes'}</Badge>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {coach.changes.map((change) => {
                  const divider = change.indexOf(':')
                  const exercise = divider < 0 ? change : change.slice(0, divider)
                  const detail = divider < 0 ? '' : change.slice(divider + 1).trim()
                  return (
                    <li key={change} className="flex min-w-0 items-start gap-2.5 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-3 transition-colors hover:border-lime/20 hover:bg-lime/[0.04]">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-lime/10 text-lime"><Icons.ArrowRight size={13} /></span>
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold leading-snug text-white">{exercise}</span>
                        {detail && <span className="mt-1 block break-words text-[11px] leading-relaxed text-muted">{detail}</span>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-black/15 px-3 py-3">
              <Icons.CheckCircle2 size={16} className="mt-0.5 shrink-0 text-lime" />
              <p className="text-xs leading-relaxed text-muted">Your plan stays as written today. The coach will suggest changes when your recovery or logged results call for them.</p>
            </div>
          )}


          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-soft"><Icons.Lightbulb size={13} /> Logged sets update linked skill practice; ladder steps advance when their mapped target is met.</span>
            {!checkIn && !dd.isRest && <Link to="/recovery" className="inline-flex items-center gap-1 text-xs font-semibold text-lime hover:underline">Log today&apos;s recovery <Icons.ChevronRight size={13} /></Link>}
          </div>
        </div>
      </Card>

      <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h2 className="text-sm font-semibold text-white">{latestSession ? 'Session results' : 'Workout preview'}</h2>
          <p className="mt-0.5 text-xs text-muted">{latestSession ? 'Your recorded sets beside the targets used for this session.' : 'Targets shown here reflect the adaptive option.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {latestSession && <Badge tone="lime">{latestSession.title} · {latestSession.totalSets} sets · {Math.floor(latestSession.durationSeconds / 60)} min</Badge>}
          <Badge tone={coach.changes.length ? 'lime' : 'muted'}>{coach.changes.length ? 'Adaptive targets' : 'Plan as written'}</Badge>
          {latestSession && <Link to="/history" className="inline-flex h-7 items-center gap-1 text-[11px] font-semibold text-lime hover:underline">All history<Icons.ChevronRight size={13} /></Link>}
        </div>
      </div>

      {/* sections */}
      {dd.sections.length === 0 ? (
        <Card className="p-8"><EmptyState icon="Layers" title={dd.isRest ? 'Rest day' : 'No exercises yet'} description={dd.isRest ? 'Prioritise sleep, mobility and nutrition.' : 'Add exercises to this day in the Plan Builder.'} /></Card>
      ) : (
        <Stagger className="grid min-w-0 gap-3.5 lg:grid-cols-2">
          {workoutDay.sections.map((s) => (
            <Card key={s.id} className="w-full max-w-full min-w-0 overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                <Icons.Layers size={15} className="text-lime" />
                <h3 className="min-w-0 truncate text-sm font-semibold text-white">{s.name}</h3>
                <span className="ml-auto text-[11px] text-muted-soft">{s.exercises.length} {s.exercises.length === 1 ? 'exercise' : 'exercises'}</span>
              </div>
              <ul className="min-w-0 divide-y divide-line">
                {s.exercises.map((e) => {
                  const done = (dayDone[selIso] ?? []).includes(e.id)
                  const logged = latestSession?.exercises.find((item) => item.exerciseId === e.id || item.name.trim().toLowerCase() === e.name.trim().toLowerCase())
                  const actualSets = logged?.sets.filter((set) => set.done) ?? []
                  const actualLabel = actualSets.map((set) => {
                    if (logged?.metric === 'hold' || logged?.metric === 'duration') return `${set.holdSeconds ?? 0}s`
                    if (logged?.metric === 'distance') return `${set.reps ?? 0} km`
                    return `${set.reps ?? 0} reps`
                  }).join(' · ')
                  const recordedTarget = logged
                    ? `${logged.targetSets ?? e.sets} × ${logged.metric === 'hold' || logged.metric === 'duration' ? `${logged.targetHold ?? e.holdSeconds ?? '—'} sec` : logged.targetReps ?? e.reps ?? '—'}`
                    : ''
                  return (
                    <li key={e.id} className={`flex min-w-0 items-center gap-2 overflow-hidden px-3 py-2.5 sm:gap-3 sm:px-4 ${done && !latestSession ? 'opacity-60' : ''}`}>
                      <button disabled={coachLoading} onClick={() => setWm({ open: true, startId: e.id, mode: 'adaptive' })} className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-line bg-ink-600 disabled:cursor-wait disabled:opacity-60" aria-label={`Start adaptive session at ${e.name}`}>
                        <ExerciseMedia media={planExerciseVisualMedia(e)} title={e.name} movementPattern={e.movementPattern} compact className="h-full w-full" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className={`truncate text-sm font-medium text-white ${done && !latestSession ? 'line-through' : ''}`}>{e.name}</div>
                        <div className="mt-0.5 flex min-w-0 flex-wrap gap-x-1 text-[11px] text-muted">
                          {latestSession ? (
                            <>
                              <span>Target: {recordedTarget || `${e.sets} × ${targetLabel(e)}`}</span>
                              <span className="text-white/25">·</span>
                              <span className={actualSets.length ? 'font-semibold text-lime' : 'text-muted'}>{actualSets.length ? `You did ${actualSets.length} ${actualSets.length === 1 ? 'set' : 'sets'}: ${actualLabel}` : logged?.skipped ? 'Skipped' : 'No sets logged'}</span>
                            </>
                          ) : <span>{e.sets} × {targetLabel(e)}{e.restSeconds ? ` · rest ${e.restSeconds}s` : ''}</span>}
                          {e.skillTag && <span className="text-lime/80 sm:hidden">· {e.skillTag}</span>}
                        </div>
                      </div>
                      {e.skillTag && <Badge className="hidden max-w-[100px] shrink-0 truncate sm:inline-flex" tone="lime">{e.skillTag}</Badge>}
                      <button onClick={() => toggle(e.id)} aria-pressed={done} aria-label={`Mark ${e.name} complete`}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition ${done ? 'border-lime bg-lime text-ink-900' : 'border-[#5a6063] bg-ink-600 text-transparent hover:border-lime hover:text-lime/50'}`}>
                        <Icons.Check size={14} strokeWidth={3} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Card>
          ))}
        </Stagger>
      )}

      {wm.open && (
        <WorkoutMode
          day={wm.mode === 'full' ? dd : workoutDay}
          startId={wm.startId}
          initialDone={dayDone[selIso] ?? []}
          currentWeek={currentWeek}
          onPersistDone={persistDone}
          onClose={() => { setWm({ open: false }); void load() }}
        />
      )}
    </Stagger>
  )
}
