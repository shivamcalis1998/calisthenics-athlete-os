'use client'

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@/components/router'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Button, Badge, Modal, Textarea, EmptyState, Card } from '@/components/ui'
import { toast } from '@/components/Toast'
import { useCountdown, useStopwatch } from '@/lib/useTimer'
import { cn, formatClock, formatDuration, parseTargetLow } from '@/lib/utils'
import type { LoggedExercise, WorkoutLog } from '@/store/types'

export default function WorkoutSession() {
  const navigate = useNavigate()
  const session = useStore((s) => s.activeSession)
  const plan = useStore((s) => s.plan)
  const {
    setSessionIndex,
    updateSessionSet,
    addSessionSet,
    removeSessionSet,
    setExerciseNotes,
    skipExercise,
    cancelSession,
    finishSession,
  } = useStore()

  const [showFinish, setShowFinish] = useState(false)
  const [showQuit, setShowQuit] = useState(false)
  const [finishNotes, setFinishNotes] = useState('')
  const [summary, setSummary] = useState<WorkoutLog | null>(null)
  const elapsed = useStopwatch(session?.startedAt)
  const timer = useCountdown()

  useEffect(() => {
    if (!session && !summary) navigate('/today', { replace: true })
  }, [session, summary, navigate])

  const dayExercises = useMemo(
    () => plan.find((d) => d.key === session?.dayKey)?.exercises ?? [],
    [plan, session?.dayKey],
  )

  if (summary) return <SessionSummary log={summary} />
  if (!session) return null

  const idx = session.currentIndex
  const exercise = session.exercises[idx]
  const planEx = dayExercises.find((e) => e.id === exercise?.exerciseId)
  const restSeconds = planEx?.restSeconds ?? 90
  const completedCount = session.exercises.filter((e) => e.sets.every((s) => s.done) || e.skipped).length

  const goTo = (i: number) => {
    timer.reset()
    setSessionIndex(Math.max(0, Math.min(session.exercises.length - 1, i)))
  }

  const doFinish = () => {
    const log = finishSession(finishNotes.trim() || undefined)
    if (log) {
      setSummary(log)
      toast.success('Workout saved')
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-ink-900">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-ink-900/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <button onClick={() => setShowQuit(true)} className="rounded-lg p-2 text-muted hover:bg-ink-600 hover:text-white focus-ring">
            <Icons.ChevronLeft size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-white">{session.title}</div>
            <div className="flex items-center gap-2 text-[11px] text-muted">
              <Icons.Clock size={11} /> <span className="font-mono">{formatClock(elapsed)}</span>
              <span>· Exercise {idx + 1}/{session.exercises.length}</span>
            </div>
          </div>
          <Button size="sm" variant="primary" icon="Flag" onClick={() => setShowFinish(true)}>Finish</Button>
        </div>
        {/* Progress bar */}
        <div className="h-1 w-full bg-ink-700">
          <div className="h-full bg-lime transition-all" style={{ width: `${(completedCount / session.exercises.length) * 100}%` }} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {exercise ? (
          <ExercisePanel
            key={exercise.exerciseId}
            exercise={exercise}
            idx={idx}
            restSeconds={restSeconds}
            onSet={(si, patch) => updateSessionSet(idx, si, patch)}
            onAddSet={() => addSessionSet(idx)}
            onRemoveSet={(si) => removeSessionSet(idx, si)}
            onNotes={(n) => setExerciseNotes(idx, n)}
            onSkip={() => { skipExercise(idx); toast.info(exercise.skipped ? 'Exercise un-skipped' : 'Exercise skipped') }}
            timer={timer}
          />
        ) : (
          <EmptyState icon="Check" title="No exercises" />
        )}
      </main>

      {/* Bottom nav */}
      <footer className="sticky bottom-0 z-30 border-t border-line bg-ink-900/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
          <Button variant="outline" icon="ChevronLeft" disabled={idx === 0} onClick={() => goTo(idx - 1)} className="flex-1">
            Prev
          </Button>
          <Button variant="secondary" onClick={() => timer.start(restSeconds)} icon="Timer" className="flex-1">
            Rest {restSeconds}s
          </Button>
          {idx < session.exercises.length - 1 ? (
            <Button variant="primary" onClick={() => goTo(idx + 1)} className="flex-1">
              Next <Icons.ChevronRight size={16} />
            </Button>
          ) : (
            <Button variant="primary" icon="Flag" onClick={() => setShowFinish(true)} className="flex-1">
              Finish
            </Button>
          )}
        </div>
      </footer>

      {/* Floating rest timer */}
      {(timer.running || timer.remaining > 0) && <FloatingTimer timer={timer} />}

      {/* Finish modal */}
      <Modal
        open={showFinish}
        onClose={() => setShowFinish(false)}
        title="Finish workout"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowFinish(false)}>Keep going</Button>
            <Button variant="primary" icon="Save" onClick={doFinish}>Save workout</Button>
          </>
        }
      >
        <p className="text-sm text-muted">Great work. Add any notes about how the session felt.</p>
        <div className="my-3 grid grid-cols-3 gap-2 text-center">
          <SummaryStat label="Duration" value={formatDuration(elapsed)} />
          <SummaryStat label="Exercises" value={`${session.exercises.filter((e) => !e.skipped).length}`} />
          <SummaryStat label="Sets done" value={`${session.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0)}`} />
        </div>
        <Textarea value={finishNotes} onChange={(e) => setFinishNotes(e.target.value)} placeholder="Energy, technique, what to progress next time…" />
      </Modal>

      {/* Quit modal */}
      <Modal
        open={showQuit}
        onClose={() => setShowQuit(false)}
        title="Leave workout?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowQuit(false)}>Stay</Button>
            <Button variant="danger" icon="X" onClick={() => { cancelSession(); navigate('/today') }}>Discard session</Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Your progress in this session will be discarded. To keep it, use <span className="font-semibold text-white">Finish</span> instead.
        </p>
      </Modal>
    </div>
  )
}

