'use client'

import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from '@/components/router'
import { Icons } from '@/components/icons'
import { useAuth } from '@/store/useAuth'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { motion } from 'framer-motion'
import { Card, EmptyState } from '@/components/ui'
import { DashboardSkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import {
  computeStreak,
  getDayPlan,
  latestMetric,
  weeklyCompletion,
} from '@/lib/selectors'
import { cycleTodayKey, orderDays, dayOrderIndex } from '@/lib/plan'
import { formatShortDate } from '@/lib/utils'
import { DEFAULT_PROFILE, DEFAULT_NUTRITION_TARGETS, DEFAULT_REC } from '@/data/seed'
import type {
  DayPlan, MealEntry, MetricEntry, Milestone, NutritionTargets, Profile, ProgrammeWeek, RecObj, Skill, WeekdayKey,
} from '@/store/types'

// The subset of state the Dashboard renders, assembled from /api/bootstrap.
interface DashState {
  profile: Profile
  workoutLogs: { date: string }[]
  currentWeek: number
  programme: ProgrammeWeek[]
  dayDone: Record<string, string[]>
  plan: DayPlan[]
  metricEntries: MetricEntry[]
  skills: Skill[]
  meals: MealEntry[]
  nutritionTargets: NutritionTargets
  rec: RecObj
  milestones: Milestone[]
}

const EMPTY_DASH: DashState = {
  profile: DEFAULT_PROFILE,
  workoutLogs: [],
  currentWeek: 1,
  programme: [],
  dayDone: {},
  plan: [],
  metricEntries: [],
  skills: [],
  meals: [],
  nutritionTargets: DEFAULT_NUTRITION_TARGETS,
  rec: DEFAULT_REC,
  milestones: [],
}

interface RecEntry { date: string; readiness: number; sleep: number; soreness: 'Low' | 'Moderate' | 'High'; energy?: number; fatigue?: number }

const phaseFor = (week: number) => (week <= 4 ? 1 : week <= 8 ? 2 : 3) as 1 | 2 | 3
const phaseNameFor = (p: number) => (p === 1 ? 'Foundation' : p === 2 ? 'Strength & Skill Development' : 'Consolidation & Testing')

/** Shape the bootstrap payload into the Dashboard's state (flatten plan sections, enrich programme). */
function adaptBootstrap(b: Record<string, any>): DashState {
  return {
    profile: (b.profile as Profile) ?? DEFAULT_PROFILE,
    workoutLogs: (b.workoutLogs ?? []) as { date: string }[],
    currentWeek: b.currentWeek ?? 1,
    programme: ((b.programme ?? []) as any[]).map((w) => {
      const phase = phaseFor(w.week)
      return { week: w.week, phase, phaseName: phaseNameFor(phase), isDeload: w.week === 4 || w.week === 8, isEvaluation: w.week === 12, completedDays: w.completedDays ?? {}, missedDays: w.missedDays ?? {}, notes: w.notes ?? '' } as ProgrammeWeek
    }),
    dayDone: (b.dayDone ?? {}) as Record<string, string[]>,
    plan: ((b.plan ?? []) as any[]).map((d) => ({
      key: d.key as WeekdayKey, label: d.label, title: d.title, focus: d.focus, isRest: d.isRest,
      exercises: (d.sections ?? []).flatMap((s: any) => s.exercises ?? []),
    })) as DayPlan[],
    metricEntries: (b.metricEntries ?? []) as MetricEntry[],
    skills: (b.skills ?? []) as Skill[],
    meals: (b.meals ?? []) as MealEntry[],
    nutritionTargets: (b.nutritionTargets as NutritionTargets) ?? DEFAULT_NUTRITION_TARGETS,
    rec: (b.rec as RecObj) ?? DEFAULT_REC,
    milestones: (b.milestones ?? []) as Milestone[],
  }
}

const maskFade: React.CSSProperties = {
  WebkitMaskImage:
    'linear-gradient(90deg,transparent 0,#000 22%,#000 82%,transparent 100%),linear-gradient(#000 70%,transparent 100%)',
  WebkitMaskComposite: 'source-in',
  maskImage:
    'linear-gradient(90deg,transparent 0,#000 22%,#000 82%,transparent 100%),linear-gradient(#000 70%,transparent 100%)',
  maskComposite: 'intersect',
}

export default function Dashboard() {
  const [state, setState] = useState<DashState>(() => cacheGet<DashState>('dashboard') ?? EMPTY_DASH)
  const [loading, setLoading] = useState(!cacheHas('dashboard'))
  const authUser = useAuth((s) => s.user)
  const navigate = useNavigate()
  const [recEntries, setRecEntries] = useState<RecEntry[]>(() => cacheGet<RecEntry[]>('dash-rec') ?? [])
  const [runsState, setRunsState] = useState<{ date: string; distanceKm: number; durationMin: number }[]>(() => cacheGet('dash-runs') ?? [])
  const [skipsState, setSkipsState] = useState<{ date: string; skips: number; durationMin: number }[]>(() => cacheGet('dash-skips') ?? [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        let b = await api.bootstrap()
        if (!b?.profile && !(b?.plan?.length)) { await api.provision(); b = await api.bootstrap() }
        const adapted = adaptBootstrap(b)
        if (alive) { setState(adapted); cacheSet('dashboard', adapted) }
      } catch { /* keep cached/empty state */ } finally { if (alive) setLoading(false) }
      try {
        const rc = await api.getRecovery()
        if (alive) { const es = (rc.entries ?? []) as RecEntry[]; setRecEntries(es); cacheSet('dash-rec', es) }
      } catch { /* ignore */ }
      try {
        const cardio = await api.getCardio()
        if (alive) {
          const rs = (cardio.runs ?? []) as { date: string; distanceKm: number; durationMin: number }[]; setRunsState(rs); cacheSet('dash-runs', rs)
          const sk = (cardio.skips ?? []) as { date: string; skips: number; durationMin: number }[]; setSkipsState(sk); cacheSet('dash-skips', sk)
        }
      } catch { /* ignore */ }
    })()
    return () => { alive = false }
  }, [])
  const tKey = cycleTodayKey(state.plan) as WeekdayKey
  const today = getDayPlan(state, tKey)
  const streak = computeStreak(state.workoutLogs)
  const completion = weeklyCompletion(state)
  const phase = state.programme.find((w) => w.week === state.currentWeek)
  const week = state.programme.find((w) => w.week === state.currentWeek)
  const name = (authUser?.name ?? state.profile.name).split(' ')[0]

  const stat = (metricId: string, fallback: string) => {
    const l = latestMetric(state, metricId)
    return l ? `${l.value}` : fallback
  }

  // "sec" value, but only when there is a real number (metric or non-zero baseline)
  const secStat = (metricId: string, baseline: number) => {
    const l = latestMetric(state, metricId)
    const v = l ? l.value : baseline
    return v ? `${v} sec` : '—'
  }
  // Running = latest logged run (km · min); falls back to the onboarding baseline string.
  const latestRun = [...runsState].sort((a, b) => b.date.localeCompare(a.date))[0]
  const running = latestRun
    ? `${latestRun.distanceKm} km · ${latestRun.durationMin} min`
    : state.profile.baselines.running || '—'
  // Skipping = latest logged skip session (count or minutes).
  const latestSkip = [...skipsState].sort((a, b) => b.date.localeCompare(a.date))[0]
  const skipping = latestSkip
    ? [
        latestSkip.skips ? `${latestSkip.skips} skips` : '',
        latestSkip.durationMin ? `${latestSkip.durationMin} min` : '',
      ].filter(Boolean).join(' · ') || '—'
    : '—'
  const statTiles = [
    { icon: 'Scale' as const, value: `${stat('m-weight', String(state.profile.weightKg))} kg`, label: 'Weight' },
    { icon: 'ArrowUp' as const, value: stat('m-pullups', state.profile.baselines.pullUps) || '—', label: 'Pull-ups' },
    { icon: 'ArrowDown' as const, value: stat('m-dips', state.profile.baselines.dips) || '—', label: 'Dips' },
    { icon: 'MoveDown' as const, value: stat('m-pushups', state.profile.baselines.pushUps) || '—', label: 'Push-ups' },
    { icon: 'Minus' as const, value: secStat('m-lsit', state.profile.baselines.lSitSeconds), label: 'L-Sit' },
    { icon: 'MoveVertical' as const, value: secStat('m-wallhs', state.profile.baselines.wallHandstandSeconds), label: 'Wall handstand' },
    { icon: 'Footprints' as const, value: running || '—', label: 'Running' },
    { icon: 'SkipForward' as const, value: skipping, label: 'Skipping' },
    { icon: 'Trophy' as const, value: `${state.workoutLogs.length}`, label: 'Sessions' },
  ]

  // Performance chart — real strength metrics over time
  const perfData = useMemo(() => {
    const ids = [
      { id: 'm-pullups', key: 'Pull-ups' },
      { id: 'm-dips', key: 'Dips' },
      { id: 'm-pushups', key: 'Push-ups' },
    ]
    const dates = new Set<string>()
    for (const { id } of ids)
      state.metricEntries.filter((e) => e.metricId === id).forEach((e) => dates.add(e.date))
    const sorted = [...dates].sort()
    if (sorted.length < 2) return []
    return sorted.map((d) => {
      const row: Record<string, unknown> = { label: formatShortDate(d) }
      for (const { id, key } of ids) {
        const e = state.metricEntries.find((x) => x.metricId === id && x.date === d)
        if (e) row[key] = e.value
      }
      return row
    })
  }, [state.metricEntries])

  // Skill rings — all tracked skills (new ones appear automatically)
  const skillRings = state.skills.map((sk) => ({ name: sk.name, pct: sk.pct, id: sk.id }))

  // Nutrition today
  const nut = useMemo(() => {
    const todayISOstr = new Date().toISOString().slice(0, 10)
    const meals = state.meals.filter((m) => m.date === todayISOstr)
    const sum = (k: 'calories' | 'proteinG' | 'carbsG' | 'fatG') => meals.reduce((a, m) => a + m[k], 0)
    const t = state.nutritionTargets
    return {
      cal: Math.round(sum('calories')), calT: t.calories,
      p: Math.round(sum('proteinG')), pT: t.proteinG,
      c: Math.round(sum('carbsG')), cT: t.carbsG,
      f: Math.round(sum('fatG')), fT: t.fatG,
      pct: Math.min(100, Math.round((sum('calories') / (t.calories || 1)) * 100)),
    }
  }, [state.meals, state.nutritionTargets])

  // Recovery — real readiness trend from logged check-ins (/api/recovery)
  const latestRec = recEntries[0]
  const rec = latestRec
    ? { sleep: latestRec.sleep, energy: latestRec.energy ?? 0, fatigue: latestRec.fatigue ?? 0, soreness: latestRec.soreness, readiness: latestRec.readiness, mob: [] as string[] }
    : state.rec
  const recBars = recEntries.slice(0, 14).reverse().map((e) => Math.max(3, Math.round((e.readiness || 0) * 7)))

  // Milestones
  const nextMilestone = state.milestones.find((m) => !m.achieved)
  const achievedPct = state.milestones.length ? Math.round((state.milestones.filter((m) => m.achieved).length / state.milestones.length) * 100) : 0

  const hour = new Date().getHours()

  if (loading) return <DashboardSkeleton />

  return (
    <Stagger className="space-y-5 overflow-x-clip">
      {/* ===================== HERO ===================== */}
      <section className="relative isolate min-h-[230px]">
        <div
          className="pointer-events-none absolute right-0 top-[-40px] z-0 w-[min(560px,62%)] lg:right-10"
          style={maskFade}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/athlete/hero-planche.jpg"
            alt=""
            className="w-full"
            style={{ filter: 'grayscale(1) contrast(1.08) brightness(0.95)' }}
          />
        </div>

        <div className="relative z-10 max-w-xl pt-2">
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-[40px]">
            {hour < 12 ? 'Good morning' : hour < 17 ? 'Welcome back'  : 'Good evening'},{' '}
            <em className="not-italic text-lime">{name}!</em>
          </h1>
          <h2 className="mt-1.5 text-xl font-medium text-[#D5D8DA] sm:text-2xl">Train. Progress. Achieve.</h2>
          <div className="mt-3.5 inline-block rounded-[20px] bg-gradient-to-b from-lime-300 to-lime-500 px-4 py-1.5 text-sm font-bold text-lime-on">
            Week {state.currentWeek} of 12 <span className="mx-2">•</span> Phase {phase?.phase}: {phase?.phaseName}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <div className="flex h-16 items-center gap-3.5 rounded-xl border border-line bg-ink-600/85 px-4 backdrop-blur">
              <Icons.Flame size={30} className="text-ember" fill="currentColor" />
              <div>
                <div className="text-[13px] text-[#C8CBCD]">Streak</div>
                <div className="text-lg font-bold">{streak} Days</div>
              </div>
            </div>
            <div className="flex h-16 items-center gap-3.5 rounded-xl border border-line bg-ink-600/85 px-4 backdrop-blur">
              <span className="grid h-[30px] w-[30px] place-items-center rounded-full border-2 border-lime text-lime">
                <Icons.Check size={16} strokeWidth={3} />
              </span>
              <div>
                <div className="text-[13px] text-[#C8CBCD]">Weekly Completion</div>
                <div className="text-lg font-bold">{completion}%</div>
                <div className="mt-1 h-1 w-28 overflow-hidden rounded bg-[#2b2f31]">
                  <div className="h-full rounded bg-lime transition-all duration-700" style={{ width: `${completion}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== STAT TILES ===================== */}
      <motion.section
        className="relative z-[2] grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } } }}
      >
        {statTiles.map((s) => {
          const Icon = Icons[s.icon] as React.ElementType
          return (
            <motion.div
              key={s.label}
              variants={{ hidden: { opacity: 0, y: 12, scale: 0.96 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } } }}
              whileHover={{ y: -2 }}
              className="rounded-xl border border-line bg-gradient-to-b from-[#171A1B] to-[#101213] p-4 transition-colors hover:border-lime/30"
            >
              <Icon size={25} className="text-lime" strokeWidth={2} />
              <div className="mt-3 break-words text-base font-bold tracking-tight sm:text-xl">{s.value}</div>
              <div className="mt-0.5 text-[13px] text-[#BFC3C5]">{s.label}</div>
            </motion.div>
          )
        })}
      </motion.section>

      {/* ===================== ROW 2 ===================== */}
      <Stagger className="grid gap-3.5 lg:grid-cols-[1.4fr_1fr_1.4fr]">
        {/* Today's workout */}
        <Card className="relative h-full overflow-hidden p-5">
          {!today?.isRest && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/athlete/hero-planche.jpg"
                alt=""
                className="pointer-events-none absolute -right-16 bottom-0 z-0 w-80 opacity-50"
                style={{ filter: 'grayscale(1) brightness(0.9)', WebkitMaskImage: 'linear-gradient(90deg,transparent 5%,#000 60%)', maskImage: 'linear-gradient(90deg,transparent 5%,#000 60%)' }}
              />
              <div className="absolute inset-0 z-0 bg-gradient-to-r from-ink-700 via-ink-700/70 to-transparent" />
            </>
          )}
          <div className="relative z-10">
            <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
              <Icons.ClipboardCheck size={20} className="text-lime" /> Today&apos;s Workout
              <time className="ml-auto text-xs font-normal text-[#C6C9CB]">{new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</time>
            </h3>
            {today?.isRest ? (
              <div className="pt-6">
                <h4 className="text-xl font-bold">Rest Day</h4>
                <p className="mt-2 text-[13px] text-[#D0D3D5]">Recovery drives adaptation. Prioritise sleep, mobility and nutrition.</p>
                <button onClick={() => navigate('/recovery')} className="mt-6 inline-flex h-[42px] items-center gap-2 rounded-[10px] border border-line-strong bg-ink-600 px-6 text-sm font-semibold">
                  <Icons.HeartPulse size={16} /> Log recovery
                </button>
              </div>
            ) : (
              <>
                <h4 className="mt-8 text-[21px] font-bold tracking-tight">{today?.title}</h4>
                <p className="mt-2.5 text-[13px] text-[#D0D3D5]">Focus: {today?.focus}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#C9CCCE]">
                  <Icons.Clock size={15} className="text-lime" /> ~ {state.profile.sessionMinutes} min
                  <span className="text-muted-soft">•</span>
                  <Icons.List size={15} className="text-lime" /> {today?.exercises.length} Exercises
                  <span className="text-muted-soft">•</span>
                  <Icons.Target size={15} className="text-lime" /> {[...new Set(today?.exercises.map((e) => e.skillTag).filter(Boolean))][0] ?? 'Strength'}
                </div>
                <button onClick={() => navigate('/today')} className="mt-5 inline-flex h-[42px] items-center gap-2.5 rounded-[10px] bg-gradient-to-b from-lime-300 to-lime-500 px-6 text-sm font-bold text-lime-on shadow-go transition hover:-translate-y-px hover:brightness-105">
                  Start Workout <Icons.Play size={14} fill="currentColor" />
                </button>
              </>
            )}
          </div>
        </Card>

        {/* Weekly schedule */}
        <Card className="h-full p-5">
          <h3 className="flex items-center text-[15px] font-semibold">
            Training Cycle
            <Link to="/plan" className="ml-auto flex items-center gap-1.5 text-xs font-normal text-[#C6C9CB] hover:text-lime">
              View Full Plan <Icons.ArrowRight size={14} />
            </Link>
          </h3>
          <ul className="mt-3 space-y-0.5">
            {orderDays(state.plan).map((d) => {
              const done = week?.completedDays[d.key]
              const isToday = d.key === tKey
              const state_ = d.isRest ? 'rest' : done ? 'done' : isToday ? 'cur' : 'todo'
              return (
                <li key={d.key} className={`flex items-start gap-3 rounded-lg px-1.5 py-1.5 text-[13px] ${state_ === 'cur' ? 'bg-lime/[0.12] text-lime ring-1 ring-inset ring-lime/25' : ''}`}>
                  <span className={`mt-[1px] grid h-5 w-5 shrink-0 place-items-center rounded-full ${state_ === 'done' ? 'bg-lime text-lime-on' : state_ === 'cur' ? 'border-2 border-lime' : state_ === 'rest' ? 'text-[#9a9fa2]' : 'border-2 border-[#5a6063]'}`}>
                    {state_ === 'done' && <Icons.Check size={12} strokeWidth={3.4} />}
                    {state_ === 'rest' && <Icons.Moon size={13} />}
                    {state_ === 'cur' && <span className="h-[7px] w-[7px] rounded-full bg-lime" />}
                  </span>
                  <span className={`mt-[1px] w-7 shrink-0 font-medium ${state_ === 'cur' ? 'text-lime' : 'text-[#C9CCCE]'}`}>D{dayOrderIndex(d.key)}</span>
                  <span className={`min-w-0 flex-1 leading-tight ${state_ === 'done' ? 'text-[#A6F05A]' : ''}`}>{d.title}</span>
                </li>
              )
            })}
          </ul>
        </Card>

        {/* Performance overview */}
        <Card className="h-full p-5">
          <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
            <Icons.TrendingUp size={20} className="text-lime" /> Performance Overview
            <Link to="/progress" className="ml-auto flex items-center gap-1.5 text-xs font-normal text-[#C6C9CB] hover:text-lime">
              Details <Icons.ArrowRight size={14} />
            </Link>
          </h3>
          <div className="mt-2">
            {perfData.length ? (
              <MiniMultiLine
                data={perfData}
                height={180}
                series={[
                  { key: 'Pull-ups', name: 'Pull-ups', color: '#80F02A' },
                  { key: 'Dips', name: 'Dips', color: '#3B8CF5' },
                  { key: 'Push-ups', name: 'Push-ups', color: '#A35CF2' },
                ]}
              />
            ) : (
              <EmptyState icon="LineChart" title="No strength data yet" description="Log pull-ups, dips or push-ups in the Progress tracker to see your trend." />
            )}
          </div>
        </Card>
      </Stagger>

      {/* ===================== ROW 3 ===================== */}
      <Stagger className="grid gap-3.5 lg:grid-cols-[1.3fr_1fr_1fr]">
        {/* Skill development */}
        <Card className="h-full p-5">
          <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
            <Icons.Sparkles size={20} className="text-lime" /> Skill Development
            <Link to="/skills" className="ml-auto flex items-center gap-1.5 text-xs font-normal text-[#C6C9CB] hover:text-lime">
              View All <Icons.ArrowRight size={14} />
            </Link>
          </h3>
          <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4 xl:grid-cols-5">
            {skillRings.length === 0 && (
              <p className="col-span-full text-xs text-muted">No skills tracked yet. Add some in the Skills Lab.</p>
            )}
            {skillRings.map((s) => (
              <Link key={s.id} to={`/skills/${s.id}`} className="flex min-w-0 flex-col items-center gap-0.5 text-center text-[#D2D5D7]">
                <Ring pct={s.pct} size={54} />
                <span className="mt-1 w-full break-words text-[11px] leading-tight">{s.name}</span>
                <span className="text-[11px] font-semibold text-lime">{s.pct}%</span>
              </Link>
            ))}
          </div>
        </Card>

        {/* Nutrition today */}
        <Card className="h-full p-5">
          <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
            <Icons.Apple size={20} className="text-lime" /> Nutrition Today
            <Link to="/nutrition" className="ml-auto flex items-center gap-1.5 text-xs font-normal text-[#C6C9CB] hover:text-lime">
              Details <Icons.ArrowRight size={14} />
            </Link>
          </h3>
          <div className="mt-3 flex items-center gap-5">
            <Ring pct={nut.pct} size={82} stroke={7} big />
            <div className="min-w-0 flex-1">
              <MacroRow color="#6D7EE8" label="Protein" value={`${nut.p} / ${nut.pT} g`} />
              <MacroRow color="#3B8CF5" label="Carbs" value={`${nut.c} / ${nut.cT} g`} />
              <MacroRow color="#80F02A" label="Fats" value={`${nut.f} / ${nut.fT} g`} />
              <div className="mt-2 flex items-center gap-1.5 text-xs text-[#D9DCDE]">
                <Icons.Flame size={14} className="text-ember" fill="currentColor" /> ~ {nut.cal.toLocaleString()} / {nut.calT.toLocaleString()} kcal
              </div>
            </div>
          </div>
        </Card>

        {/* Recovery */}
        <Card className="h-full p-5">
          <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
            <Icons.HeartPulse size={20} className="text-lime" /> Recovery
            <span className="ml-auto flex items-center gap-1.5 rounded-lg border border-lime/25 bg-lime/[0.12] px-2.5 py-1 text-xs font-semibold text-lime">
              <Icons.Trophy size={13} /> {rec.readiness >= 8 ? 'Good' : rec.readiness >= 6 ? 'Okay' : 'Low'}
            </span>
          </h3>
          <div className="mt-3.5 flex gap-4">
            <dl className="shrink-0 space-y-0 text-xs">
              <KV k="Sleep" v={`${Math.floor(rec.sleep / 60)}h ${('0' + (rec.sleep % 60)).slice(-2)}m`} />
              <KV k="Readiness" v={`${rec.readiness}/10`} />
              <KV k="Soreness" v={rec.soreness} />
            </dl>
            <div className="flex flex-1 items-end gap-1" style={{ height: 72 }}>
              {recBars.length ? (
                recBars.map((v, i) => (
                  <div key={i} className="flex-1 rounded-sm bg-gradient-to-t from-lime-500 to-lime-300" style={{ height: `${Math.round((v / 70) * 100)}%` }} />
                ))
              ) : (
                <span className="m-auto text-[11px] text-[#9a9fa2]">No recovery trend yet</span>
              )}
            </div>
          </div>
        </Card>
      </Stagger>

      {/* ===================== ROW 4 ===================== */}
      <Stagger className="grid gap-3 lg:grid-cols-3">
        {/* 12-week programme */}
        <Card className="h-full p-4">
          <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
            <Icons.Layers size={20} className="text-lime" /> 12-Week Programme
            <span className="ml-auto text-xs font-normal text-[#D0D3D5]">Week {state.currentWeek} / 12</span>
          </h3>
          <div className="mt-3.5 flex h-[7px] gap-0.5">
            {state.programme.map((w) => (
              <span key={w.week} className={`flex-1 rounded-[1px] ${w.week < state.currentWeek ? 'bg-[#6FDC20]' : w.week === state.currentWeek ? 'bg-lime-300 shadow-[0_0_10px_rgba(161,255,66,0.45)]' : 'bg-[#272B2D]'}`} />
            ))}
          </div>
          <div className="mt-3.5 flex text-[11.5px] leading-tight text-[#C8CBCD]">
            <PhaseCol title="Phase 1" sub="Weeks 1-4" name="Foundation" active={phase?.phase === 1} />
            <PhaseCol title="Phase 2" sub="Weeks 5-8" name="Strength & Skills" active={phase?.phase === 2} />
            <PhaseCol title="Phase 3" sub="Weeks 9-12" name="Consolidation" active={phase?.phase === 3} />
          </div>
        </Card>

        {/* Next milestone */}
        <Card className="relative h-full overflow-hidden p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/athlete/milestone-muscleup.jpg" alt="" className="pointer-events-none absolute right-0 top-0 z-0 h-full w-[56%] object-cover" style={{ filter: 'grayscale(1) brightness(0.85)', WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 55%)', maskImage: 'linear-gradient(90deg,transparent,#000 55%)' }} />
          <div className="absolute inset-0 z-0 bg-gradient-to-r from-ink-700 via-ink-700/70 to-transparent" />
          <div className="relative z-10">
            <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
              <Icons.Trophy size={20} className="text-[#F4A81C]" /> Next Milestone
            </h3>
            <h4 className="mt-2.5 text-[21px] font-bold">{nextMilestone?.title ?? 'All milestones achieved!'}</h4>
            <div className="mt-2 flex items-center gap-3.5">
              <b className="text-[23px] font-bold text-lime">{achievedPct}%</b>
              <div className="h-1.5 w-2/5 overflow-hidden rounded bg-[#262A2C]">
                <div className="h-full rounded bg-gradient-to-r from-lime-500 to-lime-300" style={{ width: `${achievedPct}%` }} />
              </div>
            </div>
            <Link to="/roadmap" className="mt-2 inline-block text-xs text-[#C6C9CB] hover:text-lime">Roadmap journey →</Link>
          </div>
        </Card>

        {/* Roadmap */}
        <Card className="h-full p-4">
          <h3 className="flex items-center gap-2.5 text-[15px] font-semibold">
            <Icons.Map size={20} className="text-lime" /> Long-Term Roadmap
            <Link to="/roadmap" className="ml-auto flex items-center gap-1.5 text-xs font-normal text-[#C6C9CB] hover:text-lime">
              View <Icons.ArrowRight size={14} />
            </Link>
          </h3>
          <div className="relative mt-4 flex justify-between gap-1 px-1.5">
            <span className="absolute left-[12%] right-[12%] top-[11px] h-0.5 rounded bg-gradient-to-r from-lime-500 to-[#2e6a12]" />
            {[
              { b: 'Year 1', s: 'Foundation' },
              { b: 'Year 2', s: 'Advanced' },
              { b: 'Year 3', s: 'Academy' },
              { b: 'Year 4+', s: 'Pro', star: true },
            ].map((n, i) => (
              <div key={i} className="relative w-16 shrink-0 text-center text-[11px] leading-tight text-[#CDD0D2] sm:w-20 sm:text-[11.5px]">
                <div className={`mx-auto mb-2.5 grid h-6 w-6 place-items-center rounded-full border-2 border-lime ${n.star ? 'bg-lime' : 'bg-[#0c150a]'} ${i === 1 ? 'shadow-[0_0_0_4px_rgba(128,240,42,0.14),0_0_16px_rgba(128,240,42,0.55)]' : ''}`}>
                  {n.star ? <Icons.Star size={13} className="text-lime-on" fill="currentColor" /> : <span className="h-[7px] w-[7px] rounded-full bg-lime" />}
                </div>
                <b className="block font-medium text-white">{n.b}</b>
                {n.s}
              </div>
            ))}
          </div>
        </Card>
      </Stagger>
    </Stagger>
  )
}

function MiniMultiLine({ data, series, height = 180 }: { data: Record<string, unknown>[]; series: { key: string; name: string; color: string }[]; height?: number }) {
  const W = 480, H = height, pad = { l: 30, r: 12, t: 12, b: 24 }
  const nums = data.flatMap((d) => series.map((s) => Number(d[s.key])).filter((v) => !Number.isNaN(v)))
  const min = nums.length ? Math.min(...nums) : 0
  const max = nums.length ? Math.max(...nums) : 1
  const span = max - min || 1
  const n = data.length
  const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - pad.l - pad.r))
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b)
  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
        {[0, 0.5, 1].map((t) => { const yy = pad.t + t * (H - pad.t - pad.b); return <line key={t} x1={pad.l} x2={W - pad.r} y1={yy} y2={yy} stroke="rgba(255,255,255,0.06)" strokeWidth={1} /> })}
        {series.map((s) => {
          const pts = data.map((d, i) => { const v = Number(d[s.key]); return Number.isNaN(v) ? null : `${x(i)},${y(v)}` }).filter(Boolean).join(' ')
          return <polyline key={s.key} points={pts} fill="none" stroke={s.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        })}
        {series.map((s) => data.map((d, i) => { const v = Number(d[s.key]); return Number.isNaN(v) ? null : <circle key={`${s.key}-${i}`} cx={x(i)} cy={y(v)} r={2.5} fill={s.color} /> }))}
      </svg>
      <div className="mt-1 flex flex-wrap gap-3">
        {series.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5 text-[11px] text-muted"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.name}</span>)}
      </div>
    </div>
  )
}

function Ring({ pct, size = 60, stroke = 5, big }: { pct: number; size?: number; stroke?: number; big?: boolean }) {
  const r = (size - stroke * 2) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg className="absolute inset-0 -rotate-90" width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#252A27" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#80F02A" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)}
          style={{ transition: 'stroke-dashoffset 1.3s cubic-bezier(.2,.7,.2,1)', filter: 'drop-shadow(0 0 4px rgba(128,240,42,0.35))' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <b className={big ? 'text-xl font-bold' : 'text-[12.5px] font-semibold'}>{pct}%</b>
        {big && <small className="mt-0.5 text-[10px] text-[#D0D3D5]">Target</small>}
      </div>
    </div>
  )
}

function MacroRow({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex h-[23px] items-center gap-2 text-[12.5px] text-[#D2D5D7]">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
      {label}
      <em className="ml-auto whitespace-nowrap font-medium not-italic text-[#F1F3F4]">{value}</em>
    </div>
  )
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex h-[27px] items-center justify-between gap-6 text-[#D2D5D7]">
      <dt>{k}</dt>
      <dd className="font-semibold text-[#F1F3F4]">{v}</dd>
    </div>
  )
}

function PhaseCol({ title, sub, name, active }: { title: string; sub: string; name: string; active?: boolean }) {
  return (
    <div className="flex-1 pr-1.5">
      <b className={`block text-xs font-semibold ${active ? 'text-lime' : 'text-white'}`}>{title}</b>
      {sub}
      <br />
      {name}
    </div>
  )
}
