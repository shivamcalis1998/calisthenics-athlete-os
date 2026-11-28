'use client'

import { Link, useNavigate } from '@/components/router'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, CardHeader, Button, Badge, PageHeader, EmptyState } from '@/components/ui'
import { getDayPlan, todayKey } from '@/lib/selectors'

export default function TodayWorkout() {
  const state = useStore()
  const navigate = useNavigate()
  const tKey = todayKey()
  const day = getDayPlan(state, tKey)
  const active = state.activeSession
  const startSession = useStore((s) => s.startSession)

  const begin = () => {
    startSession(tKey)
    navigate('/session')
  }

  if (!day || day.isRest) {
    return (
      <div className="animate-fade-in">
        <PageHeader title="Today's Workout" subtitle="Rest day" />
        <Card className="py-6">
          <EmptyState
            icon="Moon"
            title="Rest day — no workout scheduled"
            description="Recovery is where adaptation happens. Log your recovery and plan tomorrow's session."
            action={
              <div className="flex gap-2">
                <Button variant="primary" icon="HeartPulse" onClick={() => navigate('/recovery')}>Log recovery</Button>
                <Button variant="outline" icon="ClipboardList" onClick={() => navigate('/plan')}>View plan</Button>
              </div>
            }
          />
        </Card>
      </div>
    )
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Today's Workout"
        subtitle={day.focus}
        action={
          <Link to="/history">
            <Button variant="outline" icon="History">History</Button>
          </Link>
        }
      />

      {active && active.dayKey === tKey && (
        <Card className="border-lime/30 bg-lime/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime/15 text-lime animate-pulse-ring">
                <Icons.Radio size={18} />
              </span>
              <div>
                <div className="text-sm font-semibold text-white">Workout in progress</div>
                <div className="text-xs text-muted">Resume where you left off</div>
              </div>
            </div>
            <Button variant="primary" icon="Play" onClick={() => navigate('/session')}>Resume</Button>
          </div>
        </Card>
      )}

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lime/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Badge tone="lime">{day.label}</Badge>
            <h2 className="mt-2 text-2xl font-bold text-white">{day.title}</h2>
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <Fact icon="Clock" label={`~${state.profile.sessionMinutes} min`} />
              <Fact icon="Dumbbell" label={`${day.exercises.length} exercises`} />
              <Fact icon="Layers" label={`${day.exercises.reduce((a, e) => a + e.sets, 0)} sets`} />
            </div>
          </div>
          {!active && (
            <Button variant="primary" size="lg" icon="Play" onClick={begin}>Start workout</Button>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Session preview" icon="ListChecks" subtitle="One exercise at a time in the trainer" />
        <div className="space-y-2 px-5 pb-5 pt-4">
          {day.exercises.map((ex, i) => (
            <div key={ex.id} className="flex items-center gap-3 rounded-xl border border-line bg-ink-800/40 px-3.5 py-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ink-500 text-[11px] font-bold text-muted">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-white">{ex.name}</span>
                  {ex.skillTag && <Badge tone="muted">{ex.skillTag}</Badge>}
                </div>
                <div className="text-[11px] text-muted">
                  <span className="font-mono text-lime">
                    {ex.metric === 'reps' ? `${ex.sets} × ${ex.reps}` : ex.metric === 'hold' ? `${ex.sets} × ${ex.holdSeconds}s` : ex.notes}
                  </span>
                  {' · '}rest {ex.restSeconds}s
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function Fact({ icon, label }: { icon: keyof typeof Icons; label: string }) {
  const Icon = Icons[icon] as React.ElementType
  return (
    <span className="inline-flex items-center gap-1.5 text-muted">
      <Icon size={15} className="text-lime" /> {label}
    </span>
  )
}