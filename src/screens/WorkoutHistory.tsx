'use client'

import { formLabel } from '@/lib/formHistory'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@/components/router'
import { Icons } from '@/components/icons'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Card, Button, Badge, PageHeader, EmptyState, Modal } from '@/components/ui'
import { HistorySkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'
import { formatDate, formatDuration } from '@/lib/utils'
import { flattenExercises, type PlanDay } from '@/lib/plan'
import type { ExerciseLibraryItem } from '@/lib/exerciseCatalog'
import type { WorkoutLog } from '@/store/types'

const localDateISO = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const sessionDate = (log: WorkoutLog) => {
  if (!log.startedAt) return log.date
  const date = new Date(log.startedAt)
  if (Number.isNaN(date.getTime())) return log.date
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const exerciseKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '')
const firstTargetNumber = (value?: string | number | null) => Number(String(value ?? '').match(/[0-9]+/)?.[0] ?? 0)

export default function WorkoutHistory() {
  const [logs, setLogs] = useState<WorkoutLog[]>(() => cacheGet<WorkoutLog[]>('sessions') ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('sessions'))
  const [planDays, setPlanDays] = useState<PlanDay[]>(() => cacheGet<PlanDay[]>('plan-days') ?? [])
  const [catalogExercises, setCatalogExercises] = useState<ExerciseLibraryItem[]>([])
  const navigate = useNavigate()
  const [detail, setDetail] = useState<WorkoutLog | null>(null)
  const [dateFilter, setDateFilter] = useState<'all' | 'year' | 'month' | 'day'>('all')
  const [filterYear, setFilterYear] = useState(String(new Date().getFullYear()))
  const [filterMonth, setFilterMonth] = useState(() => localDateISO().slice(0, 7))
  const [filterDay, setFilterDay] = useState(localDateISO)

  const load = useCallback(async () => {
    try { const r = await api.getSessions(); const l = (r.logs ?? []) as WorkoutLog[]; setLogs(l); cacheSet('sessions', l) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    Promise.all([api.getPlan(), api.catalog()]).then(([plan, catalog]) => {
      const days = (plan.plan ?? []) as PlanDay[]
      setPlanDays(days); cacheSet('plan-days', days)
      setCatalogExercises((catalog.exercises ?? []) as ExerciseLibraryItem[])
    }).catch(() => { /* saved session results remain available */ })
  }, [])
  useEffect(() => {
    const sessionId = new URLSearchParams(window.location.search).get('session')
    if (!sessionId) return
    const matchingSession = logs.find((log) => log.id === sessionId)
    if (matchingSession) setDetail(matchingSession)
  }, [logs])

  const yearOptions = useMemo(() => [...new Set(logs.map((log) => sessionDate(log).slice(0, 4)))].sort((a, b) => b.localeCompare(a)), [logs])
  useEffect(() => {
    if (yearOptions.length && !yearOptions.includes(filterYear)) setFilterYear(yearOptions[0])
  }, [filterYear, yearOptions])
  const oldestDate = useMemo(() => logs.reduce((oldest, log) => { const date = sessionDate(log); return !oldest || date < oldest ? date : oldest }, ''), [logs])
  const filteredLogs = useMemo(() => logs.filter((log) => {
    const date = sessionDate(log)
    if (dateFilter === 'year') return date.startsWith(filterYear)
    if (dateFilter === 'month') return date.startsWith(filterMonth)
    if (dateFilter === 'day') return date === filterDay
    return true
  }), [logs, dateFilter, filterYear, filterMonth, filterDay])
  const workoutTarget = (exercise: WorkoutLog['exercises'][number]) => {
    const planned = planDays.flatMap(flattenExercises).find((item) => item.id === exercise.exerciseId || exerciseKey(item.name) === exerciseKey(exercise.name))
    const catalog = catalogExercises.find((item) => item.id === exercise.exerciseId || exerciseKey(item.name) === exerciseKey(exercise.name))
    const isHold = exercise.metric === 'hold' || exercise.metric === 'duration'
    const targetDose = isHold
      ? exercise.targetHold ?? planned?.holdSeconds ?? catalog?.default_hold
      : exercise.targetReps ?? planned?.reps ?? catalog?.default_reps
    const targetSets = exercise.targetSets ?? planned?.sets ?? catalog?.default_sets ?? 1
    const minimum = firstTargetNumber(targetDose)
    const qualifyingSets = exercise.sets.filter((set) => set.done && minimum > 0
      && (isHold ? set.holdSeconds ?? 0 : set.reps ?? 0) >= minimum).length
    return { targetSets, targetDose, qualifyingSets, minimum }
  }

  const deleteLog = (id: string) => {
    const prev = logs
    setLogs((l) => { const next = l.filter((x) => x.id !== id); cacheSet('sessions', next); return next })
    api.deleteSession(id).catch(() => { setLogs(prev); toast.error('Delete failed') })
  }

  if (loading && logs.length === 0) return <HistorySkeleton />

  return (
    <Stagger>
      <PageHeader
        title="Workout History"
        subtitle={`${logs.length} session${logs.length === 1 ? '' : 's'} logged`}
        action={<Button variant="primary" icon="Play" onClick={() => navigate('/today')}>New workout</Button>}
      />

      {logs.length === 0 ? (
        <Card className="py-6">
          <EmptyState
            icon="History"
            title="No workouts logged yet"
            description="Finish your first session in the trainer and it will appear here automatically."
            action={<Button variant="primary" icon="Play" onClick={() => navigate('/today')}>Start a workout</Button>}
          />
        </Card>
      ) : (
        <>
          <Card className="mb-4 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <label className="flex flex-col gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                Browse by
                <select value={dateFilter} onChange={(event) => setDateFilter(event.target.value as typeof dateFilter)} className="h-10 min-w-40 rounded-lg border border-line-strong bg-ink-800 px-3 text-sm font-medium normal-case tracking-normal text-white outline-none focus:border-lime/50">
                  <option value="all">All recorded sessions</option>
                  <option value="year">Year</option>
                  <option value="month">Month</option>
                  <option value="day">Day</option>
                </select>
              </label>
              {dateFilter === 'year' && <label className="flex flex-col gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">Year
                <select value={filterYear} onChange={(event) => setFilterYear(event.target.value)} className="h-10 min-w-32 rounded-lg border border-line-strong bg-ink-800 px-3 text-sm font-medium normal-case tracking-normal text-white outline-none focus:border-lime/50">
                  {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>}
              {dateFilter === 'month' && <label className="flex flex-col gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">Month
                <input type="month" value={filterMonth} min={oldestDate.slice(0, 7)} max={localDateISO().slice(0, 7)} onChange={(event) => setFilterMonth(event.target.value)} className="h-10 rounded-lg border border-line-strong bg-ink-800 px-3 text-sm font-medium normal-case tracking-normal text-white outline-none focus:border-lime/50" />
              </label>}
              {dateFilter === 'day' && <label className="flex flex-col gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">Day
                <input type="date" value={filterDay} min={oldestDate} max={localDateISO()} onChange={(event) => setFilterDay(event.target.value)} className="h-10 rounded-lg border border-line-strong bg-ink-800 px-3 text-sm font-medium normal-case tracking-normal text-white outline-none focus:border-lime/50" />
              </label>}
              <div className="text-xs text-muted sm:ml-auto sm:text-right">
                <p><b className="text-white">{filteredLogs.length}</b> of {logs.length} sessions</p>
                <p className="mt-1 text-[10px] text-muted-soft">History begins {oldestDate}</p>
              </div>
            </div>
          </Card>

          {filteredLogs.length === 0 ? (
            <Card className="py-6"><EmptyState icon="CalendarDays" title="No sessions in this period" description="Choose another year, month, or day to see your recorded workouts." /></Card>
          ) : <div className="space-y-2">
          {filteredLogs.map((log) => (
            <Card key={log.id} hover className="flex items-center gap-4 p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime/12 text-lime">
                <Icons.Dumbbell size={18} />
              </span>
              <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setDetail(log)}>
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-white">{log.title}</span>
                  {log.prs.length > 0 && <Badge tone="lime"><Icons.Medal size={10} /> {log.prs.length} PR</Badge>}
                </div>
                <div className="flex flex-wrap gap-x-3 text-[11px] text-muted">
                  <span>{formatDate(sessionDate(log))}</span>
                  <span>{formatDuration(log.durationSeconds)}</span>
                  <span>{log.totalSets} sets</span>
                  <span>{log.totalReps} reps</span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" icon="Eye" onClick={() => setDetail(log)}>View</Button>
                <button onClick={() => { deleteLog(log.id); toast.info('Workout deleted') }} className="rounded-lg p-2 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring">
                  <Icons.Trash2 size={15} />
                </button>
              </div>
            </Card>
          ))}
          </div>}
        </>
      )}

      {detail && (
        <Modal open onClose={() => setDetail(null)} title={detail.title} size="lg">
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Mini label="Date" value={formatDate(sessionDate(detail), { day: 'numeric', month: 'short' })} />
            <Mini label="Duration" value={formatDuration(detail.durationSeconds)} />
            <Mini label="Sets" value={`${detail.totalSets}`} />
            <Mini label="Reps" value={`${detail.totalReps}`} />
          </div>
          {detail.prs.length > 0 && (
            <div className="mb-4 rounded-xl border border-lime/25 bg-lime/5 p-3 text-xs text-white">
              <div className="mb-1 font-semibold text-lime">Personal records</div>
              {detail.prs.map((p, i) => <div key={i}>• {p}</div>)}
            </div>
          )}
          <div className="space-y-2">
            {detail.exercises.map((ex, i) => (
              <div key={i} className="rounded-xl border border-line bg-ink-800/40 p-3">
                {(() => {
                  const target = workoutTarget(ex)
                  return (
                    <>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-medium text-white">{ex.name}</span>
                  <span className="text-[11px] text-muted">{ex.sets.filter((s) => s.done).length}/{target.targetSets} sets done</span>
                </div>
                <p className="mb-2 text-[11px] text-muted">
                  Plan target: {target.targetSets} × {target.targetDose ?? '—'}{ex.metric === 'hold' || ex.metric === 'duration' ? ' sec' : ' reps'}
                  {target.minimum > 0 && <span className="ml-1 text-muted-soft">· {target.qualifyingSets}/{target.targetSets} sets met the per-set minimum for skill progression</span>}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ex.sets.map((s, j) => (
                    <span key={j} className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${s.done ? 'bg-lime/12 text-lime' : 'bg-ink-500 text-muted-soft line-through'}`}>
                      {ex.metric === 'hold' || ex.metric === 'duration' ? `${s.holdSeconds ?? 0}s` : `${s.reps ?? 0}`}
                      {s.weightKg ? ` +${s.weightKg}kg` : ''}
                      {s.rpe ? ` @${s.rpe}` : ''}
                    </span>
                  ))}
                </div>
                {ex.skipped && <p className="mt-2 text-[11px] font-medium text-amber-300">Not completed</p>}
                {ex.form && <p className="text-xs text-lime">{formLabel(ex.form)}</p>}
                {ex.notes && <p className="mt-1.5 text-[11px] italic text-muted">{ex.notes}</p>}
                    </>
                  )
                })()}
              </div>
            ))}
          </div>
          {detail.notes && <p className="mt-4 rounded-xl bg-ink-800/60 p-3 text-xs italic text-muted">“{detail.notes}”</p>}
        </Modal>
      )}
    </Stagger>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-ink-800/60 py-2 text-center">
      <div className="stat-value text-sm text-white">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
    </div>
  )
}
