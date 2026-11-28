'use client'

import { useMemo, useState } from 'react'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, CardHeader, Button, Badge, Input, Field, PageHeader, Segmented, EmptyState } from '@/components/ui'
import { AreaTrend } from '@/components/charts'
import { toast } from '@/components/Toast'
import { METRIC_CATEGORY_LABELS } from '@/data/metrics'
import { bestMetric, latestMetric } from '@/lib/selectors'
import { daysAgoISO, formatDate, formatShortDate, todayISO } from '@/lib/utils'
import type { MetricCategory } from '@/store/types'

const RANGES = [
  { value: '30', label: '30d' },
  { value: '90', label: '90d' },
  { value: '365', label: '1y' },
  { value: 'all', label: 'All' },
] as const

export default function Progress() {
  const state = useStore()
  const { addMetricEntry, deleteMetricEntry } = useStore()
  const [selected, setSelected] = useState('m-pullups')
  const [range, setRange] = useState<string>('90')
  const [value, setValue] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')

  const metric = state.metrics.find((m) => m.id === selected)!
  const categories: MetricCategory[] = ['strength', 'static', 'balance', 'endurance', 'body']

  const entries = useMemo(() => {
    const cutoff = range === 'all' ? '0000-00-00' : daysAgoISO(Number(range))
    return state.metricEntries
      .filter((e) => e.metricId === selected && e.date >= cutoff)
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [state.metricEntries, selected, range])

  const allEntries = useMemo(
    () => state.metricEntries.filter((e) => e.metricId === selected).sort((a, b) => b.date.localeCompare(a.date)),
    [state.metricEntries, selected],
  )

  const chartData = entries.map((e) => ({ label: formatShortDate(e.date), value: e.value }))
  const best = bestMetric(state, selected)
  const latest = latestMetric(state, selected)

  const log = () => {
    const v = Number(value)
    if (!value || Number.isNaN(v)) return toast.error('Enter a value')
    addMetricEntry(selected, v, date, note.trim() || undefined)
    setValue(''); setNote('')
    toast.success(`${metric.label} logged`)
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="Progress Tracker" subtitle="Record and visualise every performance metric. Nothing is fabricated — charts reflect only what you log." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
        {/* Metric picker */}
        <div className="space-y-4">
          {categories.map((cat) => {
            const metrics = state.metrics.filter((m) => m.category === cat)
            return (
              <Card key={cat}>
                <div className="label px-4 pt-4">{METRIC_CATEGORY_LABELS[cat]}</div>
                <div className="space-y-1 p-2">
                  {metrics.map((m) => {
                    const l = latestMetric(state, m.id)
                    const active = m.id === selected
                    return (
                      <button
                        key={m.id}
                        onClick={() => setSelected(m.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition focus-ring ${active ? 'bg-ink-500 text-white' : 'text-muted hover:bg-ink-600'}`}
                      >
                        <span className="truncate">{m.label}</span>
                        <span className="shrink-0 font-mono text-xs text-lime">{l ? `${l.value}` : '—'}</span>
                      </button>
                    )
                  })}
                </div>
              </Card>
            )
          })}
        </div>

        {/* Detail */}
        <div className="space-y-6">
          <Card>
            <CardHeader
              title={metric.label}
              icon="TrendingUp"
              subtitle={`Measured in ${metric.unit}`}
              action={<Segmented options={RANGES as any} value={range} onChange={setRange} />}
            />
            <div className="grid grid-cols-3 gap-2 px-5 pt-4">
              <Mini label="Latest" value={latest ? `${latest.value}` : '—'} unit={metric.unit} />
              <Mini label={metric.higherIsBetter ? 'Best' : 'Best (lowest)'} value={best != null ? `${best}` : '—'} unit={metric.unit} />
              <Mini label="Entries" value={`${allEntries.length}`} />
            </div>
            <div className="px-3 pb-4 pt-3">
              <AreaTrend data={chartData} unit={metric.unit} color={metric.higherIsBetter ? '#80F02A' : '#3B8CF5'} />
            </div>
          </Card>

          <Card>
            <CardHeader title="Log a measurement" icon="PlusCircle" />
            <div className="grid grid-cols-1 gap-3 px-5 pb-5 pt-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
              <Field label={`Value (${metric.unit})`}>
                <Input type="number" step="any" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0" />
              </Field>
              <Field label="Date">
                <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Note (optional)">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Context…" />
              </Field>
              <Button variant="primary" icon="Plus" onClick={log}>Log</Button>
            </div>
          </Card>

          <Card>
            <CardHeader title="Entries" icon="List" />
            <div className="px-5 pb-5 pt-4">
              {allEntries.length === 0 ? (
                <EmptyState icon="Inbox" title="No entries yet" description={`Log a ${metric.label.toLowerCase()} measurement to populate the chart.`} />
              ) : (
                <div className="scroll-area max-h-80 space-y-1.5 overflow-y-auto">
                  {allEntries.map((e, i) => {
                    const isPR = best != null && e.value === best
                    return (
                      <div key={e.id} className="flex items-center gap-3 rounded-lg border border-line bg-ink-800/40 px-3.5 py-2.5">
                        <span className="stat-value w-16 text-sm text-white">{e.value} <span className="text-[10px] text-muted">{metric.unit}</span></span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs text-muted">{formatDate(e.date)}</div>
                          {e.note && <div className="truncate text-[11px] text-muted-soft">{e.note}</div>}
                        </div>
                        {isPR && i >= 0 && <Badge tone="lime"><Icons.Medal size={10} /> Best</Badge>}
                        <button onClick={() => { deleteMetricEntry(e.id); toast.info('Entry deleted') }} className="rounded-md p-1.5 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring">
                          <Icons.Trash2 size={14} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

function Mini({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-xl border border-line bg-ink-800/60 py-2.5 text-center">
      <div className="stat-value text-lg text-white">{value}{unit && value !== '—' ? <span className="ml-0.5 text-[10px] text-muted">{unit}</span> : ''}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
    </div>
  )
}