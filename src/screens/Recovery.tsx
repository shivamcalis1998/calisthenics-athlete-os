'use client'

import { useMemo, useState } from 'react'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, CardHeader, Button, Input, Textarea, Field, PageHeader, EmptyState, StatCard } from '@/components/ui'
import { MultiLine } from '@/components/charts'
import { toast } from '@/components/Toast'
import { avg, formatDate, formatShortDate, round, todayISO } from '@/lib/utils'
import type { RecoveryEntry } from '@/store/types'

const SCALE_FIELDS: { key: keyof RecoveryEntry; label: string; low: string; high: string; invert?: boolean }[] = [
  { key: 'sleepQuality', label: 'Sleep quality', low: 'Poor', high: 'Excellent' },
  { key: 'soreness', label: 'Muscle soreness', low: 'None', high: 'Severe', invert: true },
  { key: 'fatigue', label: 'Fatigue', low: 'Fresh', high: 'Exhausted', invert: true },
  { key: 'jointPain', label: 'Joint discomfort', low: 'None', high: 'Severe', invert: true },
  { key: 'mood', label: 'Mood', low: 'Low', high: 'Great' },
  { key: 'readiness', label: 'Training readiness', low: 'Not ready', high: 'Fully ready' },
]

export default function Recovery() {
  const recovery = useStore((s) => s.recovery)
  const { addRecovery, deleteRecovery } = useStore()
  const [date, setDate] = useState(todayISO())
  const [sleepHours, setSleepHours] = useState('7.5')
  const [scales, setScales] = useState<Record<string, number>>({
    sleepQuality: 3, soreness: 2, fatigue: 2, jointPain: 1, mood: 3, readiness: 3,
  })
  const [note, setNote] = useState('')

  const sorted = [...recovery].sort((a, b) => b.date.localeCompare(a.date))

  const chartData = [...recovery]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30)
    .map((r) => ({ label: formatShortDate(r.date), readiness: r.readiness, fatigue: r.fatigue, sleep: round(r.sleepHours, 1) }))

  const weekAvg = useMemo(() => {
    const last7 = sorted.slice(0, 7)
    if (!last7.length) return null
    return {
      readiness: round(avg(last7.map((r) => r.readiness)), 1),
      sleep: round(avg(last7.map((r) => r.sleepHours)), 1),
      fatigue: round(avg(last7.map((r) => r.fatigue)), 1),
      soreness: round(avg(last7.map((r) => r.soreness)), 1),
    }
  }, [sorted])

  // Caution: persistent high pain/fatigue over recent entries
  const caution = useMemo(() => {
    const last3 = sorted.slice(0, 3)
    if (last3.length < 3) return null
    const highPain = last3.every((r) => r.jointPain >= 4)
    const highFatigue = last3.every((r) => r.fatigue >= 4)
    if (highPain) return 'You have reported persistent joint discomfort for several days. Consider reducing load and seeking advice from a qualified physiotherapist or doctor.'
    if (highFatigue) return 'Your fatigue has been consistently high. Prioritise sleep, nutrition and consider a deload. Persistent fatigue warrants professional advice.'
    return null
  }, [sorted])

  const submit = () => {
    addRecovery({
      date,
      sleepHours: Number(sleepHours) || 0,
      sleepQuality: scales.sleepQuality,
      soreness: scales.soreness,
      fatigue: scales.fatigue,
      jointPain: scales.jointPain,
      mood: scales.mood,
      readiness: scales.readiness,
      note: note.trim() || undefined,
    })
    setNote('')
    toast.success('Recovery logged')
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="Recovery" subtitle="Recovery drives adaptation. Log daily readiness to spot overtraining early." />

      {caution && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-200/90">
          <Icons.ShieldAlert size={18} className="mt-0.5 shrink-0 text-red-400" />
          <div><span className="font-semibold text-red-300">Caution:</span> {caution}</div>
        </div>
      )}

      {weekAvg && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Avg readiness" value={weekAvg.readiness} unit="/5" icon="BatteryCharging" />
          <StatCard label="Avg sleep" value={weekAvg.sleep} unit="h" icon="Moon" />
          <StatCard label="Avg fatigue" value={weekAvg.fatigue} unit="/5" icon="BatteryLow" />
          <StatCard label="Avg soreness" value={weekAvg.soreness} unit="/5" icon="Activity" />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader title="Log today" icon="PlusCircle" subtitle="One entry per day (replaces existing)" />
          <div className="space-y-4 px-5 pb-5 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date"><Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label="Sleep (hours)"><Input type="number" step="0.5" value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} /></Field>
            </div>
            {SCALE_FIELDS.map((f) => (
              <div key={f.key as string}>
                <div className="mb-1 flex items-center justify-between">
                  <span className="label">{f.label}</span>
                  <span className="font-mono text-sm text-lime">{scales[f.key as string]}/5</span>
                </div>
                <input
                  type="range" min={1} max={5} value={scales[f.key as string]}
                  onChange={(e) => setScales({ ...scales, [f.key as string]: Number(e.target.value) })}
                  className="w-full accent-lime"
                />
                <div className="flex justify-between text-[10px] text-muted-soft"><span>{f.low}</span><span>{f.high}</span></div>
              </div>
            ))}
            <Field label="Note"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Stress, niggles, context…" /></Field>
            <Button variant="primary" icon="Check" className="w-full" onClick={submit}>Save recovery</Button>
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Weekly trends" icon="LineChart" subtitle="Readiness, fatigue & sleep" />
            <div className="px-3 pb-4 pt-2">
              <MultiLine data={chartData} series={[{ key: 'readiness', name: 'Readiness', color: '#80F02A' }, { key: 'fatigue', name: 'Fatigue', color: '#f0a84b' }, { key: 'sleep', name: 'Sleep (h)', color: '#3B8CF5' }]} />
            </div>
          </Card>

          <Card>
            <CardHeader title="History" icon="History" />
            <div className="px-5 pb-5 pt-4">
              {sorted.length === 0 ? (
                <EmptyState icon="HeartPulse" title="No recovery logged" description="Your daily entries will build a readiness trend here." />
              ) : (
                <div className="scroll-area max-h-64 space-y-2 overflow-y-auto">
                  {sorted.map((r) => (
                    <div key={r.id} className="flex items-center gap-3 rounded-xl border border-line bg-ink-800/40 px-3.5 py-2.5">
                      <span className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold ${r.readiness >= 4 ? 'bg-lime/12 text-lime' : r.readiness >= 3 ? 'bg-amber-500/12 text-amber-300' : 'bg-red-500/12 text-red-300'}`}>{r.readiness}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-white">{formatDate(r.date)} · {r.sleepHours}h sleep</div>
                        <div className="text-[11px] text-muted">Fatigue {r.fatigue} · Soreness {r.soreness} · Mood {r.mood}{r.note ? ` · ${r.note}` : ''}</div>
                      </div>
                      <button onClick={() => deleteRecovery(r.id)} className="rounded-md p-1.5 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring"><Icons.Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-ink-800/40 p-3 text-[11px] text-muted-soft">
        <Icons.Info size={14} className="mt-0.5 shrink-0" />
        This tool supports self-monitoring only. It does not diagnose. For persistent pain or injury, consult a qualified medical professional.
      </div>
    </div>
  )
}