'use client'

import { useState } from 'react'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, Badge, Input, PageHeader, ProgressBar } from '@/components/ui'
import { toast } from '@/components/Toast'
import { formatDate, todayISO } from '@/lib/utils'

const PHASES = [
  { key: 'Year 1', title: 'Year 1 — Foundation Athlete', desc: 'Build the base: first muscle-up, handstand, tuck planche & front lever.', icon: 'Sprout' as const },
  { key: 'Year 2', title: 'Year 2 — Intermediate & Advanced', desc: 'Straddle progressions, back lever, human flag, deeper strength.', icon: 'TrendingUp' as const },
  { key: 'Year 3', title: 'Year 3 — Advanced & Academy Prep', desc: 'One-arm work, freestyle performance, begin coaching.', icon: 'Flame' as const },
  { key: 'Years 4–6+', title: 'Years 4–6+ — Professional & Academy', desc: 'Professional-level development and academy expansion.', icon: 'Crown' as const },
]

export default function Roadmap() {
  const milestones = useStore((s) => s.milestones)
  const updateMilestone = useStore((s) => s.updateMilestone)
  const [editing, setEditing] = useState<string | null>(null)

  const achieved = milestones.filter((m) => m.achieved).length

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="Long-Term Roadmap" subtitle="Your multi-year athlete journey. Timeframes are guidance, not promises — mark milestones as you truly hit them." />

      <Card className="p-5">
        <div className="flex items-center gap-4">
          <Icons.Trophy className="text-lime" size={28} />
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Milestones achieved</span>
              <span className="font-mono text-sm text-lime">{achieved} / {milestones.length}</span>
            </div>
            <ProgressBar value={achieved} max={milestones.length} className="mt-2" />
          </div>
        </div>
      </Card>

      <div className="relative space-y-6 before:absolute before:left-[19px] before:top-2 before:h-[calc(100%-1rem)] before:w-px before:bg-line sm:before:left-[23px]">
        {PHASES.map((phase) => {
          const items = milestones.filter((m) => m.phase === phase.key)
          const Icon = Icons[phase.icon] as React.ElementType
          const phaseDone = items.filter((m) => m.achieved).length
          return (
            <div key={phase.key} className="relative pl-12 sm:pl-14">
              <span className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-ink-700 text-lime sm:h-12 sm:w-12">
                <Icon size={20} />
              </span>
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-white">{phase.title}</h3>
                    <p className="mt-0.5 text-xs text-muted">{phase.desc}</p>
                  </div>
                  <Badge tone={phaseDone === items.length && items.length ? 'lime' : 'muted'}>{phaseDone}/{items.length} done</Badge>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {items.map((m) => (
                    <div key={m.id} className={`rounded-xl border p-3 transition ${m.achieved ? 'border-lime/30 bg-lime/5' : 'border-line bg-ink-800/40'}`}>
                      <div className="flex items-start gap-2.5">
                        <button
                          onClick={() => { updateMilestone(m.id, { achieved: !m.achieved, date: !m.achieved ? todayISO() : undefined }); if (!m.achieved) toast.success(`Milestone unlocked: ${m.title}`) }}
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition focus-ring ${m.achieved ? 'bg-lime text-ink-900' : 'border border-line-strong text-transparent hover:border-lime/50'}`}
                        >
                          <Icons.Check size={14} />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className={`text-sm font-medium ${m.achieved ? 'text-white' : 'text-muted'}`}>{m.title}</div>
                          {m.achieved && (
                            editing === m.id ? (
                              <Input type="date" value={m.date ?? todayISO()} max={todayISO()} onChange={(e) => updateMilestone(m.id, { date: e.target.value })} onBlur={() => setEditing(null)} className="mt-1 h-7 text-xs" autoFocus />
                            ) : (
                              <button onClick={() => setEditing(m.id)} className="mt-0.5 text-[11px] text-lime hover:underline">
                                {m.date ? `Achieved ${formatDate(m.date)}` : 'Set date'}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )
        })}
      </div>
    </div>
  )
}