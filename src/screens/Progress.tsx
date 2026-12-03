'use client'

// ============================================================================
// Progress Tracker — backend-driven. Reads metric definitions (/api/catalog)
// and the user's logged metric entries (/api/metrics) + programme/plan
// (/api/bootstrap). Records logged here — and PRs auto-logged by the workout
// trainer — all show up together.
// ============================================================================
import { formLabel, type FormTotals } from '@/lib/formHistory'
import { useCallback, useEffect, useState } from 'react'
import { PageHead, LineChart, BarChart, Gauge, type LinePt } from '@/components/osui'
import { Stagger } from '@/components/motion'
import { ProgressSkeleton } from '@/components/skeletons'
import { Ic } from '@/components/IconSprite'
import { toast } from '@/components/Toast'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { todayISO, formatShortDate } from '@/lib/utils'
import { orderDays, dayOrderIndex } from '@/lib/plan'

const STRIP = [
  { id: 'm-weight', label: 'Weight', icon: 'scale', unit: 'kg' },
  { id: 'm-pullups', label: 'Pull-ups', icon: 'pull', unit: '' },
  { id: 'm-dips', label: 'Dips', icon: 'dips', unit: '' },
  { id: 'm-pushups', label: 'Push-ups', icon: 'push', unit: '' },
  { id: 'm-lsit', label: 'L-Sit', icon: 'lsit', unit: 'sec' },
  { id: 'm-wallhs', label: 'Handstand', icon: 'hand', unit: 'sec' },
]
const RANGES = ['4W', '12W', 'ALL'] as const
// Each suggested target advances as soon as the latest logged record reaches it.
// Keep the first target from the original tracker, then grow in practical steps.
const MS: { id: string; start: number; step: number; label: (target: number) => string }[] = [
  { id: 'm-pullups', start: 10, step: 5, label: (n) => `${n} strict pull-ups` },
  { id: 'm-dips', start: 20, step: 10, label: (n) => `${n} dips` },
  { id: 'm-pushups', start: 60, step: 20, label: (n) => `${n} push-ups` },
  { id: 'm-lsit', start: 30, step: 15, label: (n) => `${n} sec L-sit` },
  { id: 'm-wallhs', start: 180, step: 60, label: (n) => `${n / 60} min handstand` },
]

interface MDef { id: string; label: string; unit: string }
interface MEntry { id: string; metricId: string; date: string; value: number }
interface PDay { key: string; isRest: boolean; sets: number }
interface RunRow { id: string; date: string; distanceKm: number; durationMin: number }
interface SkipRow { id: string; date: string; skips: number; durationMin: number }
// Running + skipping are logged as cardio (km/count + min), not single-value metrics.
const HIDDEN_METRIC_IDS = ['m-run1k', 'm-run5k', 'm-run10k', 'm-skip']
const pace = (min: number, km: number) => (km ? `${Math.floor(min / km)}:${('0' + Math.round(((min / km) % 1) * 60)).slice(-2)} /km` : '—')

