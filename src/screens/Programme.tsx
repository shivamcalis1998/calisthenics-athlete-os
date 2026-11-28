'use client'

import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, CardHeader, Button, Badge, Textarea, PageHeader, ProgressBar, RingProgress } from '@/components/ui'
import { toast } from '@/components/Toast'
import { WEEKDAY_ORDER } from '@/data/programme'
import type { WeekdayKey } from '@/store/types'

const PHASES = [
  { phase: 1, name: 'Foundation', weeks: '1–4', color: 'sky' },
  { phase: 2, name: 'Strength & Skill', weeks: '5–8', color: 'lime' },
  { phase: 3, name: 'Consolidation & Testing', weeks: '9–12', color: 'amber' },
]

export default function Programme() {
  const state = useStore()
  const { setCurrentWeek, toggleProgrammeDay, setProgrammeNotes } = useStore()
  const plan = state.plan
  const week = state.programme.find((w) => w.week === state.currentWeek)!

  const trainingDays = plan.filter((d) => !d.isRest)
  const completedThis = WEEKDAY_ORDER.filter((k) => week.completedDays[k]).length
  const pct = trainingDays.length ? Math.round((completedThis / trainingDays.length) * 100) : 0

  const overallCompleted = state.programme.reduce(
    (acc, w) => acc + WEEKDAY_ORDER.filter((k) => w.completedDays[k]).length, 0,
  )
  const overallTotal = 12 * trainingDays.length
  const overallPct = overallTotal ? Math.round((overallCompleted / overallTotal) * 100) : 0

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="12-Week Programme" subtitle="Progress through three phases. Advance manually only after reviewing performance and recovery." />

      {/* Phase overview */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {PHASES.map((p) => {
          const active = week.phase === p.phase
          return (
            <Card key={p.phase} className={`p-4 ${active ? 'border-lime/40 bg-lime/5' : ''}`}>
              <div className="flex items-center justify-between">
                <Badge tone={active ? 'lime' : 'muted'}>Phase {p.phase}</Badge>
                <span className="text-[11px] text-muted">Weeks {p.weeks}</span>
              </div>
              <div className="mt-2 text-sm font-semibold text-white">{p.name}</div>
            </Card>
          )
        })}
      </div>

      {/* Week grid */}
      <Card>
        <CardHeader title="Programme calendar" icon="CalendarRange" subtitle="Tap a week to view & edit it" />
        <div className="grid grid-cols-4 gap-2 px-5 pb-5 pt-4 sm:grid-cols-6 lg:grid-cols-12">
          {state.programme.map((w) => {
            const done = WEEKDAY_ORDER.filter((k) => w.completedDays[k]).length
            const wpct = trainingDays.length ? done / trainingDays.length : 0
            const active = w.week === state.currentWeek
            return (
              <button
                key={w.week}
                onClick={() => setCurrentWeek(w.week)}
                className={`relative flex flex-col items-center gap-1 rounded-xl border p-2 transition focus-ring ${active ? 'border-lime bg-lime/10' : 'border-line bg-ink-800/40 hover:bg-ink-600'}`}
              >
                <span className={`text-[10px] font-semibold uppercase ${active ? 'text-lime' : 'text-muted'}`}>W{w.week}</span>
                <RingProgress value={wpct * 100} max={100} size={34} stroke={4} color={w.isDeload ? '#f0a84b' : w.isEvaluation ? '#3B8CF5' : '#80F02A'} />
                {w.isDeload && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500/90 text-[8px] font-bold text-ink-900" title="Deload">D</span>}
                {w.isEvaluation && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-sky-400 text-[8px] font-bold text-ink-900" title="Evaluation">E</span>}
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-4 border-t border-line px-5 py-3 text-[11px] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-lime" /> Training</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Deload (W4, W8)</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Evaluation (W12)</span>
          <span className="ml-auto">Overall completion: <span className="font-semibold text-white">{overallPct}%</span></span>
        </div>
      </Card>

      {/* Current week detail */}
      <Card>
        <CardHeader
          title={`Week ${week.week} — ${week.phaseName}`}
          icon="ClipboardCheck"
          subtitle={week.isDeload ? 'Deload week — reduce volume, keep technique sharp' : week.isEvaluation ? 'Evaluation week — test your key numbers' : 'Mark each session as completed or missed'}
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="outline" icon="ChevronLeft" disabled={week.week === 1} onClick={() => setCurrentWeek(week.week - 1)}>Prev</Button>
              <Button size="sm" variant="primary" icon="ChevronRight" disabled={week.week === 12} onClick={() => { setCurrentWeek(week.week + 1); toast.success(`Moved to week ${week.week + 1}`) }}>Next week</Button>
            </div>
          }
        />
        <div className="px-5 pb-5 pt-4">
          <div className="mb-4 flex items-center gap-3">
            <ProgressBar value={completedThis} max={trainingDays.length} className="flex-1" tone={week.isDeload ? 'amber' : 'lime'} />
            <span className="text-sm font-semibold text-white">{pct}%</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {plan.map((day) => {
              if (day.isRest) {
                return (
                  <div key={day.key} className="flex items-center gap-3 rounded-xl border border-line bg-ink-800/30 px-3.5 py-3 opacity-70">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-500 text-muted"><Icons.Moon size={15} /></span>
                    <div className="flex-1"><div className="text-sm text-white">{day.label}</div><div className="text-[11px] text-muted">Rest</div></div>
                  </div>
                )
              }
              const completed = week.completedDays[day.key as WeekdayKey]
              const missed = week.missedDays[day.key as WeekdayKey]
              return (
                <div key={day.key} className={`rounded-xl border px-3.5 py-3 ${completed ? 'border-lime/30 bg-lime/5' : missed ? 'border-red-500/25 bg-red-500/5' : 'border-line bg-ink-800/40'}`}>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-white">{day.label}</div>
                      <div className="truncate text-[11px] text-muted">{day.title}</div>
                    </div>
                    <button onClick={() => toggleProgrammeDay(week.week, day.key as WeekdayKey, 'completed')} className={`rounded-lg p-1.5 transition focus-ring ${completed ? 'bg-lime text-ink-900' : 'bg-ink-500 text-muted hover:text-white'}`} title="Completed"><Icons.Check size={15} /></button>
                    <button onClick={() => toggleProgrammeDay(week.week, day.key as WeekdayKey, 'missed')} className={`rounded-lg p-1.5 transition focus-ring ${missed ? 'bg-red-500 text-white' : 'bg-ink-500 text-muted hover:text-white'}`} title="Missed"><Icons.X size={15} /></button>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-4">
            <label className="label mb-1.5 block">Week notes</label>
            <Textarea value={week.notes} onChange={(e) => setProgrammeNotes(week.week, e.target.value)} placeholder="How did the week go? Adjustments for next week…" />
          </div>

          {week.isEvaluation && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-xs text-sky-200/90">
              <Icons.Target size={15} className="mt-0.5 shrink-0 text-sky-300" />
              Evaluation week: re-test max pull-ups, dips, push-ups, L-sit and key skill holds in the Progress Tracker, then compare against week 1.
            </div>
          )}
        </div>
      </Card>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-ink-800/40 p-3 text-[11px] text-muted-soft">
        <Icons.Info size={14} className="mt-0.5 shrink-0" />
        Progression should depend on performance, technique and recovery — not simply the passage of time. Only advance difficulty when the current week felt controlled.
      </div>
    </div>
  )
}