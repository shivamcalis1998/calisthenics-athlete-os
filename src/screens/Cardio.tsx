'use client'

// ============================================================================
// Cardio & Endurance — backend-driven (/api/cardio). Runs + skipping, stats,
// distance/pace charts, a log form and session list. Cached + skeleton.
// ============================================================================
import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { LineChart, BarChart } from '@/components/osui'
import { Stagger } from '@/components/motion'
import { Icons } from '@/components/icons'
import { Card, CardHeader, Button, Input, Select, Field, PageHeader, StatCard, EmptyState, ProgressBar } from '@/components/ui'
import { CardioSkeleton } from '@/components/skeletons'
import { toast } from '@/components/Toast'
import { todayISO } from '@/lib/utils'

const dayLabel = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })
const pc = (p: number) => (p ? Math.floor(p) + ':' + ('0' + Math.round((p % 1) * 60)).slice(-2) + ' /km' : '—')

interface Run { id: string; date: string; distanceKm: number; durationMin: number }
interface Skip { id: string; date: string; skips: number; durationMin: number; rounds: number; restSeconds: number }

export default function Cardio() {
  type CCache = { runs: Run[]; skips: Skip[] }
  const c0 = cacheGet<CCache>('cardio')
  const [runs, setRuns] = useState<Run[]>(c0?.runs ?? [])
  const [skips, setSkips] = useState<Skip[]>(c0?.skips ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('cardio'))
  const [form, setForm] = useState({ type: 'run', date: todayISO(), km: '', min: '', skips: '' })

  const load = useCallback(async () => {
    try {
      const r = await api.getCardio()
      const rn = (r.runs ?? []) as Run[], sk = (r.skips ?? []) as Skip[]
      setRuns(rn); setSkips(sk); cacheSet('cardio', { runs: rn, skips: sk })
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  if (loading && !c0) return <CardioSkeleton />

  const wk = runs.reduce((a, r) => a + r.distanceKm, 0)
  const totalMin = runs.reduce((a, r) => a + r.durationMin, 0)
  const pace = wk ? totalMin / wk : 0
  const longest = runs.reduce((m, r) => Math.max(m, r.distanceKm), 0)
  const skipCount = skips.reduce((a, s) => a + s.skips, 0)
  const skipMin = skips.reduce((a, s) => a + s.durationMin, 0)
  const endPct = Math.min(100, Math.round((longest / 12) * 100))

  const list = [
    ...runs.map((r) => ({ id: r.id, kind: 'run' as const, date: r.date, km: r.distanceKm, min: r.durationMin, count: 0 })),
    ...skips.map((s) => ({ id: s.id, kind: 'skip' as const, date: s.date, km: 0, min: s.durationMin, count: s.skips })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const addRun = async (date: string, km: number, min: number) => {
    const opt: Run = { id: `tmp-${Date.now()}`, date, distanceKm: km, durationMin: min }
    setRuns((r) => { const next = [opt, ...r]; cacheSet('cardio', { runs: next, skips }); return next })
    try { const res = await api.addRun({ date, distanceKm: km, durationMin: min }); setRuns((r) => r.map((x) => (x.id === opt.id ? { ...x, id: res.id } : x))) }
    catch { setRuns((r) => r.filter((x) => x.id !== opt.id)); toast.error('Save failed') }
  }
  const addSkip = async (date: string, count: number, min: number) => {
    const opt: Skip = { id: `tmp-${Date.now()}`, date, skips: count, durationMin: min, rounds: 1, restSeconds: 0 }
    setSkips((s) => { const next = [opt, ...s]; cacheSet('cardio', { runs, skips: next }); return next })
    try { const res = await api.addSkip({ date, skips: count, durationMin: min, rounds: 1, restSeconds: 0 }); setSkips((s) => s.map((x) => (x.id === opt.id ? { ...x, id: res.id } : x))) }
    catch { setSkips((s) => s.filter((x) => x.id !== opt.id)); toast.error('Save failed') }
  }
  const del = async (kind: 'run' | 'skip', id: string) => {
    if (kind === 'run') setRuns((r) => r.filter((x) => x.id !== id)); else setSkips((s) => s.filter((x) => x.id !== id))
    try { await api.deleteCardio(kind, id) } catch { toast.error('Delete failed'); void load() }
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const min = Number(form.min)
    if (form.type === 'run') {
      if (!min || min <= 0) return toast.error('Enter minutes')
      const km = Number(form.km); if (!km || km <= 0) return toast.error('Enter distance')
      void addRun(form.date, km, min)
    } else {
      const count = Number(form.skips)
      if ((!count || count <= 0) && (!min || min <= 0)) return toast.error('Enter skips or minutes')
      void addSkip(form.date, count || 0, min || 0)
    }
    setForm({ ...form, km: '', min: '', skips: '' })
    toast.success('Session saved')
  }

  const stats: [string, string, keyof typeof Icons, string?][] = [
    ['Weekly distance', wk.toFixed(1) + ' km', 'Footprints'],
    ['Sessions', String(runs.length + skips.length), 'ListChecks'],
    ['Average pace', pc(pace), 'Clock'],
    ['Longest run', longest.toFixed(1) + ' km', 'Trophy'],
    ['Skipping', skipCount.toLocaleString() + ' skips', 'Activity', skipMin + ' min total'],
  ]

  return (
    <Stagger className="pb-16">
      <PageHeader title="Cardio & Endurance" subtitle="Running, skipping and weekly endurance." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map(([l, v, icon, hint]) => <StatCard key={l} label={l} value={v} icon={icon} hint={hint} />)}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title="Distance per session" subtitle="km" icon="BarChart3" className="px-0 pt-0" />
          <div className="mt-3">{runs.length ? <BarChart vals={runs.map((r) => r.distanceKm)} labels={runs.map((r) => dayLabel(r.date))} unit="km" label="Distance per run" /> : <EmptyState icon="Footprints" title="No runs yet" />}</div>
        </Card>

        <Card className="p-5">
          <CardHeader title="Log cardio" icon="Plus" className="px-0 pt-0" />
          <form onSubmit={submit} className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="run">Running</option><option value="skip">Skipping</option></Select></Field>
            <Field label="Date"><Input type="date" max={todayISO()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            {form.type === 'run'
              ? <Field label="Distance (km)"><Input type="number" step="any" min={0} value={form.km} onChange={(e) => setForm({ ...form, km: e.target.value })} placeholder="e.g. 5" /></Field>
              : <Field label="Skips (count)"><Input type="number" min={0} value={form.skips} onChange={(e) => setForm({ ...form, skips: e.target.value })} placeholder="e.g. 300" /></Field>}
            <Field label="Minutes"><Input type="number" step="any" min={0} value={form.min} onChange={(e) => setForm({ ...form, min: e.target.value })} placeholder="e.g. 10" /></Field>
            <Button type="submit" variant="primary" icon="Plus" className="col-span-2">Save session</Button>
          </form>
        </Card>

        <Card className="p-5">
          <CardHeader title="Pace per run" subtitle="min / km" icon="TrendingUp" className="px-0 pt-0" />
          <div className="mt-3">{runs.filter((r) => r.distanceKm > 0).length ? <LineChart pts={runs.filter((r) => r.distanceKm > 0).map((r) => ({ l: dayLabel(r.date), v: Math.round((r.durationMin / r.distanceKm) * 100) / 100 }))} unit="min/km" label="Pace trend" /> : <EmptyState icon="LineChart" title="No runs yet" />}</div>
        </Card>

        <Card className="p-5">
          <CardHeader title="Sessions" subtitle="Longest run vs 12 km goal" icon="History" className="px-0 pt-0" />
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-xs"><span className="text-muted">Endurance progress</span><b className="text-lime">{endPct}%</b></div>
            <ProgressBar value={endPct} />
          </div>
          {list.length ? (
            <ul className="mt-4 space-y-1.5">
              {list.map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${r.kind === 'run' ? 'bg-lime/10 text-lime' : 'bg-sky-500/10 text-sky-300'}`}>{r.kind === 'run' ? <Icons.Footprints size={16} /> : <Icons.Activity size={16} />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-white">
                      {r.kind === 'run'
                        ? `${r.km} km${r.min ? ` · ${r.min} min` : ''}`
                        : `${r.count ? `${r.count} skips` : 'Skipping'}${r.min ? ` · ${r.min} min` : ''}`}
                    </div>
                    <div className="text-[11px] text-muted">{dayLabel(r.date)}{r.kind === 'run' && r.km ? ` · ${pc(r.min / r.km)}` : ''}</div>
                  </div>
                  <button onClick={() => del(r.kind, r.id)} aria-label="Delete session" className="rounded-lg p-1.5 text-muted hover:text-red-300"><Icons.Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-xs text-muted-soft">No sessions logged yet.</p>}
        </Card>
      </div>
    </Stagger>
  )
}