export default function Progress() {
  const [practice, setPractice] = useState<FormTotals>()
  type PCache = { defs: MDef[]; entries: MEntry[]; days: PDay[]; week: { completedDays: Record<string, boolean> } | null; runs: RunRow[]; skips: SkipRow[] }
  const c0 = cacheGet<PCache>('progress')
  const [defs, setDefs] = useState<MDef[]>(c0?.defs ?? [])
  const [entries, setEntries] = useState<MEntry[]>(c0?.entries ?? [])
  const [days, setDays] = useState<PDay[]>(c0?.days ?? [])
  const [week, setWeek] = useState<{ completedDays: Record<string, boolean> } | null>(c0?.week ?? null)
  const [runs, setRuns] = useState<RunRow[]>(c0?.runs ?? [])
  const [skips, setSkips] = useState<SkipRow[]>(c0?.skips ?? [])
  const [sel, setSel] = useState('m-pullups')
  const [range, setRange] = useState<string>('12W')
  const [formMetric, setFormMetric] = useState('m-pullups')
  const [value, setValue] = useState('')
  const [date, setDate] = useState(todayISO())
  const [cardioType, setCardioType] = useState<'run' | 'skip'>('run')
  const [runKm, setRunKm] = useState('')
  const [runMin, setRunMin] = useState('')
  const [skipCount, setSkipCount] = useState('')
  const [skipMin, setSkipMin] = useState('')
  const [cardioDate, setCardioDate] = useState(todayISO())
  const [loading, setLoading] = useState(() => !cacheHas('progress'))

  const refreshEntries = useCallback(async () => {
    const m = await api.getMetrics()
    const entries = (m.entries ?? []) as MEntry[]
    setEntries(entries)
    const c = cacheGet<PCache>('progress'); if (c) cacheSet('progress', { ...c, entries })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const load = useCallback(async () => {
    try {
      const data = await api.progress()
      setPractice(data.form)
      // Built-in metrics + the user's custom per-exercise metrics so
      // auto-tracked exercises show here.
      // Hide the fixed per-distance run metrics — running is logged as km + min.
      const catDefs = ((data.metricDefs ?? []) as MDef[]).filter((d) => !HIDDEN_METRIC_IDS.includes(d.id))
      const seen = new Set(catDefs.map((d) => d.id))
      const customDefs = ((data.customMetricDefs ?? []) as MDef[]).filter((d) => !seen.has(d.id) && !HIDDEN_METRIC_IDS.includes(d.id))
      const bundle: PCache = {
        defs: [...catDefs, ...customDefs],
        entries: (data.entries ?? []) as MEntry[],
        days: (data.days ?? []) as PDay[],
        week: data.week ?? { completedDays: {} },
        runs: (data.runs ?? []) as RunRow[],
        skips: (data.skips ?? []) as SkipRow[],
      }
      setDefs(bundle.defs); setEntries(bundle.entries); setDays(bundle.days); setWeek(bundle.week); setRuns(bundle.runs); setSkips(bundle.skips)
      cacheSet('progress', bundle)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load progress')
    } finally { setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { void load() }, [load])

  if (loading) return <ProgressSkeleton />

  const def = (id: string) => defs.find((m) => m.id === id)
  const recs = (id: string) => entries.filter((e) => e.metricId === id).sort((a, b) => a.date.localeCompare(b.date))
  const latest = (id: string) => { const r = recs(id); return r.length ? r[r.length - 1].value : null }

  function series(id: string, rng: string): LinePt[] {
    const pts: LinePt[] = recs(id).map((x) => ({ l: formatShortDate(x.date), v: x.value }))
    const n = rng === '4W' ? 4 : rng === '12W' ? 12 : 99
    return pts.slice(-n)
  }

  const sr = series(sel, range)
  const selDef = def(sel)

  const log = async () => {
    const v = Number(value)
    if (!value || Number.isNaN(v)) return toast.error('Enter a value')
    try {
      await api.addMetricEntry({ metricId: formMetric, value: v, date })
      await refreshEntries()
      setSel(formMetric); setValue('')
      toast.success('Record saved')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Save failed') }
  }
  const del = async (id: string) => {
    try { await api.deleteMetricEntry(id); await refreshEntries(); toast.info('Deleted') }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Delete failed') }
  }

  const logCardio = async () => {
    if (cardioType === 'run') {
      const km = Number(runKm), min = Number(runMin)
      if (!km || km <= 0) return toast.error('Enter distance (km)')
      if (!min || min <= 0) return toast.error('Enter time (min)')
      try {
        const res = await api.addRun({ date: cardioDate, distanceKm: km, durationMin: min })
        const next = [{ id: res.id, date: cardioDate, distanceKm: km, durationMin: min }, ...runs]
        setRuns(next)
        const c = cacheGet<PCache>('progress'); if (c) cacheSet('progress', { ...c, runs: next })
        setRunKm(''); setRunMin(''); toast.success('Run saved')
      } catch (e) { toast.error(e instanceof Error ? e.message : 'Save failed') }
    } else {
      const count = Number(skipCount), min = Number(skipMin)
      if ((!count || count <= 0) && (!min || min <= 0)) return toast.error('Enter skips or minutes')
      try {
        const res = await api.addSkip({ date: cardioDate, skips: count || 0, durationMin: min || 0, rounds: 1, restSeconds: 0 })
        const next = [{ id: res.id, date: cardioDate, skips: count || 0, durationMin: min || 0 }, ...skips]
        setSkips(next)
        const c = cacheGet<PCache>('progress'); if (c) cacheSet('progress', { ...c, skips: next })
        setSkipCount(''); setSkipMin(''); toast.success('Skipping saved')
      } catch (e) { toast.error(e instanceof Error ? e.message : 'Save failed') }
    }
  }
  const delRun = async (id: string) => {
    const next = runs.filter((r) => r.id !== id)
    setRuns(next)
    const c = cacheGet<PCache>('progress'); if (c) cacheSet('progress', { ...c, runs: next })
    try { await api.deleteCardio('run', id) } catch { toast.error('Delete failed'); void load() }
  }
  const delSkip = async (id: string) => {
    const next = skips.filter((s) => s.id !== id)
    setSkips(next)
    const c = cacheGet<PCache>('progress'); if (c) cacheSet('progress', { ...c, skips: next })
    try { await api.deleteCardio('skip', id) } catch { toast.error('Delete failed'); void load() }
  }
  const cardioList = [
    ...runs.map((r) => ({ id: r.id, kind: 'run' as const, date: r.date, main: `${r.distanceKm} km · ${r.durationMin} min`, sub: pace(r.durationMin, r.distanceKm) })),
    ...skips.map((s) => ({ id: s.id, kind: 'skip' as const, date: s.date, main: `${s.skips ? `${s.skips} skips` : 'Skipping'}${s.durationMin ? ` · ${s.durationMin} min` : ''}`, sub: 'skipping' })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const stripDisp = (x: typeof STRIP[number]) => {
    const v = latest(x.id)
    if (v == null) return '—'
    if (x.id === 'm-wallhs') return v >= 60 ? `${Math.round((v / 60) * 10) / 10} min` : `${v} sec`
    return `${v}${x.unit ? ' ' + x.unit : ''}`
  }

  const miniDefs: [string, string][] = [['m-pullups', 'Pull-up strength'], ['m-pushups', 'Push-up performance'], ['m-dips', 'Dip performance']]
  const ordered = orderDays(days)
  const vol = ordered.map((d) => (d.isRest ? 0 : d.sets))
  const trainingDays = ordered.filter((d) => !d.isRest).length
  const completed = ordered.filter((d) => !d.isRest && week?.completedDays[d.key]).length
  const completion = trainingDays ? Math.round((completed / trainingDays) * 100) : 0

  const prs = defs.filter((m) => m.id !== 'm-weight' && recs(m.id).length).map((m) => ({ label: m.label, best: Math.max(...recs(m.id).map((r) => r.value)), unit: m.unit }))
  const history = [...entries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)

  return (
    <Stagger>
      <PageHead title="Progress Tracker" sub="Log records, watch the trend, track milestones. Workout PRs land here automatically." />

      <div className="pstrip">
        {STRIP.map((x) => (
          <button key={x.id} className={`pm${x.id === sel ? ' on' : ''}`} onClick={() => setSel(x.id)}>
            <Ic name={x.icon} /><b>{stripDisp(x)}</b><span>{x.label}</span>
          </button>
        ))}
      </div>

      <div className="pgrid">
        <section className="card pch">
          <h3>{selDef?.label ?? '—'}<small>{selDef?.unit}</small><span className="rng">{RANGES.map((r) => <button key={r} className={r === range ? 'on' : ''} onClick={() => setRange(r)}>{r}</button>)}</span></h3>
          {sr.length ? <LineChart pts={sr} unit={selDef?.unit} label={`${selDef?.label} trend`} /> : <p className="empty">No data yet. Log a record or finish a workout to see the chart.</p>}
        </section>
        <section className="card pfm">
          <h3>Log a record</h3>
          <form onSubmit={(e) => { e.preventDefault(); void log() }}>
            <label>Metric<select className="fld" value={formMetric} onChange={(e) => setFormMetric(e.target.value)}>{defs.map((m) => <option key={m.id} value={m.id}>{m.label}{m.unit ? ` (${m.unit})` : ''}</option>)}</select></label>
            <label>Value<input className="fld" type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} required /></label>
            <label>Date<input className="fld" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} required /></label>
            <button className="go">Save record <i /></button>
          </form>
        </section>
      </div>

      <div className="pgrid">
        <section className="card">
          <h3>Cardio<small>running · skipping</small></h3>
          {cardioList.length ? (
            <ul className="hl rh">
              {cardioList.slice(0, 8).map((r) => (
                <li key={r.id}>
                  <span>{formatShortDate(r.date)}</span>
                  <b>{r.main}{r.kind === 'run' ? ` · ${r.sub}` : ''}</b>
                  <button onClick={() => void (r.kind === 'run' ? delRun(r.id) : delSkip(r.id))} aria-label="Delete session"><Ic name="trash" /></button>
                </li>
              ))}
            </ul>
          ) : <p className="empty">No cardio yet. Add a run or a skipping session.</p>}
        </section>
        <section className="card pfm">
          <h3>Add cardio</h3>
          <form onSubmit={(e) => { e.preventDefault(); void logCardio() }}>
            <label>Type<select className="fld" value={cardioType} onChange={(e) => setCardioType(e.target.value as 'run' | 'skip')}><option value="run">Running</option><option value="skip">Skipping</option></select></label>
            {cardioType === 'run' ? (
              <>
                <label>Distance (km)<input className="fld" type="number" step="any" min={0} value={runKm} onChange={(e) => setRunKm(e.target.value)} placeholder="e.g. 5" /></label>
                <label>Time (min)<input className="fld" type="number" step="any" min={0} value={runMin} onChange={(e) => setRunMin(e.target.value)} placeholder="e.g. 28" /></label>
              </>
            ) : (
              <>
                <label>Skips (count)<input className="fld" type="number" min={0} value={skipCount} onChange={(e) => setSkipCount(e.target.value)} placeholder="e.g. 300" /></label>
                <label>Time (min)<input className="fld" type="number" step="any" min={0} value={skipMin} onChange={(e) => setSkipMin(e.target.value)} placeholder="e.g. 10" /></label>
              </>
            )}
            <label>Date<input className="fld" type="date" value={cardioDate} max={todayISO()} onChange={(e) => setCardioDate(e.target.value)} required /></label>
            <button className="go">Add {cardioType === 'run' ? 'run' : 'skipping'} <i /></button>
          </form>
        </section>
      </div>

      <h2 className="sec-h">Analytics</h2>
      <section className="card"><h3>Coach practice</h3><p>{formLabel(practice)}</p></section>
      <div className="mgrid">
        {miniDefs.map(([id, label]) => {
          const q = series(id, 'ALL')
          return <article key={id} className="card mi"><h4>{label}<small>{def(id)?.unit}</small></h4>{q.length ? <LineChart pts={q} h={120} w={300} unit={def(id)?.unit} label={label} /> : <p className="empty">No data yet.</p>}</article>
        })}
        <article className="card mi"><h4>Planned workout volume<small>sets / day</small></h4><BarChart vals={vol} labels={ordered.map((d) => `D${dayOrderIndex(d.key)}`)} h={130} w={300} hi={3} label="Planned sets per day" /></article>
        <article className="card mi"><h4>Training consistency<small>this week</small></h4>
          <div className="cons">
            <Gauge pct={completion} label="weekly completion" big={`${completion}%`} />
            <div className="cdots">{ordered.map((d) => <span key={d.key} className={week?.completedDays[d.key] ? 'ok' : d.isRest ? 'rest' : ''}>{dayOrderIndex(d.key)}</span>)}</div>
          </div>
        </article>
      </div>

      <div className="pbot">
        <section className="card"><h3>Personal records</h3><ul className="prl">{prs.length ? prs.map((p) => <li key={p.label}><span>{p.label}</span><b>{p.best} {p.unit}</b></li>) : <li className="empty">No records yet</li>}</ul></section>
        <section className="card"><h3>Milestones<small>suggested targets</small></h3><ul className="msl">{MS.map(({ id, start, step, label }) => { const cur = latest(id) ?? 0; const target = start + Math.max(0, Math.floor((cur - start) / step) + 1) * step; const p = Math.min(100, Math.round((cur / target) * 100)); return <li key={id}><div><span>{label(target)}</span><b>{p}%</b></div><div className="bar"><i style={{ width: `${p}%` }} /></div></li> })}</ul></section>
        <section className="card"><h3>Record history</h3><ul className="hl rh">{history.length ? history.map((r) => <li key={r.id}><span>{formatShortDate(r.date)}</span><b>{def(r.metricId)?.label ?? r.metricId}: {r.value} {def(r.metricId)?.unit}</b><button onClick={() => void del(r.id)} aria-label="Delete record"><Ic name="trash" /></button></li>) : <li className="empty">No records yet</li>}</ul></section>
      </div>
    </Stagger>
  )
}
