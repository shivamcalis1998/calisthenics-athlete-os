'use client'

// ============================================================================
// Recovery — backend-driven (/api/recovery). Daily check-in (sleep, energy,
// fatigue, soreness, readiness) + mobility checklist. Explicit Save per day.
// ============================================================================
import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { Card, CardHeader, Button, Badge, RingProgress, PageHeader } from '@/components/ui'
import { RecoverySkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'
import { todayISO } from '@/lib/utils'

const MOB = ['Wrist prep', 'Shoulder mobility', 'Hip openers', 'Thoracic spine', 'Hamstring stretch']
const hrs = (min: number) => (min / 60).toFixed(1)

interface Rec { sleep: number; energy: number; fatigue: number; soreness: 'Low' | 'Moderate' | 'High'; readiness: number; mob: string[] }
interface Entry extends Rec { date: string }
const DEFAULT_REC: Rec = { sleep: 420, energy: 7, fatigue: 3, soreness: 'Low', readiness: 7, mob: [] }

function Slider({ label, value, min, max, step = 1, suffix, onChange }: { label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs"><span className="label">{label}</span><b className="text-sm text-white">{suffix ? `${hrs(value)} h` : value}</b></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-2 w-full cursor-pointer appearance-none rounded-full bg-ink-500 accent-lime" />
    </div>
  )
}

export default function Recovery() {
  const today = todayISO()
  type RCache = { rec: Rec; entries: Entry[] }
  const c0 = cacheGet<RCache>('recovery')
  const [rec, setRec] = useState<Rec>(c0?.rec ?? DEFAULT_REC)
  const [entries, setEntries] = useState<Entry[]>(c0?.entries ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('recovery'))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await api.getRecovery()
      const es = (r.entries ?? []) as Entry[]
      const todayE = es.find((e) => e.date === today)
      const next = todayE ? { sleep: todayE.sleep, energy: todayE.energy, fatigue: todayE.fatigue, soreness: todayE.soreness, readiness: todayE.readiness, mob: todayE.mob ?? [] } : DEFAULT_REC
      setRec(next); setEntries(es); setDirty(false); cacheSet('recovery', { rec: next, entries: es })
    } finally { setLoading(false) }
  }, [today])
  useEffect(() => { void load() }, [load])

  // Edits stay local until the user explicitly saves.
  const update = (patch: Partial<Rec>) => { setRec((prev) => ({ ...prev, ...patch })); setDirty(true) }
  const toggleMob = (m: string) => update({ mob: rec.mob.includes(m) ? rec.mob.filter((x) => x !== m) : [...rec.mob, m] })

  const saveNow = async () => {
    setSaving(true)
    try {
      await api.saveRecovery({ date: today, ...rec })
      setEntries((prev) => {
        const next = [{ date: today, ...rec }, ...prev.filter((e) => e.date !== today)].sort((a, b) => b.date.localeCompare(a.date))
        cacheSet('recovery', { rec, entries: next })
        return next
      })
      setDirty(false)
      toast.success('Recovery check-in saved')
    } catch { toast.error('Could not save') } finally { setSaving(false) }
  }

  if (loading && !c0) return <RecoverySkeleton />

  const sc = ({ Low: 3, Moderate: 2, High: 1 } as const)[rec.soreness]
  const score = (rec.sleep / 480) * 3 + (rec.energy / 10) * 2.5 + ((10 - rec.fatigue) / 10) * 2.5 + (sc / 3) * 2
  const pct = Math.min(100, Math.round(score * 10))
  const status: [string, 'lime' | 'amber' | 'red', string] = pct >= 80 ? ['Good', 'lime', 'Ready for the planned session.'] : pct >= 60 ? ['Moderate', 'amber', 'Consider reducing volume or intensity.'] : ['Low', 'red', 'Prioritise rest, sleep and mobility today.']

  return (
    <Stagger className="pb-16">
      <PageHeader title="Recovery" subtitle="Daily check-in — wellness tracking only, not medical advice."
        action={
          <div className="flex items-center gap-2">
            {dirty && <Badge tone="amber">Unsaved</Badge>}
            <Button variant="primary" icon="Save" disabled={!dirty || saving} onClick={() => void saveNow()}>{saving ? 'Saving…' : 'Save check-in'}</Button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col items-center p-5 text-center">
          <div className="flex w-full items-center justify-between"><h3 className="text-sm font-semibold text-white">Overall status</h3><Badge tone={status[1]}>{status[0]}</Badge></div>
          <div className="my-3"><RingProgress value={pct} size={140} stroke={12} label={`${pct}%`} sublabel="score" /></div>
          <p className="text-sm text-muted">{status[2]}</p>
        </Card>

        <Card className="p-5">
          <CardHeader title="Today" icon="HeartPulse" className="px-0 pt-0" />
          <dl className="mt-4 space-y-2.5 text-sm">
            {[['Sleep', `${Math.floor(rec.sleep / 60)}h ${('0' + (rec.sleep % 60)).slice(-2)}m`], ['Readiness', `${rec.readiness}/10`], ['Soreness', rec.soreness], ['Energy', `${rec.energy}/10`], ['Fatigue', `${rec.fatigue}/10`]].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between border-b border-line pb-2 last:border-0 last:pb-0"><dt className="text-muted">{k}</dt><dd className="font-semibold text-white">{v}</dd></div>
            ))}
          </dl>
        </Card>

        <Card className="p-5">
          <CardHeader title="Check-in" icon="SlidersHorizontal" className="px-0 pt-0" />
          <div className="mt-4 space-y-4">
            <Slider label="Sleep (hours)" value={rec.sleep} min={240} max={600} step={15} suffix="h" onChange={(v) => update({ sleep: v })} />
            <Slider label="Readiness" value={rec.readiness} min={1} max={10} step={0.5} onChange={(v) => update({ readiness: v })} />
            <Slider label="Energy" value={rec.energy} min={1} max={10} onChange={(v) => update({ energy: v })} />
            <Slider label="Fatigue" value={rec.fatigue} min={1} max={10} onChange={(v) => update({ fatigue: v })} />
            <div>
              <span className="label mb-1.5 block">Muscle soreness</span>
              <div className="inline-flex w-full rounded-xl border border-line bg-ink-800 p-1">
                {(['Low', 'Moderate', 'High'] as const).map((x) => (
                  <button key={x} onClick={() => update({ soreness: x })} className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${x === rec.soreness ? 'bg-lime text-ink-900' : 'text-muted hover:text-white'}`}>{x}</button>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title="Mobility checklist" subtitle={`${rec.mob.length} / ${MOB.length} done`} icon="Activity" className="px-0 pt-0" />
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {MOB.map((m) => {
              const done = rec.mob.includes(m)
              return (
                <li key={m}>
                  <button onClick={() => toggleMob(m)} aria-pressed={done} className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${done ? 'border-lime/40 bg-lime/10' : 'border-line bg-ink-700 hover:border-line-strong'}`}>
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${done ? 'border-lime bg-lime text-ink-900' : 'border-[#5a6063] text-transparent'}`}><Icons.Check size={13} strokeWidth={3} /></span>
                    <span className="flex-1 text-sm text-white">{m}</span>
                    <span className="text-[11px] text-muted-soft">5 min</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>

        <Card className="p-5">
          <CardHeader title="Recent check-ins" icon="History" className="px-0 pt-0" />
          {entries.length ? (
            <ul className="mt-4 space-y-1.5">
              {entries.slice(0, 7).map((e) => (
                <li key={e.date} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm">
                  <span className="shrink-0 text-xs text-muted-soft">{e.date}</span>
                  <span className="flex-1 text-white">Readiness {e.readiness}/10</span>
                  <span className="text-xs text-muted">{Math.floor(e.sleep / 60)}h sleep · {e.soreness}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-xs text-muted-soft">No check-ins logged yet.</p>}
        </Card>
      </div>
    </Stagger>
  )
}
