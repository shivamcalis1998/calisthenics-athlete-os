'use client'

import { useState } from 'react'
import { useNavigate } from '@/components/router'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { Card, Button, Badge, Input, Select, Field, Modal, PageHeader, EmptyState } from '@/components/ui'
import { toast } from '@/components/Toast'
import type { Exercise, ExerciseMetric, WeekdayKey } from '@/store/types'
import { todayKey } from '@/lib/selectors'

export default function TrainingPlan() {
  const plan = useStore((s) => s.plan)
  const tKey = todayKey()
  const [openDay, setOpenDay] = useState<WeekdayKey>(tKey === 'sunday' ? 'monday' : tKey)

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Training Plan"
        subtitle="Your complete 12-week weekly split. Every field is editable."
      />
      <div className="space-y-3">
        {plan.map((day) => (
          <DayCard key={day.key} dayKey={day.key} open={openDay === day.key} onToggle={() => setOpenDay(day.key)} />
        ))}
      </div>
    </div>
  )
}

function DayCard({ dayKey, open, onToggle }: { dayKey: WeekdayKey; open: boolean; onToggle: () => void }) {
  const day = useStore((s) => s.plan.find((d) => d.key === dayKey)!)
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const tKey = todayKey()
  const totalSets = day.exercises.reduce((a, e) => a + e.sets, 0)

  return (
    <Card>
      <button
        onClick={onToggle}
        className="flex w-full items-center gap-4 px-5 py-4 text-left focus-ring"
      >
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${day.isRest ? 'bg-ink-500 text-muted' : 'bg-lime/12 text-lime'}`}>
          {day.label.slice(0, 3)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-white">{day.title}</h3>
            {day.key === tKey && <Badge tone="lime">Today</Badge>}
            {day.isRest && <Badge tone="muted">Rest</Badge>}
          </div>
          <p className="truncate text-xs text-muted">{day.focus}</p>
        </div>
        {!day.isRest && (
          <div className="hidden shrink-0 items-center gap-4 text-right sm:flex">
            <div>
              <div className="stat-value text-sm text-white">{day.exercises.length}</div>
              <div className="text-[10px] uppercase text-muted">exercises</div>
            </div>
            <div>
              <div className="stat-value text-sm text-white">{totalSets}</div>
              <div className="text-[10px] uppercase text-muted">sets</div>
            </div>
          </div>
        )}
        <Icons.ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-line px-5 py-4 animate-fade-in">
          {day.isRest ? (
            <EmptyState icon="Moon" title="Rest & recover" description="No training scheduled. Prioritise sleep, mobility and nutrition." />
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between">
                <span className="label">Exercises</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" icon="Plus" onClick={() => setAdding(true)}>
                    Add exercise
                  </Button>
                  {day.key === tKey && (
                    <Button size="sm" variant="primary" icon="Play" onClick={() => navigate('/today')}>
                      Start
                    </Button>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                {day.exercises.map((ex, i) => (
                  <ExerciseRow key={ex.id} dayKey={dayKey} exercise={ex} index={i} total={day.exercises.length} />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {adding && <AddExerciseModal dayKey={dayKey} onClose={() => setAdding(false)} />}
    </Card>
  )
}

function ExerciseRow({ dayKey, exercise, index, total }: { dayKey: WeekdayKey; exercise: Exercise; index: number; total: number }) {
  const { updateExercise, removeExercise, moveExercise } = useStore()
  const [editing, setEditing] = useState(false)

  const metricLabel =
    exercise.metric === 'reps' ? `${exercise.sets} × ${exercise.reps ?? '—'}`
      : exercise.metric === 'hold' ? `${exercise.sets} × ${exercise.holdSeconds ?? '—'}s hold`
        : exercise.metric === 'duration' ? `${exercise.notes ?? 'timed'}`
          : `${exercise.sets} sets`

  return (
    <div className="rounded-xl border border-line bg-ink-800/40">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ink-500 text-[11px] font-bold text-muted">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-white">{exercise.name}</span>
            {exercise.skillTag && <Badge tone="lime">{exercise.skillTag}</Badge>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted">
            <span className="font-mono text-lime">{metricLabel}</span>
            <span>rest {exercise.restSeconds}s</span>
            {exercise.weightKg ? <span>+{exercise.weightKg}kg</span> : null}
            {exercise.notes && exercise.metric !== 'duration' && <span className="italic">{exercise.notes}</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button disabled={index === 0} onClick={() => moveExercise(dayKey, exercise.id, -1)} className="rounded-md p-1.5 text-muted hover:bg-ink-500 hover:text-white disabled:opacity-25 focus-ring">
            <Icons.ChevronUp size={15} />
          </button>
          <button disabled={index === total - 1} onClick={() => moveExercise(dayKey, exercise.id, 1)} className="rounded-md p-1.5 text-muted hover:bg-ink-500 hover:text-white disabled:opacity-25 focus-ring">
            <Icons.ChevronDown size={15} />
          </button>
          <button onClick={() => setEditing((e) => !e)} className="rounded-md p-1.5 text-muted hover:bg-ink-500 hover:text-white focus-ring">
            <Icons.Pencil size={14} />
          </button>
          <button
            onClick={() => { removeExercise(dayKey, exercise.id); toast.info('Exercise removed') }}
            className="rounded-md p-1.5 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring"
          >
            <Icons.Trash2 size={14} />
          </button>
        </div>
      </div>

      {editing && (
        <div className="grid grid-cols-2 gap-2 border-t border-line px-3 py-3 sm:grid-cols-3 lg:grid-cols-6 animate-fade-in">
          <Field label="Name" className="col-span-2 sm:col-span-3 lg:col-span-2">
            <Input value={exercise.name} onChange={(e) => updateExercise(dayKey, exercise.id, { name: e.target.value })} />
          </Field>
          <Field label="Sets">
            <Input type="number" min={0} value={exercise.sets} onChange={(e) => updateExercise(dayKey, exercise.id, { sets: Number(e.target.value) })} />
          </Field>
          {exercise.metric === 'hold' || exercise.metric === 'duration' ? (
            <Field label="Hold (s)">
              <Input value={exercise.holdSeconds ?? ''} onChange={(e) => updateExercise(dayKey, exercise.id, { holdSeconds: e.target.value })} />
            </Field>
          ) : (
            <Field label="Reps">
              <Input value={exercise.reps ?? ''} onChange={(e) => updateExercise(dayKey, exercise.id, { reps: e.target.value })} />
            </Field>
          )}
          <Field label="Rest (s)">
            <Input type="number" min={0} value={exercise.restSeconds} onChange={(e) => updateExercise(dayKey, exercise.id, { restSeconds: Number(e.target.value) })} />
          </Field>
          <Field label="Weight (kg)">
            <Input type="number" min={0} value={exercise.weightKg ?? ''} onChange={(e) => updateExercise(dayKey, exercise.id, { weightKg: e.target.value ? Number(e.target.value) : undefined })} />
          </Field>
          <Field label="Notes" className="col-span-2 sm:col-span-3 lg:col-span-6">
            <Input value={exercise.notes ?? ''} onChange={(e) => updateExercise(dayKey, exercise.id, { notes: e.target.value })} placeholder="Cue, tempo, progression…" />
          </Field>
        </div>
      )}
    </div>
  )
}

function AddExerciseModal({ dayKey, onClose }: { dayKey: WeekdayKey; onClose: () => void }) {
  const addExercise = useStore((s) => s.addExercise)
  const [name, setName] = useState('')
  const [metric, setMetric] = useState<ExerciseMetric>('reps')
  const [sets, setSets] = useState(3)
  const [reps, setReps] = useState('8-10')
  const [hold, setHold] = useState('20')
  const [rest, setRest] = useState(90)

  const submit = () => {
    if (!name.trim()) return toast.error('Give the exercise a name')
    addExercise(dayKey, {
      name: name.trim(),
      metric,
      sets,
      reps: metric === 'reps' ? reps : undefined,
      holdSeconds: metric === 'hold' || metric === 'duration' ? hold : undefined,
      restSeconds: rest,
    })
    toast.success('Exercise added')
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add exercise"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon="Plus" onClick={submit}>Add</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Exercise name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Archer pull-ups" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select value={metric} onChange={(e) => setMetric(e.target.value as ExerciseMetric)}>
              <option value="reps">Reps</option>
              <option value="hold">Hold</option>
              <option value="duration">Timed / duration</option>
            </Select>
          </Field>
          <Field label="Sets">
            <Input type="number" min={1} value={sets} onChange={(e) => setSets(Number(e.target.value))} />
          </Field>
          {metric === 'reps' ? (
            <Field label="Reps (e.g. 5-7)">
              <Input value={reps} onChange={(e) => setReps(e.target.value)} />
            </Field>
          ) : (
            <Field label="Hold seconds (e.g. 20)">
              <Input value={hold} onChange={(e) => setHold(e.target.value)} />
            </Field>
          )}
          <Field label="Rest (s)">
            <Input type="number" min={0} value={rest} onChange={(e) => setRest(Number(e.target.value))} />
          </Field>
        </div>
      </div>
    </Modal>
  )
}