// ---------------------------------------------------------------------------
function ExercisePanel({
  exercise,
  idx,
  restSeconds,
  onSet,
  onAddSet,
  onRemoveSet,
  onNotes,
  onSkip,
  timer,
}: {
  exercise: LoggedExercise
  idx: number
  restSeconds: number
  onSet: (si: number, patch: Partial<LoggedExercise['sets'][number]>) => void
  onAddSet: () => void
  onRemoveSet: (si: number) => void
  onNotes: (n: string) => void
  onSkip: () => void
  timer: ReturnType<typeof useCountdown>
}) {
  const isHold = exercise.metric === 'hold' || exercise.metric === 'duration'
  const target = isHold ? exercise.targetHold : exercise.targetReps
  const doneSets = exercise.sets.filter((s) => s.done).length

  const completeSet = (si: number) => {
    const set = exercise.sets[si]
    // prefill with target low if empty
    if (!set.done) {
      if (!isHold && set.reps == null) onSet(si, { reps: parseTargetLow(target) || 0, done: true })
      else if (isHold && set.holdSeconds == null) onSet(si, { holdSeconds: parseTargetLow(target) || 0, done: true })
      else onSet(si, { done: true })
      timer.start(restSeconds)
    } else {
      onSet(si, { done: false })
    }
  }

  return (
    <div className={cn('animate-fade-in', exercise.skipped && 'opacity-60')}>
      <div className="mb-1 flex items-center gap-2">
        <Badge tone="muted">Exercise {idx + 1}</Badge>
        {exercise.skipped && <Badge tone="amber">Skipped</Badge>}
      </div>
      <h1 className="text-2xl font-bold text-white sm:text-3xl">{exercise.name}</h1>
      <p className="mt-1 text-sm text-muted">
        Target: <span className="font-mono text-lime">{exercise.sets.length} × {target ?? '—'}{isHold ? 's' : ' reps'}</span>
      </p>

      {/* Sets */}
      <div className="mt-6 space-y-2">
        <div className="grid grid-cols-[2rem_1fr_1fr_1fr_2.5rem] items-center gap-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
          <span>Set</span>
          <span>{isHold ? 'Hold (s)' : 'Reps'}</span>
          <span>Weight</span>
          <span>RPE</span>
          <span />
        </div>
        {exercise.sets.map((set, si) => (
          <div
            key={si}
            className={cn(
              'grid grid-cols-[2rem_1fr_1fr_1fr_2.5rem] items-center gap-2 rounded-xl border p-2 transition',
              set.done ? 'border-lime/30 bg-lime/5' : 'border-line bg-ink-800/40',
            )}
          >
            <button
              onClick={() => completeSet(si)}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold transition focus-ring',
                set.done ? 'bg-lime text-ink-900' : 'bg-ink-500 text-muted hover:bg-ink-400',
              )}
              title="Mark set done"
            >
              {set.done ? <Icons.Check size={16} /> : si + 1}
            </button>
            <NumInput value={isHold ? set.holdSeconds : set.reps} onChange={(v) => onSet(si, isHold ? { holdSeconds: v } : { reps: v })} placeholder={String(parseTargetLow(target) || 0)} />
            <NumInput value={set.weightKg} onChange={(v) => onSet(si, { weightKg: v })} placeholder="0" suffix="kg" />
            <NumInput value={set.rpe} onChange={(v) => onSet(si, { rpe: v })} placeholder="–" max={10} />
            <button onClick={() => onRemoveSet(si)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring" title="Remove set">
              <Icons.X size={15} />
            </button>
          </div>
        ))}
        <button
          onClick={onAddSet}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-2.5 text-xs font-semibold text-muted transition hover:border-lime/40 hover:text-lime focus-ring"
        >
          <Icons.Plus size={14} /> Add a set
        </button>
      </div>

      <div className="mt-3 text-xs text-muted">
        {doneSets} of {exercise.sets.length} sets completed
      </div>

      {/* Quick rest */}
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="secondary" icon="Timer" onClick={() => timer.start(restSeconds)}>Start {restSeconds}s rest</Button>
        {[60, 90, 120].map((s) => (
          <Button key={s} variant="outline" size="sm" onClick={() => timer.start(s)}>{s}s</Button>
        ))}
        <Button variant="ghost" size="sm" icon={exercise.skipped ? 'RotateCcw' : 'SkipForward'} onClick={onSkip}>
          {exercise.skipped ? 'Un-skip' : 'Skip exercise'}
        </Button>
      </div>

      {/* Notes */}
      <div className="mt-6">
        <label className="label mb-1.5 block">Notes</label>
        <Textarea value={exercise.notes ?? ''} onChange={(e) => onNotes(e.target.value)} placeholder="How did it feel? Technique cues, difficulty…" />
      </div>
    </div>
  )
}

