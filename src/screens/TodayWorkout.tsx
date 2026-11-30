'use client'

// ============================================================================
// Today's Workout — backend-driven. Reads the user's edited plan (day →
// sections → exercises, with images) and launches the trainer with the SAME
// exercises. Completion ticks persist to /api/day-completions.
// ============================================================================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useSearchParams } from 'next/navigation'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { Card, EmptyState, RingProgress, Badge } from '@/components/ui'
import { TodaySkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import WorkoutMode from '@/components/WorkoutMode'
import { DAY_ORDER, dayCount, flattenExercises, targetLabel, type PlanDay } from '@/lib/plan'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SHORT: Record<string, string> = { monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun' }

function weekDates() {
  const now = new Date(), dow = (now.getDay() + 6) % 7
  const monday = new Date(now); monday.setDate(now.getDate() - dow); monday.setHours(0, 0, 0, 0)
  const map: Record<string, { iso: string; dnum: number; dateStr: string }> = {}
  DAY_ORDER.forEach((k, i) => {
    const d = new Date(monday); d.setDate(monday.getDate() + i)
    map[k] = { iso: d.toISOString().slice(0, 10), dnum: d.getDate(), dateStr: `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` }
  })
  return map
}
const todayKey = () => DAY_ORDER[(new Date().getDay() + 6) % 7]
const phaseName = (w: number) => (w <= 4 ? 'Foundation' : w <= 8 ? 'Strength & Skill' : 'Consolidation')

export default function TodayWorkout() {
  const params = useSearchParams()
  const WD = useMemo(weekDates, [])
  const tKey = todayKey()

  type TodayCache = { plan: PlanDay[]; dayDone: Record<string, string[]>; currentWeek: number }
  const [plan, setPlan] = useState<PlanDay[]>(() => cacheGet<TodayCache>('today')?.plan ?? [])
  const [dayDone, setDayDone] = useState<Record<string, string[]>>(() => cacheGet<TodayCache>('today')?.dayDone ?? {})
  const [currentWeek, setCurrentWeek] = useState(() => cacheGet<TodayCache>('today')?.currentWeek ?? 1)
  const [loading, setLoading] = useState(() => !cacheHas('today'))
  const [error, setError] = useState<string | null>(null)
  const [sel, setSel] = useState<string>(tKey)
  const [wm, setWm] = useState<{ open: boolean; startId?: string }>({ open: false })

  const load = useCallback(async () => {
    setError(null)
    try {
      let planRes = await api.getPlan()
      if (!planRes.plan || planRes.plan.length === 0) { await api.provision(); planRes = await api.getPlan() }
      const [dc, prog] = await Promise.all([api.getDayCompletions(), api.getProgramme().catch(() => ({ currentWeek: 1 }))])
      const bundle: TodayCache = { plan: planRes.plan as PlanDay[], dayDone: dc.dayDone ?? {}, currentWeek: prog.currentWeek ?? 1 }
      setPlan(bundle.plan); setDayDone(bundle.dayDone); setCurrentWeek(bundle.currentWeek)
      cacheSet('today', bundle)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workout.')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const qp = params.get('day')
    if (qp && DAY_ORDER.includes(qp)) setSel(qp)
  }, [params])

  if (loading) return <TodaySkeleton />
  if (error) {
    return <div className="animate-fade-in"><div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div></div>
  }

  const dd = plan.find((d) => d.key === sel) ?? plan.find((d) => d.key === tKey) ?? plan[0]
  if (!dd) return <div className="animate-fade-in"><Card className="p-10"><EmptyState icon="ClipboardCheck" title="No plan yet" description="Build your week in the Plan Builder." /></Card></div>

  const selIso = WD[sel].iso
  const exIds = flattenExercises(dd).map((e) => e.id)
  const doneIds = (dayDone[selIso] ?? []).filter((id) => exIds.includes(id))
  const pct = exIds.length ? Math.round((doneIds.length / exIds.length) * 100) : 0
  const isToday = sel === tKey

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
    <Stagger className="pb-20">
      {/* header */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[28px]">{isToday ? "Today's Workout" : `${dd.label}'s Workout`}</h1>
          <p className="mt-1 text-sm text-muted">{WD[sel].dateStr} · Week {currentWeek} of 12 · {phaseName(currentWeek)}</p>
        </div>
        {dayCount(dd) > 0 && (
          <button onClick={() => setWm({ open: true })} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 px-6 text-sm font-bold text-ink-900 shadow-go transition hover:-translate-y-px hover:brightness-105">
            Start Workout <Icons.Play size={15} fill="currentColor" />
          </button>
        )}
      </div>

      {/* day strip */}
      <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
        {[...plan].sort((a, b) => DAY_ORDER.indexOf(a.key) - DAY_ORDER.indexOf(b.key)).map((d) => {
          const on = d.key === sel
          const isTod = d.key === tKey
          return (
            <motion.button key={d.key} onClick={() => setSel(d.key)} whileTap={{ scale: 0.94 }}
              className={`flex shrink-0 flex-col items-center rounded-xl px-3.5 py-2 transition ${
                on ? 'border border-lime/40 bg-lime/15 text-lime' : isTod ? 'glass-chip border-lime/25 text-white' : 'glass-chip text-muted hover:text-white'}`}>
              <b className="text-base font-bold leading-none">{WD[d.key].dnum}</b>
              <span className="mt-1 text-[11px]">{SHORT[d.key]}</span>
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

      {/* sections */}
      {dd.sections.length === 0 ? (
        <Card className="p-8"><EmptyState icon="Layers" title={dd.isRest ? 'Rest day' : 'No exercises yet'} description={dd.isRest ? 'Prioritise sleep, mobility and nutrition.' : 'Add exercises to this day in the Plan Builder.'} /></Card>
      ) : (
        <Stagger className="grid gap-3.5 lg:grid-cols-2">
          {dd.sections.map((s) => (
            <Card key={s.id} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                <Icons.Layers size={15} className="text-lime" />
                <h3 className="text-sm font-semibold text-white">{s.name}</h3>
                <span className="ml-auto text-[11px] text-muted-soft">{s.exercises.length} {s.exercises.length === 1 ? 'exercise' : 'exercises'}</span>
              </div>
              <ul className="divide-y divide-line">
                {s.exercises.map((e) => {
                  const done = (dayDone[selIso] ?? []).includes(e.id)
                  return (
                    <li key={e.id} className={`flex items-center gap-3 px-4 py-2.5 ${done ? 'opacity-60' : ''}`}>
                      <button onClick={() => setWm({ open: true, startId: e.id })} className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-line bg-ink-600" aria-label={`Start ${e.name}`}>
                        {e.imageUrl
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={e.imageUrl} alt="" className="h-full w-full object-cover" />
                          : <span className="flex h-full w-full items-center justify-center text-muted-soft"><Icons.Dumbbell size={16} /></span>}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className={`truncate text-sm font-medium text-white ${done ? 'line-through' : ''}`}>{e.name}</div>
                        <div className="mt-0.5 text-[11px] text-muted">{e.sets} × {targetLabel(e)}{e.restSeconds ? ` · rest ${e.restSeconds}s` : ''}</div>
                      </div>
                      {e.skillTag && <Badge tone="lime">{e.skillTag}</Badge>}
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
          day={dd}
          startId={wm.startId}
          initialDone={dayDone[selIso] ?? []}
          currentWeek={currentWeek}
          onPersistDone={persistDone}
          onClose={() => setWm({ open: false })}
        />
      )}
    </Stagger>
  )
}
