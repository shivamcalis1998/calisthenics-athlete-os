'use client'

import { useMemo } from 'react'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, CardHeader, Button, Input, Textarea, Field, PageHeader, StatCard } from '@/components/ui'
import { BarSeries } from '@/components/charts'

const fmtINR = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

export default function Academy() {
  const state = useStore()
  const {
    updateAcademyVision, updateFinancials,
    addAcademyClass, updateAcademyClass, removeAcademyClass,
    toggleEquipment, updateEquipment, addEquipment, removeEquipment,
  } = useStore()

  const v = state.academyVision
  const fin = state.academyFinancials

  const calc = useMemo(() => {
    const monthlyRevenue = fin.members * fin.avgMembership
    const monthlyCosts = fin.monthlyRent + fin.instructorExpense + fin.marketing + fin.otherMonthly
    const monthlyProfit = monthlyRevenue - monthlyCosts
    const breakEvenMembers = fin.avgMembership > 0 ? Math.ceil(monthlyCosts / fin.avgMembership) : 0
    const paybackMonths = monthlyProfit > 0 ? Math.ceil(fin.initialInvestment / monthlyProfit) : null
    return { monthlyRevenue, monthlyCosts, monthlyProfit, breakEvenMembers, paybackMonths }
  }, [fin])

  const equipTotal = state.academyEquipment.reduce((a, e) => a + e.cost, 0)
  const equipAcquired = state.academyEquipment.filter((e) => e.acquired).reduce((a, e) => a + e.cost, 0)

  const chartData = [
    { label: 'Revenue', value: Math.round(calc.monthlyRevenue) },
    { label: 'Costs', value: Math.round(calc.monthlyCosts) },
    { label: 'Profit', value: Math.round(calc.monthlyProfit) },
  ]

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="Academy Planner" subtitle="Plan your future calisthenics academy. All figures are editable estimates — not financial advice." />

      {/* Vision */}
      <Card>
        <CardHeader title="Business vision" icon="Lightbulb" />
        <div className="grid grid-cols-1 gap-3 px-5 pb-5 pt-4 sm:grid-cols-2">
          <Field label="Academy name"><Input value={v.name} onChange={(e) => updateAcademyVision({ name: e.target.value })} placeholder="e.g. Apex Calisthenics" /></Field>
          <Field label="Tagline"><Input value={v.tagline} onChange={(e) => updateAcademyVision({ tagline: e.target.value })} placeholder="Build strength. Master control." /></Field>
          <Field label="Location"><Input value={v.location} onChange={(e) => updateAcademyVision({ location: e.target.value })} placeholder="City / area" /></Field>
          <Field label="Target audience"><Input value={v.audience} onChange={(e) => updateAcademyVision({ audience: e.target.value })} /></Field>
          <Field label="Mission" className="sm:col-span-2"><Textarea value={v.mission} onChange={(e) => updateAcademyVision({ mission: e.target.value })} placeholder="What change will your academy create?" /></Field>
          <Field label="Business goals" className="sm:col-span-2"><Textarea value={v.goals} onChange={(e) => updateAcademyVision({ goals: e.target.value })} /></Field>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Classes */}
        <Card>
          <CardHeader title="Class structure" icon="Users" action={<Button size="sm" variant="ghost" icon="Plus" onClick={() => addAcademyClass({ name: 'New class', level: 'General', priceMonthly: 2000, capacity: 10, sessionsPerWeek: 2 })}>Add</Button>} />
          <div className="space-y-2 px-5 pb-5 pt-4">
            {state.academyClasses.map((c) => (
              <div key={c.id} className="rounded-xl border border-line bg-ink-800/40 p-3">
                <div className="flex items-center gap-2">
                  <Input value={c.name} onChange={(e) => updateAcademyClass(c.id, { name: e.target.value })} className="h-8 flex-1 text-sm font-semibold" />
                  <button onClick={() => removeAcademyClass(c.id)} className="rounded-md p-1.5 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring"><Icons.Trash2 size={14} /></button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <LabeledNum label="₹/month" value={c.priceMonthly} onChange={(n) => updateAcademyClass(c.id, { priceMonthly: n })} />
                  <LabeledNum label="Capacity" value={c.capacity} onChange={(n) => updateAcademyClass(c.id, { capacity: n })} />
                  <LabeledNum label="Sess/wk" value={c.sessionsPerWeek} onChange={(n) => updateAcademyClass(c.id, { sessionsPerWeek: n })} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Equipment */}
        <Card>
          <CardHeader title="Equipment checklist" icon="Boxes" subtitle={`${fmtINR(equipAcquired)} of ${fmtINR(equipTotal)} acquired`} action={<Button size="sm" variant="ghost" icon="Plus" onClick={() => addEquipment({ name: 'New item', cost: 5000, acquired: false })}>Add</Button>} />
          <div className="space-y-1.5 px-5 pb-5 pt-4">
            {state.academyEquipment.map((e) => (
              <div key={e.id} className="flex items-center gap-2 rounded-lg border border-line bg-ink-800/40 px-3 py-2">
                <button onClick={() => toggleEquipment(e.id)} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition focus-ring ${e.acquired ? 'bg-lime text-ink-900' : 'border border-line-strong text-transparent hover:border-lime/50'}`}><Icons.Check size={13} /></button>
                <Input value={e.name} onChange={(ev) => updateEquipment(e.id, { name: ev.target.value })} className={`h-7 flex-1 border-none bg-transparent px-1 text-sm ${e.acquired ? 'text-white line-through' : 'text-white'}`} />
                <div className="flex items-center gap-0.5 text-xs text-muted">₹<input type="number" value={e.cost} onChange={(ev) => updateEquipment(e.id, { cost: Number(ev.target.value) })} className="w-20 bg-transparent text-right font-mono focus-ring" /></div>
                <button onClick={() => removeEquipment(e.id)} className="rounded-md p-1 text-muted hover:text-red-300"><Icons.X size={13} /></button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Financials */}
      <Card>
        <CardHeader title="Financial planning calculator" icon="Calculator" subtitle="Adjust assumptions to project revenue & profit" />
        <div className="grid grid-cols-1 gap-5 px-5 pb-5 pt-4 lg:grid-cols-2">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Initial investment (₹)"><Input type="number" value={fin.initialInvestment} onChange={(e) => updateFinancials({ initialInvestment: Number(e.target.value) })} /></Field>
            <Field label="Monthly rent (₹)"><Input type="number" value={fin.monthlyRent} onChange={(e) => updateFinancials({ monthlyRent: Number(e.target.value) })} /></Field>
            <Field label="Instructor cost (₹/mo)"><Input type="number" value={fin.instructorExpense} onChange={(e) => updateFinancials({ instructorExpense: Number(e.target.value) })} /></Field>
            <Field label="Marketing (₹/mo)"><Input type="number" value={fin.marketing} onChange={(e) => updateFinancials({ marketing: Number(e.target.value) })} /></Field>
            <Field label="Other costs (₹/mo)"><Input type="number" value={fin.otherMonthly} onChange={(e) => updateFinancials({ otherMonthly: Number(e.target.value) })} /></Field>
            <Field label="Members"><Input type="number" value={fin.members} onChange={(e) => updateFinancials({ members: Number(e.target.value) })} /></Field>
            <Field label="Avg membership (₹/mo)" className="col-span-2"><Input type="number" value={fin.avgMembership} onChange={(e) => updateFinancials({ avgMembership: Number(e.target.value) })} /></Field>
          </div>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <StatCard label="Monthly revenue" value={fmtINR(calc.monthlyRevenue)} icon="TrendingUp" />
              <StatCard label="Monthly costs" value={fmtINR(calc.monthlyCosts)} icon="TrendingDown" />
              <StatCard label="Monthly profit" value={fmtINR(calc.monthlyProfit)} icon="Wallet" hint={calc.monthlyProfit < 0 ? 'Operating at a loss' : 'Profitable'} />
              <StatCard label="Break-even" value={`${calc.breakEvenMembers}`} unit="members" icon="Target" />
            </div>
            <BarSeries data={chartData} unit="₹" height={160} />
            <div className="rounded-xl border border-line bg-ink-800/40 p-3 text-xs text-muted">
              {calc.paybackMonths ? <>At this profit, initial investment pays back in <span className="font-semibold text-lime">~{calc.paybackMonths} months</span>.</> : 'Reach profitability to estimate investment payback.'}
            </div>
          </div>
        </div>
      </Card>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-ink-800/40 p-3 text-[11px] text-muted-soft">
        <Icons.Info size={14} className="mt-0.5 shrink-0" />
        All projections are estimates based on your assumptions and are clearly not guarantees. Validate costs and demand locally before committing capital.
      </div>
    </div>
  )
}

function LabeledNum({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div>
      <span className="mb-0.5 block text-[10px] uppercase tracking-wide text-muted">{label}</span>
      <Input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-8 text-sm" />
    </div>
  )
}