function NumInput({
  value,
  onChange,
  placeholder,
  suffix,
  max,
}: {
  value?: number
  onChange: (v: number | undefined) => void
  placeholder?: string
  suffix?: string
  max?: number
}) {
  return (
    <div className="relative">
      <input
        type="number"
        inputMode="decimal"
        min={0}
        max={max}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
        placeholder={placeholder}
        className="h-9 w-full rounded-lg border border-line bg-ink-800 px-2.5 text-center font-mono text-sm text-white placeholder:text-muted-soft focus-ring"
      />
      {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-soft">{suffix}</span>}
    </div>
  )
}

function FloatingTimer({ timer }: { timer: ReturnType<typeof useCountdown> }) {
  const pct = timer.total ? (timer.remaining / timer.total) * 100 : 0
  return (
    <div className="fixed bottom-20 left-1/2 z-40 w-[min(92%,22rem)] -translate-x-1/2 rounded-2xl border border-lime/30 bg-ink-700/95 p-3 shadow-card backdrop-blur-md animate-fade-in">
      <div className="flex items-center gap-3">
        <div className="relative flex h-12 w-12 items-center justify-center">
          <svg className="absolute -rotate-90" width={48} height={48}>
            <circle cx={24} cy={24} r={20} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={4} />
            <circle cx={24} cy={24} r={20} fill="none" stroke="#80F02A" strokeWidth={4} strokeLinecap="round" strokeDasharray={2 * Math.PI * 20} strokeDashoffset={2 * Math.PI * 20 * (1 - pct / 100)} style={{ transition: 'stroke-dashoffset 0.25s linear' }} />
          </svg>
          <Icons.Timer size={16} className="text-lime" />
        </div>
        <div className="flex-1">
          <div className="stat-value text-2xl text-white">{formatClock(timer.remaining)}</div>
          <div className="text-[10px] uppercase tracking-wide text-muted">Rest remaining</div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => timer.adjust(-15)} className="rounded-lg bg-ink-500 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-ink-400 focus-ring">−15</button>
          <button onClick={() => timer.adjust(15)} className="rounded-lg bg-ink-500 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-ink-400 focus-ring">+15</button>
          {timer.running ? (
            <button onClick={timer.pause} className="rounded-lg bg-ink-500 p-2 text-white hover:bg-ink-400 focus-ring"><Icons.Pause size={15} /></button>
          ) : (
            <button onClick={timer.resume} className="rounded-lg bg-lime p-2 text-ink-900 focus-ring"><Icons.Play size={15} /></button>
          )}
          <button onClick={timer.reset} className="rounded-lg bg-ink-500 p-2 text-white hover:bg-ink-400 focus-ring"><Icons.X size={15} /></button>
        </div>
      </div>
    </div>
  )
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-ink-800/60 py-2">
      <div className="stat-value text-base text-white">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function SessionSummary({ log }: { log: WorkoutLog }) {
  const navigate = useNavigate()
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ink-900 px-4 py-10">
      <div className="w-full max-w-md animate-fade-in">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-lime/15 text-lime">
            <Icons.Trophy size={30} />
          </div>
          <h1 className="text-2xl font-bold text-white">Workout complete</h1>
          <p className="mt-1 text-sm text-muted">{log.title}</p>
        </div>

        <Card className="p-5">
          <div className="grid grid-cols-2 gap-3">
            <SummaryStat label="Duration" value={formatDuration(log.durationSeconds)} />
            <SummaryStat label="Exercises" value={`${log.exercises.length}`} />
            <SummaryStat label="Total sets" value={`${log.totalSets}`} />
            <SummaryStat label="Total reps" value={`${log.totalReps}`} />
          </div>
          {log.totalVolumeKg > 0 && (
            <div className="mt-3">
              <SummaryStat label="Added-weight volume" value={`${Math.round(log.totalVolumeKg)} kg`} />
            </div>
          )}
          {log.prs.length > 0 && (
            <div className="mt-4 rounded-xl border border-lime/25 bg-lime/5 p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-lime">
                <Icons.Medal size={14} /> Personal records
              </div>
              <ul className="space-y-0.5 text-xs text-white">
                {log.prs.map((p, i) => <li key={i}>• {p}</li>)}
              </ul>
            </div>
          )}
          {log.notes && <p className="mt-4 rounded-xl bg-ink-800/60 p-3 text-xs italic text-muted">“{log.notes}”</p>}
        </Card>

        <div className="mt-5 flex gap-2">
          <Button variant="outline" icon="History" className="flex-1" onClick={() => navigate('/history')}>History</Button>
          <Button variant="primary" icon="LayoutDashboard" className="flex-1" onClick={() => navigate('/')}>Dashboard</Button>
        </div>
      </div>
    </div>
  )
}