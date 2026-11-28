'use client'

import { Link } from '@/components/router'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, Badge, PageHeader, LevelPill, ProgressBar } from '@/components/ui'
import { formatShortDate } from '@/lib/utils'

export default function SkillsLab() {
  const skills = useStore((s) => s.skills)

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Skills Lab"
        subtitle="Develop advanced calisthenics skills through structured progressions"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {skills.map((sk) => {
          const Icon = (Icons[sk.icon as keyof typeof Icons] as React.ElementType) ?? Icons.Sparkles
          const progIndex = sk.progressions.findIndex((p) => p.id === sk.currentProgressionId)
          const current = sk.progressions[progIndex]
          const next = sk.progressions[progIndex + 1]
          return (
            <Link key={sk.id} to={`/skills/${sk.id}`}>
              <Card hover className="flex h-full flex-col p-5">
                <div className="flex items-start justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-lime/12 text-lime">
                    <Icon size={20} />
                  </span>
                  <LevelPill level={sk.level} />
                </div>
                <h3 className="mt-3 text-base font-semibold text-white">{sk.name}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-muted">{sk.description}</p>

                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted">Progression</span>
                    <span className="font-medium text-white">{progIndex + 1}/{sk.progressions.length}</span>
                  </div>
                  <ProgressBar value={progIndex + 1} max={sk.progressions.length} />
                  <div className="flex items-center gap-1.5 text-[11px] text-lime">
                    <Icons.Crosshair size={12} /> {current?.name ?? '—'}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[11px]">
                  <div className="text-muted">
                    {sk.bestHoldSeconds ? <span>Best {sk.bestHoldSeconds}s</span> : sk.bestReps ? <span>Best {sk.bestReps} reps</span> : <span>No PR yet</span>}
                  </div>
                  <div className="text-muted-soft">
                    {sk.history[0] ? `Updated ${formatShortDate(sk.history[0].date)}` : 'Not started'}
                  </div>
                </div>

                {next && (
                  <div className="mt-2 flex items-center gap-1 text-[11px] text-muted-soft">
                    <Icons.ArrowRight size={11} /> Next: {next.name}
                  </div>
                )}
                {sk.level === 'Foundation' && progIndex === 0 && (
                  <Badge tone="muted" className="mt-3 self-start">Level editable — set to your real level</Badge>
                )}
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}