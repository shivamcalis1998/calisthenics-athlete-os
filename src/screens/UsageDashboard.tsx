'use client'

import { formLabel } from '@/lib/formHistory'
import { useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { Link } from '@/components/router'
import {
  Card, CardHeader, StatCard, Badge, Button, Input, Select,
  ProgressBar, RingProgress, EmptyState, PageHeader, PageSkeleton, Skeleton,
} from '@/components/ui'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Types (shape returned by /api/usage → admin_user_usage())
// ---------------------------------------------------------------------------
interface SkillItem { name: string; pct: number; id?: string }
export interface UsageUser {
  id: string
  email?: string | null
  name: string
  avatar?: string | null
  onboarded: boolean
  joined: string
  lastActive: string
  currentWeek: number
  startDate?: string | null
  weightKg?: number | null
  trainingDaysPerWeek?: number | null
  trainingDays: number
  trainingDates: string[]
  workouts: { count: number; totalSets: number; totalReps: number; totalVolumeKg: number; totalDurationSec: number }
  push: number
  pull: number
  legs: number
  holdSeconds: number
  cardio: { runs: number; runKm: number; runMin: number; skipSessions: number; skipCount: number; skipMin: number }
  skills: { count: number; avgPct: number; maxPct: number; mastered: number; list: SkillItem[] }
  prs: Record<string, number>
  programmeDaysCompleted: number
  recovery: { entries: number; avgReadiness: number; latestReadiness: number; latestSleepMin: number }
}

interface DayExercise { id: string; name: string; section?: string; done: boolean; completions: number; lastDate?: string | null }
interface UsageSet { reps?: number | null; holdSeconds?: number | null; weightKg?: number | null; rpe?: number | null; done: boolean }
interface UsageSessionExercise {
  exerciseId?: string | null; name: string; metric: string; form?: import('@/lib/formHistory').FormTotals; targetSets?: number | null
  targetReps?: string | null; targetHold?: string | null; skipped?: boolean; sets: UsageSet[]
}
interface UsageSession {
  id: string; date: string; startedAt?: string | null; finishedAt?: string | null; title?: string | null
  durationSeconds?: number | null; totalSets?: number | null; totalReps?: number | null
  totalVolumeKg?: number | null; exercises: UsageSessionExercise[]
}
interface DayDetail {
  key: string; label: string; title: string; focus?: string; isRest: boolean; sort: number
  total: number; doneCount: number; lastDate?: string | null; sessions: number
  exercises: DayExercise[]; workouts?: UsageSession[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const METRIC_LABELS: Record<string, string> = {
  'm-pullups': 'Pull-ups', 'm-dips': 'Dips', 'm-pushups': 'Push-ups',
  'm-wpullups': 'Weighted pull-up', 'm-wdips': 'Weighted dip',
  'm-squats': 'Squats', 'm-bss': 'Bulgarian split squat',
  'm-planche': 'Planche', 'm-frontlever': 'Front lever', 'm-backlever': 'Back lever',
  'm-lsit': 'L-sit', 'm-vsit': 'V-sit', 'm-flag': 'Human flag',
  'm-wallhs': 'Wall handstand', 'm-freehs': 'Freestanding handstand', 'm-hswalk': 'Handstand walk',
  'm-run1k': '1 km run', 'm-run5k': '5 km run', 'm-run10k': '10 km run', 'm-skip': 'Skipping',
  'm-weight': 'Bodyweight', 'm-waist': 'Waist', 'm-chest': 'Chest', 'm-shoulders': 'Shoulders',
  'm-arms': 'Arms', 'm-thighs': 'Thighs', 'm-bodyfat': 'Body fat',
}
const SEC_METRICS = new Set(['m-planche', 'm-frontlever', 'm-backlever', 'm-lsit', 'm-vsit', 'm-flag', 'm-wallhs', 'm-freehs'])
const KG_METRICS = new Set(['m-wpullups', 'm-wdips', 'm-weight'])
const MIN_METRICS = new Set(['m-run1k', 'm-run5k', 'm-run10k'])

function prettyMetric(id: string): string {
  return METRIC_LABELS[id] ?? id.replace(/^m-/, '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}
function metricUnit(id: string): string {
  if (SEC_METRICS.has(id)) return 's'
  if (KG_METRICS.has(id)) return 'kg'
  if (MIN_METRICS.has(id)) return 'min'
  if (id === 'm-waist' || id === 'm-chest' || id === 'm-shoulders' || id === 'm-arms' || id === 'm-thighs') return 'cm'
  if (id === 'm-bodyfat') return '%'
  return ''
}

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function relTime(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days}d ago`
  if (days < 30) return `${Math.floor(days / 7)}w ago`
  if (days < 365) return `${Math.floor(days / 30)}mo ago`
  return `${Math.floor(days / 365)}y ago`
}
function fmtDate(iso?: string | null): string {
  if (!iso) return '—'
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso)
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
function fmtDuration(sec: number): string {
  if (!sec) return '0m'
  const h = Math.floor(sec / 3600)
  const m = Math.round((sec % 3600) / 60)
  return h ? `${h}h ${m}m` : `${m}m`
}
/** Compact large numbers (12,345 → 12.3k) so they never overflow tiny tiles. */
function compact(n: number): string {
  if (n == null || isNaN(n)) return '0'
  return n >= 10000
    ? new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n)
    : n.toLocaleString()
}
function isActive7d(iso?: string | null): boolean {
  if (!iso) return false
  const d = new Date(iso)
  return !isNaN(d.getTime()) && Date.now() - d.getTime() < 7 * 86_400_000
}

/** Current consecutive-day training streak ending today or yesterday. */
function computeStreak(dates: string[]): number {
  if (!dates?.length) return 0
  const set = new Set(dates)
  let streak = 0
  const cursor = new Date()
  // allow the streak to still be "alive" if they trained today or yesterday
  if (!set.has(isoDay(cursor))) cursor.setDate(cursor.getDate() - 1)
  while (set.has(isoDay(cursor))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

// ---------------------------------------------------------------------------
// Small inline viz: 28-day activity strip
// ---------------------------------------------------------------------------
function ActivityStrip({ dates, days = 28 }: { dates: string[]; days?: number }) {
  const set = useMemo(() => new Set(dates ?? []), [dates])
  const cells = useMemo(() => {
    const out: { key: string; on: boolean }[] = []
    const d = new Date()
    for (let i = days - 1; i >= 0; i--) {
      const dd = new Date(d)
      dd.setDate(d.getDate() - i)
      const key = isoDay(dd)
      out.push({ key, on: set.has(key) })
    }
    return out
  }, [set, days])
  return (
    <div className="flex flex-wrap gap-1" aria-label={`Training activity, last ${days} days`}>
      {cells.map((c) => (
        <span
          key={c.key}
          title={c.key}
          className={cn('h-3.5 w-3.5 rounded-[4px]', c.on ? 'bg-lime' : 'bg-ink-500')}
        />
      ))}
    </div>
  )
}

function Avatar({ u, size = 40 }: { u: UsageUser; size?: number }) {
  const initial = (u.name || u.email || 'A').slice(0, 1).toUpperCase()
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-ink-600 font-bold text-lime"
      style={{ height: size, width: size, fontSize: size * 0.4 }}
    >
      {u.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={u.avatar} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        initial
      )}
    </span>
  )
}

function MovementBar({ label, value, max, tone }: { label: string; value: number; max: number; tone: 'lime' | 'blue' | 'amber' }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-semibold text-white">{value.toLocaleString()}</span>
      </div>
      <ProgressBar value={value} max={max || 1} tone={tone} />
    </div>
  )
}

function Mini({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-ink-600/40 px-3 py-2.5">
      <div className="label truncate">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="stat-value truncate text-base text-white sm:text-lg">{value}</span>
        {sub && <span className="shrink-0 text-[11px] font-medium text-muted">{sub}</span>}
      </div>
    </div>
  )
}

function dayShort(key: string): string {
  const m = /^day-?(\d+)$/i.exec(key)
  if (m) return `D${parseInt(m[1], 10)}`
  return (key.slice(0, 3) || '?').replace(/^\w/, (c) => c.toUpperCase())
}

function dayStatus(d: DayDetail): { label: string; tone: 'lime' | 'blue' | 'amber' | 'muted' | 'default' } {
  if (d.isRest) return { label: 'Rest', tone: 'muted' }
  if (d.total === 0) return { label: 'Empty', tone: 'muted' }
  if (d.doneCount === 0) return { label: 'Not started', tone: 'default' }
  if (d.doneCount >= d.total) return { label: 'Complete', tone: 'lime' }
  return { label: 'In progress', tone: 'amber' }
}

// ---------------------------------------------------------------------------
// Per-day completion (expandable)
// ---------------------------------------------------------------------------
function DayRow({ d }: { d: DayDetail }) {
  const [open, setOpen] = useState(false)
  const st = dayStatus(d)
  const missed = Math.max(0, d.total - d.doneCount)
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-ink-600/30">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-ink-600/50 focus-ring"
      >
        <span className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold',
          st.tone === 'lime' ? 'bg-lime/15 text-lime' : 'bg-ink-500 text-muted',
        )}>
          {dayShort(d.key)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-white">{d.title || d.label || dayShort(d.key)}</span>
            <Badge tone={st.tone}>{st.label}</Badge>
          </div>
          {!d.isRest && d.total > 0 && (
            <div className="mt-1.5 flex items-center gap-2">
              <ProgressBar value={d.doneCount} max={d.total} tone={d.doneCount >= d.total ? 'lime' : 'amber'} className="h-1.5 flex-1" />
              <span className="shrink-0 text-[11px] font-semibold text-muted">{d.doneCount}/{d.total}</span>
            </div>
          )}
        </div>
        <Icons.ChevronDown size={16} className={cn('shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="border-t border-line px-3 py-3">
          {!d.isRest && d.total > 0 && (
            <div className="mb-2.5 flex flex-wrap gap-1.5 text-[11px]">
              <Badge tone="lime"><Icons.Check size={11} /> {d.doneCount} done</Badge>
              <Badge tone={missed ? 'amber' : 'muted'}><Icons.X size={11} /> {missed} missed</Badge>
              <Badge tone="muted"><Icons.History size={11} /> {d.sessions} sessions</Badge>
              {d.lastDate && <Badge tone="muted"><Icons.Clock size={11} /> last {fmtDate(d.lastDate)}</Badge>}
            </div>
          )}
          {d.exercises.length === 0 ? (
            <p className="text-xs text-muted">{d.isRest ? 'Rest / recovery day.' : 'No exercises on this day.'}</p>
          ) : (
            <ul className="space-y-1">
              {d.exercises.map((ex) => (
                <li key={ex.id} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1">
                  <span className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                    ex.done ? 'bg-lime/15 text-lime' : 'border border-line-strong text-muted-soft',
                  )}>
                    {ex.done ? <Icons.Check size={12} /> : <Icons.X size={11} />}
                  </span>
                  <span className={cn('min-w-0 flex-1 truncate text-xs', ex.done ? 'text-white' : 'text-muted')}>
                    {ex.name}
                    {ex.section && <span className="ml-1.5 text-[10px] text-muted-soft">· {ex.section}</span>}
                  </span>
                  {ex.completions > 0 && <span className="shrink-0 text-[10px] text-muted-soft">×{ex.completions}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function targetSummary(exercise: UsageSessionExercise): string {
  const sets = exercise.targetSets == null ? '— sets' : `${exercise.targetSets} ${exercise.targetSets === 1 ? 'set' : 'sets'}`
  const dose = exercise.targetReps
    ? `${exercise.targetReps} reps`
    : exercise.targetHold
      ? `${exercise.targetHold} sec`
      : exercise.metric === 'distance' ? 'distance' : exercise.metric === 'duration' ? 'duration' : null
  return dose ? `${sets} × ${dose}` : sets
}

function actualSetSummary(set: UsageSet): string {
  return [
    set.reps != null ? `${set.reps} reps` : null,
    set.holdSeconds != null ? `${set.holdSeconds}s` : null,
    set.weightKg != null ? `${set.weightKg} kg` : null,
    set.rpe != null ? `RPE ${set.rpe}` : null,
  ].filter(Boolean).join(' · ') || 'No result saved'
}

function SessionExercise({ exercise }: { exercise: UsageSessionExercise }) {
  const doneSets = exercise.sets.filter((set) => set.done).length
  return (
    <div className="rounded-lg border border-line bg-ink-700/40 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white">{exercise.name}</div>
          {exercise.form && <p className="text-xs text-lime">{formLabel(exercise.form)}</p>}
          <div className="mt-1 text-[11px] text-muted">Target: {targetSummary(exercise)}</div>
        </div>
        <Badge tone={exercise.skipped ? 'amber' : doneSets ? 'lime' : 'muted'}>
          {exercise.skipped ? 'Skipped' : `${doneSets}/${exercise.sets.length} sets done`}
        </Badge>
      </div>
      {exercise.sets.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {exercise.sets.map((set, index) => (
            <span key={index} className={cn(
              'rounded-md border px-2 py-1 text-[10px]',
              set.done ? 'border-lime/20 bg-lime/5 text-lime' : 'border-line text-muted',
            )}>
              Set {index + 1}: {actualSetSummary(set)}{!set.done && ' · incomplete'}
            </span>
          ))}
        </div>
      ) : <p className="mt-2 text-[11px] text-muted-soft">No set details were saved for this exercise.</p>}
    </div>
  )
}

function WorkoutSessionCard({ session }: { session: UsageSession & { dayTitle?: string } }) {
  const [open, setOpen] = useState(false)
  const loggedSetCount = session.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)
  const setCount = loggedSetCount || session.totalSets || 0
  const reps = session.exercises.reduce((sum, exercise) => sum + exercise.sets.reduce((setSum, set) => setSum + (set.reps ?? 0), 0), 0) || session.totalReps || 0
  const duration = session.durationSeconds ?? 0
  const startTime = session.startedAt ? new Date(session.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : null
  const volume = session.totalVolumeKg ? `${Math.round(session.totalVolumeKg)} kg volume` : null
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-ink-600/30">
      <button onClick={() => setOpen((value) => !value)} className="flex w-full flex-wrap items-center gap-2.5 px-3 py-3 text-left hover:bg-ink-600/50 focus-ring">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime/10 text-lime"><Icons.Dumbbell size={15} /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-white">{session.title || 'Workout session'}</span>
          <span className="mt-0.5 block text-[10px] text-muted">{[session.dayTitle, startTime, `${session.exercises.length} exercises`, `${setCount} sets`, `${reps} reps`, volume].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="text-[10px] text-muted-soft">{duration > 0 && duration < 60 ? `${duration}s` : fmtDuration(duration)}</span>
        <Icons.ChevronDown size={15} className={cn('shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="space-y-2 border-t border-line p-3">
        {session.exercises.length ? session.exercises.map((exercise, index) => (
          <SessionExercise key={`${session.id}-${exercise.exerciseId ?? index}`} exercise={exercise} />
        )) : <p className="text-xs text-muted">This session has no saved exercise details.</p>}
      </div>}
    </div>
  )
}

function HistoryDateGroup({ date, sessions }: { date: string; sessions: (UsageSession & { dayTitle: string })[] }) {
  const [open, setOpen] = useState(false)
  const setCount = sessions.reduce((total, session) => total + (session.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0) || session.totalSets || 0), 0)
  const repCount = sessions.reduce((total, session) => total + (session.exercises.reduce((sum, exercise) => sum + exercise.sets.reduce((setSum, set) => setSum + (set.reps ?? 0), 0), 0) || session.totalReps || 0), 0)
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-ink-700/20">
      <button onClick={() => setOpen((value) => !value)} className="flex w-full flex-wrap items-center gap-2 px-3 py-2.5 text-left hover:bg-ink-600/40 focus-ring">
        <Icons.CalendarDays size={15} className="text-lime" />
        <span className="flex-1 text-xs font-semibold text-white">{fmtDate(date)}</span>
        <span className="text-[10px] text-muted">{sessions.length} {sessions.length === 1 ? 'session' : 'sessions'} · {setCount} sets · {repCount} reps</span>
        <Icons.ChevronDown size={14} className={cn('text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="space-y-2 border-t border-line p-2">{sessions.map((session) => <WorkoutSessionCard key={session.id} session={session} />)}</div>}
    </div>
  )
}

function WorkoutHistory({ days, expectedSessions }: { days: DayDetail[]; expectedSessions: number }) {
  const [year, setYear] = useState('all')
  const [month, setMonth] = useState('all')
  const [date, setDate] = useState('all')
  const sessions = useMemo(() => days.flatMap((day) => (day.workouts ?? []).map((session) => ({ ...session, dayTitle: day.title || day.label || day.key }))), [days])
  const years = [...new Set(sessions.map((session) => session.date.slice(0, 4)).filter(Boolean))].sort().reverse()
  const matchingYear = sessions.filter((session) => year === 'all' || session.date.startsWith(`${year}-`))
  const months = [...new Set(matchingYear.map((session) => session.date.slice(5, 7)).filter(Boolean))].sort()
  const matchingMonth = matchingYear.filter((session) => month === 'all' || session.date.slice(5, 7) === month)
  const dates = [...new Set(matchingMonth.map((session) => session.date))].sort().reverse()
  const filtered = matchingMonth
    .filter((session) => date === 'all' || session.date === date)
    .sort((a, b) => `${b.date}${b.startedAt ?? ''}`.localeCompare(`${a.date}${a.startedAt ?? ''}`))
  const byDate = new Map<string, typeof filtered>()
  filtered.forEach((session) => byDate.set(session.date, [...(byDate.get(session.date) ?? []), session]))

  return (
    <Card className="p-4">
      <CardHeader icon="History" title="Workout history" subtitle={`${sessions.length} sessions · actual logged sets and reps`} />
      {sessions.length === 0 ? <p className="mt-3 text-xs text-muted">
        {expectedSessions > 0
          ? `This user has ${expectedSessions} logged workout${expectedSessions === 1 ? '' : 's'}, but detailed history is not available yet. Apply supabase/schema/25_usage_session_history.sql or the updated supabase/all_in_one.sql.`
          : 'No completed workout sessions have been recorded yet.'}
      </p> : <>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Select aria-label="Filter workout history by year" value={year} onChange={(event) => { setYear(event.target.value); setMonth('all'); setDate('all') }}>
            <option value="all">All years</option>{years.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Select aria-label="Filter workout history by month" value={month} onChange={(event) => { setMonth(event.target.value); setDate('all') }}>
            <option value="all">All months</option>{months.map((value) => <option key={value} value={value}>{new Date(`2000-${value}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long' })}</option>)}
          </Select>
          <Select aria-label="Filter workout history by date" value={date} onChange={(event) => setDate(event.target.value)}>
            <option value="all">All dates</option>{dates.map((value) => <option key={value} value={value}>{fmtDate(value)}</option>)}
          </Select>
        </div>
        {filtered.length === 0 ? <p className="mt-3 text-xs text-muted">No workouts match these date filters.</p> : (
          <div className="mt-3 space-y-3">{[...byDate.entries()].map(([day, daySessions]) => <HistoryDateGroup key={day} date={day} sessions={daySessions} />)}</div>
        )}
      </>}
    </Card>
  )
}

function DaysBreakdown({ userId, expectedSessions }: { userId: string; expectedSessions: number }) {
  const [days, setDays] = useState<DayDetail[] | null>(() => cacheGet<DayDetail[]>(`usage-days-${userId}`) ?? null)
  const [loading, setLoading] = useState(!cacheGet(`usage-days-${userId}`))
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api.usageDays(userId)
      .then((res) => { if (alive) { const list = (res.days ?? []) as DayDetail[]; setDays(list); cacheSet(`usage-days-${userId}`, list) } })
      .catch((e) => { if (alive) setErr(e instanceof Error ? e.message : 'Failed to load day detail.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [userId])

  const trainable = (days ?? []).filter((d) => !d.isRest && d.total > 0)
  const complete = trainable.filter((d) => d.doneCount >= d.total).length

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <CardHeader
          icon="ListChecks"
          title="Per-day completion"
          subtitle={days ? `${complete}/${trainable.length} training days complete` : 'Which day is done, and which exercises'}
        />
        <div className="mt-3 space-y-2">
          {loading && !days && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
          {err && <p className="text-xs text-red-300">{err}</p>}
          {days && days.length === 0 && !loading && (
            <p className="text-xs text-muted">No plan days yet — this user hasn&apos;t set up a training plan.</p>
          )}
          {(days ?? []).map((d) => <DayRow key={d.key} d={d} />)}
        </div>
      </Card>
      {days && <WorkoutHistory days={days} expectedSessions={expectedSessions} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Full detail view (rendered as its own page at /usage/[id])
// ---------------------------------------------------------------------------
export function UserDetailView({ u }: { u: UsageUser }) {
  const prEntries = Object.entries(u.prs ?? {}).sort((a, b) => prettyMetric(a[0]).localeCompare(prettyMetric(b[0])))
  const moveMax = Math.max(u.push, u.pull, u.legs, 1)
  const streak = computeStreak(u.trainingDates ?? [])
  return (
      <div className="space-y-5">
        {/* identity */}
        <div className="flex items-center gap-3">
          <Avatar u={u} size={52} />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-white">{u.name}</div>
            <div className="truncate text-xs text-muted">{u.email || '—'}</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Badge tone="lime">Week {u.currentWeek}</Badge>
              <Badge tone={u.onboarded ? 'blue' : 'muted'}>{u.onboarded ? 'Onboarded' : 'Not onboarded'}</Badge>
              <Badge tone="muted"><Icons.Clock size={11} /> {relTime(u.lastActive)}</Badge>
            </div>
          </div>
        </div>

        {/* profile facts */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Mini label="Joined" value={<span className="text-sm">{fmtDate(u.joined)}</span>} />
          <Mini label="Start date" value={<span className="text-sm">{fmtDate(u.startDate)}</span>} />
          <Mini label="Bodyweight" value={u.weightKg ? u.weightKg : '—'} sub={u.weightKg ? 'kg' : undefined} />
          <Mini label="Target / wk" value={u.trainingDaysPerWeek ?? '—'} sub={u.trainingDaysPerWeek ? 'days' : undefined} />
        </div>

        {/* activity */}
        <Card className="p-4">
          <CardHeader icon="Flame" title="Activity" subtitle="Last 28 days" />
          <div className="mt-3"><ActivityStrip dates={u.trainingDates ?? []} /></div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Mini label="Days completed" value={u.trainingDays} />
            <Mini label="Current streak" value={streak} sub={streak === 1 ? 'day' : 'days'} />
            <Mini label="Workouts" value={u.workouts.count} />
            <Mini label="Programme days" value={u.programmeDaysCompleted} />
          </div>
        </Card>

        {/* per-day completion (done vs missed, which exercises) */}
        <DaysBreakdown userId={u.id} expectedSessions={u.workouts.count} />

        {/* training totals */}
        <Card className="p-4">
          <CardHeader icon="Dumbbell" title="Training volume" />
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Mini label="Total sets" value={u.workouts.totalSets.toLocaleString()} />
            <Mini label="Total reps" value={u.workouts.totalReps.toLocaleString()} />
            <Mini label="Volume" value={Math.round(u.workouts.totalVolumeKg).toLocaleString()} sub="kg" />
            <Mini label="Time trained" value={fmtDuration(u.workouts.totalDurationSec)} />
          </div>
          <div className="mt-4 space-y-3">
            <MovementBar label="Push reps" value={u.push} max={moveMax} tone="lime" />
            <MovementBar label="Pull reps" value={u.pull} max={moveMax} tone="blue" />
            <MovementBar label="Legs reps" value={u.legs} max={moveMax} tone="amber" />
          </div>
          <div className="mt-3 text-[11px] text-muted-soft">Static hold time logged: {fmtDuration(u.holdSeconds)}</div>
        </Card>

        {/* cardio */}
        <Card className="p-4">
          <CardHeader icon="Footprints" title="Cardio & endurance" />
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Mini label="Runs" value={u.cardio.runs} />
            <Mini label="Distance" value={Math.round(u.cardio.runKm * 10) / 10} sub="km" />
            <Mini label="Run time" value={Math.round(u.cardio.runMin)} sub="min" />
            <Mini label="Skip sessions" value={u.cardio.skipSessions} />
            <Mini label="Total skips" value={u.cardio.skipCount.toLocaleString()} />
            <Mini label="Skip time" value={Math.round(u.cardio.skipMin)} sub="min" />
          </div>
        </Card>

        {/* skills */}
        <Card className="p-4">
          <CardHeader
            icon="Sparkles"
            title="Skills"
            subtitle={`${u.skills.count} tracked · ${u.skills.mastered} mastered · avg ${u.skills.avgPct}%`}
          />
          <div className="mt-3 space-y-2.5">
            {(u.skills.list ?? []).length === 0 && <p className="text-xs text-muted">No skills tracked yet.</p>}
            {(u.skills.list ?? []).map((s, i) => (
              <div key={s.id ?? s.name ?? i}>
                <div className="mb-1 flex items-baseline justify-between text-xs">
                  <span className="truncate text-white">{s.name}</span>
                  <span className="font-semibold text-lime">{s.pct}%</span>
                </div>
                <ProgressBar value={s.pct} max={100} tone={s.pct >= 90 ? 'lime' : s.pct >= 50 ? 'blue' : 'amber'} />
              </div>
            ))}
          </div>
        </Card>

        {/* PRs */}
        <Card className="p-4">
          <CardHeader icon="Trophy" title="Personal records" subtitle={`${prEntries.length} logged`} />
          {prEntries.length === 0 ? (
            <p className="mt-3 text-xs text-muted">No personal records logged yet.</p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {prEntries.map(([id, val]) => (
                <div key={id} className="rounded-xl border border-line bg-ink-600/40 px-3 py-2.5">
                  <div className="label truncate">{prettyMetric(id)}</div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="stat-value text-lg text-white">{val}</span>
                    {metricUnit(id) && <span className="text-[11px] font-medium text-muted">{metricUnit(id)}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* recovery */}
        <Card className="p-4">
          <CardHeader icon="HeartPulse" title="Recovery" subtitle={`${u.recovery.entries} check-ins`} />
          <div className="mt-3 flex items-center gap-4">
            <RingProgress
              value={u.recovery.latestReadiness}
              max={10}
              size={92}
              stroke={9}
              label={<span className="text-lg">{u.recovery.latestReadiness || '—'}</span>}
              sublabel="readiness"
            />
            <div className="grid flex-1 grid-cols-2 gap-2.5">
              <Mini label="Avg readiness" value={u.recovery.avgReadiness || '—'} sub="/10" />
              <Mini label="Last sleep" value={u.recovery.latestSleepMin ? Math.round(u.recovery.latestSleepMin / 6) / 10 : '—'} sub={u.recovery.latestSleepMin ? 'h' : undefined} />
            </div>
          </div>
        </Card>
      </div>
  )
}

// ---------------------------------------------------------------------------
// User row card
// ---------------------------------------------------------------------------
function UserCard({ u }: { u: UsageUser }) {
  const top = (u.skills.list ?? [])[0]
  return (
    <Card hover className="p-4">
      <div className="flex items-start gap-3">
        <Avatar u={u} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold text-white">{u.name}</span>
            {isActive7d(u.lastActive) && <span className="h-2 w-2 shrink-0 rounded-full bg-lime" title="Active this week" />}
          </div>
          <div className="truncate text-xs text-muted">{u.email || '—'}</div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge tone="lime">Wk {u.currentWeek}</Badge>
          <span className="text-[11px] text-muted-soft">{relTime(u.lastActive)}</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 min-[420px]:grid-cols-4">
        <Mini label="Days" value={u.trainingDays} />
        <Mini label="Workouts" value={u.workouts.count} />
        <Mini label="Push" value={compact(u.push)} />
        <Mini label="Pull" value={compact(u.pull)} />
        <Mini label="Legs" value={compact(u.legs)} />
        <Mini label="Runs" value={u.cardio.runs} />
        <Mini label="Skips" value={compact(u.cardio.skipCount)} />
        <Mini label="Skill avg" value={`${u.skills.avgPct}%`} />
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="label mb-1.5">Last 28 days</div>
          <ActivityStrip dates={u.trainingDates ?? []} days={28} />
        </div>
        {top && (
          <div className="min-w-0 sm:w-44">
            <div className="mb-1 flex items-baseline justify-between text-xs">
              <span className="truncate text-muted">Top: {top.name}</span>
              <span className="font-semibold text-lime">{top.pct}%</span>
            </div>
            <ProgressBar value={top.pct} max={100} tone="lime" />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
        <span className="min-w-0 truncate text-[11px] text-muted-soft">
          {u.skills.count} skills · {Object.keys(u.prs ?? {}).length} PRs · {u.recovery.entries} recovery logs
        </span>
        <Link
          to={`/usage/${u.id}`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line-strong bg-transparent px-3 py-1.5 text-xs font-medium text-white transition-all hover:bg-ink-600 focus-ring"
        >
          <Icons.Eye size={14} /> View all
        </Link>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Main screen
// ---------------------------------------------------------------------------
type SortKey = 'lastActive' | 'workouts' | 'trainingDays' | 'skillAvg' | 'volume' | 'name'
const SORTS: { value: SortKey; label: string }[] = [
  { value: 'lastActive', label: 'Last active' },
  { value: 'workouts', label: 'Most workouts' },
  { value: 'trainingDays', label: 'Days completed' },
  { value: 'skillAvg', label: 'Skill progression' },
  { value: 'volume', label: 'Total volume' },
  { value: 'name', label: 'Name' },
]

export default function UsageDashboard() {
  const [users, setUsers] = useState<UsageUser[] | null>(() => cacheGet<UsageUser[]>('usage') ?? null)
  const [loading, setLoading] = useState(!cacheGet('usage'))
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortKey>('lastActive')

  const load = async () => {
    setError(null)
    try {
      const res = await api.usage()
      const list = (res.users ?? []) as UsageUser[]
      setUsers(list)
      cacheSet('usage', list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load usage data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => {
    if (!users) return []
    const needle = q.trim().toLowerCase()
    let list = needle
      ? users.filter((u) => (u.name ?? '').toLowerCase().includes(needle) || (u.email ?? '').toLowerCase().includes(needle))
      : [...users]
    list.sort((a, b) => {
      switch (sort) {
        case 'workouts': return b.workouts.count - a.workouts.count
        case 'trainingDays': return b.trainingDays - a.trainingDays
        case 'skillAvg': return b.skills.avgPct - a.skills.avgPct
        case 'volume': return b.workouts.totalVolumeKg - a.workouts.totalVolumeKg
        case 'name': return (a.name ?? '').localeCompare(b.name ?? '')
        case 'lastActive':
        default: return new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime()
      }
    })
    return list
  }, [users, q, sort])

  const totals = useMemo(() => {
    const list = users ?? []
    return {
      users: list.length,
      onboarded: list.filter((u) => u.onboarded).length,
      active: list.filter((u) => isActive7d(u.lastActive)).length,
      workouts: list.reduce((s, u) => s + u.workouts.count, 0),
      days: list.reduce((s, u) => s + u.trainingDays, 0),
      reps: list.reduce((s, u) => s + u.workouts.totalReps, 0),
    }
  }, [users])

  if (loading && !users) return <PageSkeleton chips={6} cards={4} columns={2} />

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="User Usage"
        subtitle="Every athlete who has logged in — training, progression and completion across the whole app."
        action={<Button variant="secondary" icon="RotateCcw" onClick={() => { setLoading(true); load() }}>Refresh</Button>}
      />

      {error && (
        <Card className="mb-5 border-red-500/30 bg-red-500/5 p-4">
          <div className="flex items-center gap-2 text-sm text-red-300">
            <Icons.AlertTriangle size={16} /> {error}
          </div>
          <p className="mt-2 text-xs text-muted">
            If this says the function is missing, apply <code className="text-lime">supabase/all_in_one.sql</code> (it now
            includes <code className="text-lime">admin_user_usage()</code>) in the Supabase SQL editor.
          </p>
        </Card>
      )}

      {/* summary tiles */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="Users" value={totals.users} icon="Users" />
        <StatCard label="Onboarded" value={totals.onboarded} icon="CheckCircle2" />
        <StatCard label="Active (7d)" value={totals.active} icon="Flame" />
        <StatCard label="Workouts" value={compact(totals.workouts)} icon="Dumbbell" />
        <StatCard label="Days done" value={compact(totals.days)} icon="CalendarDays" />
        <StatCard label="Total reps" value={compact(totals.reps)} icon="Repeat" />
      </div>

      {/* controls */}
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Icons.Eye size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-soft" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or email…"
            className="pl-9"
          />
        </div>
        <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="sm:w-56">
          {SORTS.map((s) => <option key={s.value} value={s.value}>Sort: {s.label}</option>)}
        </Select>
      </div>

      {/* list */}
      {filtered.length === 0 ? (
        <EmptyState
          icon="Users"
          title={q ? 'No matching users' : 'No users yet'}
          description={q ? 'Try a different search.' : 'Users appear here once they sign in and start training.'}
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {filtered.map((u) => (
            <UserCard key={u.id} u={u} />
          ))}
        </div>
      )}
    </div>
  )
}
