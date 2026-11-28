'use client'

import { useMemo, useState } from 'react'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, CardHeader, Button, Badge, Input, Field, PageHeader, Segmented, EmptyState, StatCard } from '@/components/ui'
import { AreaTrend, BarSeries } from '@/components/charts'
import { toast } from '@/components/Toast'
import { formatDate, formatShortDate, pace, todayISO } from '@/lib/utils'

export default function Cardio() {
  const [tab, setTab] = useState<'running' | 'skipping'>('running')
  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Cardio & Endurance"
        subtitle="Track running and skipping. Baseline: 10 km in ~50–60 min. No GPS — distance and time are entered manually."
        action={<Segmented options={[{ value: 'running', label: 'Running' }, { value: 'skipping', label: 'Skipping' }]} value={tab} onChange={setTab} />}
      />
      {tab === 'running' ? <Running /> : <Skipping />}
    </div>
  )
}

function Running() {
  const runs = useStore((s) => s.runs)
  const { addRun, deleteRun } = useStore()
  const [distanceKm, setDistanceKm] = useState('')
  const [durationMin, setDurationMin] = useState('')
  const [rpe, setRpe] = useState('')
  const [date, setDate] = useState(todayISO())
  const [routeNotes, setRouteNotes] = useState('')

  const sorted = [...runs].sort((a, b) => b.date.localeCompare(a.date))

  const stats = useMemo(() => {
    const monday = startOfWeek()
    const weekRuns = runs.filter((r) => r.date >= monday)
    const best5 = runs.filter((r) => r.distanceKm >= 4.8 && r.distanceKm <= 5.5)
    const best10 = runs.filter((r) => r.distanceKm >= 9.5 && r.distanceKm <= 10.5)
    const bestOf = (arr: typeof runs) => (arr.length ? Math.min(...arr.map((r) => r.durationMin)) : null)
    const allPace = runs.length ? runs.reduce((a, r) => a + r.durationMin, 0) / runs.reduce((a, r) => a + r.distanceKm, 0) : 0
    return {
      weekKm: weekRuns.reduce((a, r) => a + r.distanceKm, 0),
      weekMin: weekRuns.reduce((a, r) => a + r.durationMin, 0),
      best5: bestOf(best5),
      best10: bestOf(best10),
      avgPace: allPace,
    }
  }, [runs])

  const chartData = [...runs].sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ label: formatShortDate(r.date), value: Number((r.durationMin / r.distanceKm).toFixed(2)) }))

  const submit = () => {
    const d = Number(distanceKm), t = Number(durationMin)
    if (!d || d <= 0 || !t || t <= 0) return toast.error('Enter distance and time')
    addRun({ date, distanceKm: d, durationMin: t, rpe: rpe ? Number(rpe) : undefined, routeNotes: routeNotes.trim() || undefined })
    setDistanceKm(''); setDurationMin(''); setRpe(''); setRouteNotes('')
    toast.success('Run logged')
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="This week" value={stats.weekKm.toFixed(1)} unit="km" icon="Footprints" />
        <StatCard label="Weekly minutes" value={Math.round(stats.weekMin)} unit="min" icon="Clock" />
        <StatCard label="Best 5K" value={stats.best5 != null ? stats.best5.toFixed(0) : '—'} unit="min" icon="Timer" />
        <StatCard label="Best 10K" value={stats.best10 != null ? stats.best10.toFixed(0) : '—'} unit="min" icon="Timer" />
        <StatCard label="Avg pace" value={stats.avgPace ? pace(1, stats.avgPace).replace(' /km', '') : '—'} unit="/km" icon="Gauge" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Card>
          <CardHeader title="Log a run" icon="PlusCircle" />
          <div className="grid grid-cols-2 gap-3 px-5 pb-5 pt-4">
            <Field label="Distance (km)"><Input type="number" step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} placeholder="10" /></Field>
            <Field label="Time (min)"><Input type="number" step="0.1" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} placeholder="55" /></Field>
            <Field label="Date"><Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Effort (RPE 1-10)"><Input type="number" min={1} max={10} value={rpe} onChange={(e) => setRpe(e.target.value)} placeholder="6" /></Field>
            <Field label="Route notes" className="col-span-2"><Input value={routeNotes} onChange={(e) => setRouteNotes(e.target.value)} placeholder="Park loop, hilly…" /></Field>
            <Button variant="primary" icon="Plus" className="col-span-2" onClick={submit}>Log run</Button>
          </div>
        </Card>

        <Card>
          <CardHeader title="Pace trend" icon="TrendingDown" subtitle="min / km — lower is faster" />
          <div className="px-3 pb-4 pt-2"><AreaTrend data={chartData} unit="min/km" color="#3B8CF5" /></div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Run log" icon="List" />
        <div className="px-5 pb-5 pt-4">
          {sorted.length === 0 ? (
            <EmptyState icon="Footprints" title="No runs logged yet" description="Add your first run above. Your baseline is 10 km in 50–60 min." />
          ) : (
            <div className="space-y-2">
              {sorted.map((r) => (
                <div key={r.id} className="flex items-center gap-3 rounded-xl border border-line bg-ink-800/40 px-3.5 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-300"><Icons.Footprints size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      {r.distanceKm} km <span className="text-muted font-normal">in {r.durationMin} min</span>
                      <Badge tone="blue">{pace(r.distanceKm, r.durationMin)}</Badge>
                    </div>
                    <div className="text-[11px] text-muted">{formatDate(r.date)}{r.rpe ? ` · RPE ${r.rpe}` : ''}{r.routeNotes ? ` · ${r.routeNotes}` : ''}</div>
                  </div>
                  <button onClick={() => { deleteRun(r.id); toast.info('Run deleted') }} className="rounded-md p-1.5 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring"><Icons.Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </>
  )
}

function Skipping() {
  const skips = useStore((s) => s.skips)
  const { addSkip, deleteSkip } = useStore()
  const [count, setCount] = useState('')
  const [duration, setDuration] = useState('')
  const [rounds, setRounds] = useState('1')
  const [rest, setRest] = useState('30')
  const [date, setDate] = useState(todayISO())

  const sorted = [...skips].sort((a, b) => b.date.localeCompare(a.date))
  const chartData = [...skips].sort((a, b) => a.date.localeCompare(b.date)).map((s) => ({ label: formatShortDate(s.date), value: s.skips }))
  const best = skips.length ? Math.max(...skips.map((s) => s.skips)) : null
  const totalWeek = skips.filter((s) => s.date >= startOfWeek()).reduce((a, s) => a + s.skips, 0)

  const submit = () => {
    const c = Number(count)
    if (!c || c <= 0) return toast.error('Enter number of skips')
    addSkip({ date, skips: c, durationMin: Number(duration) || 0, rounds: Number(rounds) || 1, restSeconds: Number(rest) || 0 })
    setCount(''); setDuration('')
    toast.success('Skipping logged')
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Best unbroken" value={best ?? '—'} unit="skips" icon="Repeat" />
        <StatCard label="This week" value={totalWeek} unit="skips" icon="CalendarRange" />
        <StatCard label="Sessions" value={skips.length} icon="List" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Card>
          <CardHeader title="Log skipping" icon="PlusCircle" />
          <div className="grid grid-cols-2 gap-3 px-5 pb-5 pt-4">
            <Field label="Skips"><Input type="number" value={count} onChange={(e) => setCount(e.target.value)} placeholder="500" /></Field>
            <Field label="Duration (min)"><Input type="number" step="0.5" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="10" /></Field>
            <Field label="Rounds"><Input type="number" value={rounds} onChange={(e) => setRounds(e.target.value)} /></Field>
            <Field label="Rest (s)"><Input type="number" value={rest} onChange={(e) => setRest(e.target.value)} /></Field>
            <Field label="Date" className="col-span-2"><Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></Field>
            <Button variant="primary" icon="Plus" className="col-span-2" onClick={submit}>Log</Button>
          </div>
        </Card>

        <Card>
          <CardHeader title="Skipping volume" icon="BarChart3" />
          <div className="px-3 pb-4 pt-2"><BarSeries data={chartData} unit="skips" color="#80F02A" /></div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Skipping log" icon="List" />
        <div className="px-5 pb-5 pt-4">
          {sorted.length === 0 ? (
            <EmptyState icon="Repeat" title="No skipping logged yet" />
          ) : (
            <div className="space-y-2">
              {sorted.map((s) => (
                <div key={s.id} className="flex items-center gap-3 rounded-xl border border-line bg-ink-800/40 px-3.5 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime/12 text-lime"><Icons.Repeat size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white">{s.skips} skips <span className="font-normal text-muted">· {s.rounds} round(s)</span></div>
                    <div className="text-[11px] text-muted">{formatDate(s.date)}{s.durationMin ? ` · ${s.durationMin} min` : ''}{s.restSeconds ? ` · ${s.restSeconds}s rest` : ''}</div>
                  </div>
                  <button onClick={() => { deleteSkip(s.id); toast.info('Deleted') }} className="rounded-md p-1.5 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring"><Icons.Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </>
  )
}

function startOfWeek(): string {
  const now = new Date()
  const day = (now.getDay() + 6) % 7
  now.setDate(now.getDate() - day)
  return now.toISOString().slice(0, 10)
}