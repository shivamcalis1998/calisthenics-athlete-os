'use client'

// ============================================================================
// Academy Planner — backend-driven (/api/academy). Costs, pricing levels,
// equipment and launch milestones, with live financial projections.
// Changes autosave (debounced).
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { Card, CardHeader, Input, Field, Badge, PageHeader, StatCard } from '@/components/ui'
import { AcademySkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'

const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
const LV: Record<string, string> = {
  Beginner: 'Pull-ups, push-ups, dips, basic holds and mobility.',
  Intermediate: 'Strict muscle-up work, handstand, L-sit, first lever progressions.',
  Advanced: 'Planche, front lever, human flag and weighted strength.',
  Freestyle: 'Flow, transitions, ring work and combinations.',
}
const EXP: [keyof Costs, string][] = [
  ['rent', 'Rent'], ['instr', 'Instructor salary'], ['util', 'Utilities'], ['mkt', 'Marketing'],
  ['ins', 'Insurance & licences'], ['misc', 'Miscellaneous'], ['setup', 'One-time setup (fit-out, legal)'],
]
type Costs = { rent: number; instr: number; util: number; mkt: number; ins: number; misc: number; setup: number }
interface Acad extends Costs {
  eq: [string, number, number, number][]
  lv: Record<string, [number, number]>
  ms: [string, number][]
}

export default function Academy() {
  const [a, setA] = useState<Acad | null>(() => cacheGet<Acad>('academy') ?? null)
  const [loading, setLoading] = useState(() => !cacheHas('academy'))
  const [saving, setSaving] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    try {
      let res = await api.getAcademy()
      if (!res.acad) { await api.provision(); res = await api.getAcademy() }
      setA(res.acad as Acad)
      cacheSet('academy', res.acad)
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const scheduleSave = (next: Acad) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      setSaving(true)
      try { await api.saveAcademy(next) } catch { /* keep local */ } finally { setSaving(false) }
    }, 700)
  }
  const mutate = (fn: (prev: Acad) => Acad) => setA((prev) => { if (!prev) return prev; const next = fn(prev); scheduleSave(next); cacheSet('academy', next); return next })

  if (loading || !a) return <AcademySkeleton />

  const eqTotal = a.eq.reduce((t, r) => t + (r[3] ? r[1] * r[2] : 0), 0)
  const oneTime = eqTotal + a.setup
  const monthly = a.rent + a.instr + a.util + a.mkt + a.ins + a.misc
  let members = 0, rev = 0
  Object.keys(a.lv).forEach((k) => { members += a.lv[k][0]; rev += a.lv[k][0] * a.lv[k][1] })
  const profit = rev - monthly
  const avg = members ? rev / members : 0
  const be = avg ? Math.ceil(monthly / avg) : 0
  const pay = profit > 0 ? Math.ceil(oneTime / profit) : null
  const msDone = a.ms.filter((m) => m[1]).length

  return (
    <Stagger className="pb-16">
      <PageHeader
        title="Academy Planner"
        subtitle="Plan a future calisthenics academy — replace the placeholder numbers with real quotes."
        action={<Badge tone={saving ? 'amber' : 'muted'}>{saving ? 'Saving…' : 'Autosaved'}</Badge>}
      />

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="One-time" value={inr(oneTime)} icon="Boxes" />
        <StatCard label="Monthly cost" value={inr(monthly)} icon="Wallet" />
        <StatCard label="Monthly revenue" value={inr(rev)} icon="TrendingUp" />
        <StatCard label="Monthly profit" value={inr(profit)} icon="Trophy" delta={{ value: profit >= 0 ? 'Positive' : 'Negative', positive: profit >= 0 }} />
        <StatCard label="Payback" value={pay ? `${pay} mo` : '—'} icon="Clock" hint={`Break-even ${be} members`} />
      </div>

      {/* Levels */}
      <h2 className="mb-3 mt-6 text-sm font-semibold uppercase tracking-wide text-muted">Class levels & revenue</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Object.keys(a.lv).map((k) => (
          <Card key={k} className="p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">{k}</h3>
              <span className="text-xs font-bold text-lime">{inr(a.lv[k][0] * a.lv[k][1])}/mo</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">{LV[k]}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Field label="Members"><Input type="number" min={0} value={a.lv[k][0]} onChange={(e) => mutate((p) => ({ ...p, lv: { ...p.lv, [k]: [Number(e.target.value) || 0, p.lv[k][1]] } }))} /></Field>
              <Field label="Fee (₹)"><Input type="number" min={0} value={a.lv[k][1]} onChange={(e) => mutate((p) => ({ ...p, lv: { ...p.lv, [k]: [p.lv[k][0], Number(e.target.value) || 0] } }))} /></Field>
            </div>
          </Card>
        ))}
      </div>

      {/* Equipment + expenses */}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardHeader title="Equipment & facility" subtitle={`Included: ${inr(eqTotal)}`} icon="Boxes" className="px-0 pt-0" />
          <ul className="mt-4 space-y-1.5">
            {a.eq.map((r, i) => (
              <li key={i} className={`flex items-center gap-3 rounded-xl border border-line px-3 py-2 ${r[3] ? '' : 'opacity-50'}`}>
                <button onClick={() => mutate((p) => { const eq = [...p.eq] as Acad['eq']; eq[i] = [r[0], r[1], r[2], r[3] ? 0 : 1]; return { ...p, eq } })}
                  aria-label={`Include ${r[0]}`}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${r[3] ? 'border-lime bg-lime text-ink-900' : 'border-[#5a6063] text-transparent hover:border-lime'}`}>
                  <Icons.Check size={12} strokeWidth={3} />
                </button>
                <span className="min-w-0 flex-1 truncate text-sm text-white">{r[0]}</span>
                <input type="number" min={0} value={r[1]} onChange={(e) => mutate((p) => { const eq = [...p.eq] as Acad['eq']; eq[i] = [r[0], Number(e.target.value) || 0, r[2], r[3]]; return { ...p, eq } })}
                  className="h-8 w-14 rounded-lg border border-line-strong bg-ink-600 px-2 text-center text-sm text-white outline-none" aria-label="Quantity" />
                <input type="number" min={0} value={r[2]} onChange={(e) => mutate((p) => { const eq = [...p.eq] as Acad['eq']; eq[i] = [r[0], r[1], Number(e.target.value) || 0, r[3]]; return { ...p, eq } })}
                  className="h-8 w-20 rounded-lg border border-line-strong bg-ink-600 px-2 text-center text-sm text-white outline-none" aria-label="Unit cost" />
                <span className="w-20 shrink-0 text-right text-sm font-semibold text-white">{inr(r[3] ? r[1] * r[2] : 0)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5">
          <CardHeader title="Expense calculator" subtitle="Monthly running costs + one-time setup" icon="Wallet" className="px-0 pt-0" />
          <div className="mt-4 grid grid-cols-2 gap-3">
            {EXP.map(([key, label]) => (
              <Field key={key} label={label}><Input type="number" min={0} value={a[key]} onChange={(e) => mutate((p) => ({ ...p, [key]: Number(e.target.value) || 0 }))} /></Field>
            ))}
          </div>
        </Card>
      </div>

      {/* Milestones */}
      <Card className="mt-4 p-5">
        <CardHeader title="Academy development milestones" subtitle={`${msDone} / ${a.ms.length} complete`} icon="ListChecks" className="px-0 pt-0" />
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {a.ms.map((m, i) => {
            const done = !!m[1]
            return (
              <li key={i}>
                <button onClick={() => mutate((p) => { const ms = [...p.ms] as Acad['ms']; ms[i] = [m[0], done ? 0 : 1]; return { ...p, ms } })}
                  aria-pressed={done}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${done ? 'border-lime/40 bg-lime/10' : 'border-line bg-ink-700 hover:border-line-strong'}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${done ? 'border-lime bg-lime text-ink-900' : 'border-[#5a6063] text-transparent'}`}>
                    <Icons.Check size={13} strokeWidth={3} />
                  </span>
                  <span className={`text-sm ${done ? 'text-white line-through opacity-70' : 'text-white'}`}>{m[0]}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </Card>
    </Stagger>
  )
}
