'use client'

import { useState } from 'react'
import { Link, useParams } from '@/components/router'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, CardHeader, Button, Badge, Input, Select, Field, Textarea, LevelPill, EmptyState } from '@/components/ui'
import { AreaTrend } from '@/components/charts'
import { toast } from '@/components/Toast'
import { SKILL_LEVELS } from '@/store/types'
import { formatDate, formatShortDate, todayISO } from '@/lib/utils'

export default function SkillDetail() {
  const { id } = useParams()
  const skill = useStore((s) => s.skills.find((sk) => sk.id === id))
  const { updateSkill, addSkillEntry, deleteSkillEntry } = useStore()

  const [holdSeconds, setHoldSeconds] = useState('')
  const [reps, setReps] = useState('')
  const [note, setNote] = useState('')
  const [confirmProg, setConfirmProg] = useState<string | null>(null)

  if (!skill) {
    return (
      <div className="animate-fade-in">
        <EmptyState icon="SearchX" title="Skill not found" action={<Link to="/skills"><Button variant="outline">Back to Skills Lab</Button></Link>} />
      </div>
    )
  }

  const Icon = (Icons[skill.icon as keyof typeof Icons] as React.ElementType) ?? Icons.Sparkles
  const progIndex = skill.progressions.findIndex((p) => p.id === skill.currentProgressionId)

  const chartData = [...skill.history]
    .filter((h) => h.holdSeconds || h.reps)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((h) => ({ label: formatShortDate(h.date), value: h.holdSeconds ?? h.reps ?? 0 }))

  const logEntry = () => {
    const h = holdSeconds ? Number(holdSeconds) : undefined
    const r = reps ? Number(reps) : undefined
    if (!h && !r) return toast.error('Enter a hold or rep count')
    addSkillEntry(skill.id, {
      date: todayISO(),
      progressionId: skill.currentProgressionId,
      holdSeconds: h,
      reps: r,
      note: note.trim() || undefined,
    })
    setHoldSeconds(''); setReps(''); setNote('')
    toast.success('Progress logged')
  }

  const selectProgression = (pid: string) => {
    const newIdx = skill.progressions.findIndex((p) => p.id === pid)
    // Confirm before advancing to a harder progression (safety)
    if (newIdx > progIndex && skill.cautions) {
      setConfirmProg(pid)
    } else {
      updateSkill(skill.id, { currentProgressionId: pid })
    }
  }

  return (
    <div className="animate-fade-in space-y-6">
      <Link to="/skills" className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-white">
        <Icons.ChevronLeft size={14} /> Skills Lab
      </Link>

      {/* Header */}
      <Card className="relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lime/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-lime/12 text-lime">
              <Icon size={26} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-white">{skill.name}</h1>
                <Badge tone="muted">{skill.category}</Badge>
              </div>
              <p className="mt-1 max-w-lg text-sm text-muted">{skill.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {skill.bestHoldSeconds ? <Stat label="Best hold" value={`${skill.bestHoldSeconds}s`} /> : null}
            {skill.bestReps ? <Stat label="Best reps" value={`${skill.bestReps}`} /> : null}
          </div>
        </div>
      </Card>

      {skill.cautions && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 text-xs text-amber-200/90">
          <Icons.ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-400" />
          <span><span className="font-semibold">Safety:</span> {skill.cautions}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Progression ladder */}
        <Card className="lg:col-span-2">
          <CardHeader title="Progression ladder" icon="ListOrdered" subtitle="Tap a step to set it as your current focus" />
          <div className="space-y-1.5 px-5 pb-5 pt-4">
            {skill.progressions.map((p, i) => {
              const isCurrent = p.id === skill.currentProgressionId
              const isPast = i < progIndex
              return (
                <button
                  key={p.id}
                  onClick={() => selectProgression(p.id)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition focus-ring ${
                    isCurrent ? 'border-lime/40 bg-lime/5' : 'border-line bg-ink-800/40 hover:bg-ink-600'
                  }`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${
                    isPast ? 'bg-lime/15 text-lime' : isCurrent ? 'bg-lime text-ink-900' : 'bg-ink-500 text-muted'
                  }`}>
                    {isPast ? <Icons.Check size={14} /> : i + 1}
                  </span>
                  <span className={`flex-1 text-sm ${isCurrent ? 'font-semibold text-white' : 'text-muted'}`}>{p.name}</span>
                  {isCurrent && <Badge tone="lime">Current</Badge>}
                </button>
              )
            })}
          </div>
        </Card>

        {/* Level + log */}
        <div className="space-y-6">
          <Card>
            <CardHeader title="Your level" icon="Gauge" />
            <div className="px-5 pb-5 pt-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm text-muted">Current</span>
                <LevelPill level={skill.level} />
              </div>
              <Field label="Set level (based on real progress)">
                <Select value={skill.level} onChange={(e) => updateSkill(skill.id, { level: e.target.value as typeof skill.level })}>
                  {SKILL_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                </Select>
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader title="Log progress" icon="PlusCircle" />
            <div className="space-y-3 px-5 pb-5 pt-4">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Hold (s)">
                  <Input type="number" min={0} value={holdSeconds} onChange={(e) => setHoldSeconds(e.target.value)} placeholder="e.g. 12" />
                </Field>
                <Field label="Reps">
                  <Input type="number" min={0} value={reps} onChange={(e) => setReps(e.target.value)} placeholder="e.g. 5" />
                </Field>
              </div>
              <Field label="Note">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="How it felt…" />
              </Field>
              <Button variant="primary" icon="Check" className="w-full" onClick={logEntry}>Save entry</Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Chart + history */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Progress over time" icon="LineChart" />
          <div className="px-3 pb-4 pt-2">
            <AreaTrend data={chartData} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Training history" icon="History" />
          <div className="px-5 pb-5 pt-4">
            {skill.history.length === 0 ? (
              <EmptyState icon="History" title="No entries yet" description="Log a hold or rep count to start building your history." />
            ) : (
              <div className="scroll-area max-h-72 space-y-2 overflow-y-auto">
                {skill.history.map((h) => {
                  const prog = skill.progressions.find((p) => p.id === h.progressionId)
                  return (
                    <div key={h.id} className="flex items-center gap-3 rounded-xl border border-line bg-ink-800/40 px-3.5 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-sm text-white">
                          <span className="font-mono font-semibold text-lime">
                            {h.holdSeconds ? `${h.holdSeconds}s` : ''}{h.holdSeconds && h.reps ? ' · ' : ''}{h.reps ? `${h.reps} reps` : ''}
                          </span>
                          <span className="truncate text-xs text-muted">{prog?.name}</span>
                        </div>
                        <div className="text-[11px] text-muted-soft">{formatDate(h.date)}{h.note ? ` — ${h.note}` : ''}</div>
                      </div>
                      <button onClick={() => deleteSkillEntry(skill.id, h.id)} className="rounded-md p-1.5 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring">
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

      {/* Notes */}
      <Card>
        <CardHeader title="Personal notes" icon="StickyNote" />
        <div className="px-5 pb-5 pt-4">
          <Textarea
            value={skill.notes}
            onChange={(e) => updateSkill(skill.id, { notes: e.target.value })}
            placeholder="Cues, mobility needs, video links, coaching feedback…"
            className="min-h-[100px]"
          />
        </div>
      </Card>

      {/* Confirm harder progression */}
      {confirmProg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setConfirmProg(null)} />
          <Card className="relative z-10 w-full max-w-sm p-5">
            <div className="mb-3 flex items-center gap-2 text-amber-300">
              <Icons.ShieldAlert size={18} /> <span className="font-semibold">Advance progression?</span>
            </div>
            <p className="text-sm text-muted">{skill.cautions}</p>
            <p className="mt-2 text-sm text-white">Only advance when your current step is solid. Confirm you're ready.</p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmProg(null)}>Cancel</Button>
              <Button variant="primary" onClick={() => { updateSkill(skill.id, { currentProgressionId: confirmProg }); setConfirmProg(null); toast.success('Progression updated') }}>
                I'm ready
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-ink-800/60 px-4 py-2.5 text-center">
      <div className="stat-value text-lg text-white">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
    </div>
  )
}