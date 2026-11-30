'use client'

import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from '@/components/router'
import { Icons } from '@/components/icons'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Card, Button, Badge, PageHeader, EmptyState, Modal } from '@/components/ui'
import { HistorySkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'
import { formatDate, formatDuration } from '@/lib/utils'
import type { WorkoutLog } from '@/store/types'

export default function WorkoutHistory() {
  const [logs, setLogs] = useState<WorkoutLog[]>(() => cacheGet<WorkoutLog[]>('sessions') ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('sessions'))
  const navigate = useNavigate()
  const [detail, setDetail] = useState<WorkoutLog | null>(null)

  const load = useCallback(async () => {
    try { const r = await api.getSessions(); const l = (r.logs ?? []) as WorkoutLog[]; setLogs(l); cacheSet('sessions', l) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const deleteLog = (id: string) => {
    const prev = logs
    setLogs((l) => { const next = l.filter((x) => x.id !== id); cacheSet('sessions', next); return next })
    api.deleteSession(id).catch(() => { setLogs(prev); toast.error('Delete failed') })
  }

  if (loading && logs.length === 0) return <HistorySkeleton />

  return (
    <Stagger>
      <PageHeader
        title="Workout History"
        subtitle={`${logs.length} session${logs.length === 1 ? '' : 's'} logged`}
        action={<Button variant="primary" icon="Play" onClick={() => navigate('/today')}>New workout</Button>}
      />

      {logs.length === 0 ? (
        <Card className="py-6">
          <EmptyState
            icon="History"
            title="No workouts logged yet"
            description="Finish your first session in the trainer and it will appear here automatically."
            action={<Button variant="primary" icon="Play" onClick={() => navigate('/today')}>Start a workout</Button>}
          />
        </Card>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => (
            <Card key={log.id} hover className="flex items-center gap-4 p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime/12 text-lime">
                <Icons.Dumbbell size={18} />
              </span>
              <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setDetail(log)}>
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-white">{log.title}</span>
                  {log.prs.length > 0 && <Badge tone="lime"><Icons.Medal size={10} /> {log.prs.length} PR</Badge>}
                </div>
                <div className="flex flex-wrap gap-x-3 text-[11px] text-muted">
                  <span>{formatDate(log.date)}</span>
                  <span>{formatDuration(log.durationSeconds)}</span>
                  <span>{log.totalSets} sets</span>
                  <span>{log.totalReps} reps</span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" icon="Eye" onClick={() => setDetail(log)}>View</Button>
                <button onClick={() => { deleteLog(log.id); toast.info('Workout deleted') }} className="rounded-lg p-2 text-muted hover:bg-red-500/15 hover:text-red-300 focus-ring">
                  <Icons.Trash2 size={15} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {detail && (
        <Modal open onClose={() => setDetail(null)} title={detail.title} size="lg">
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Mini label="Date" value={formatDate(detail.date, { day: 'numeric', month: 'short' })} />
            <Mini label="Duration" value={formatDuration(detail.durationSeconds)} />
            <Mini label="Sets" value={`${detail.totalSets}`} />
            <Mini label="Reps" value={`${detail.totalReps}`} />
          </div>
          {detail.prs.length > 0 && (
            <div className="mb-4 rounded-xl border border-lime/25 bg-lime/5 p-3 text-xs text-white">
              <div className="mb-1 font-semibold text-lime">Personal records</div>
              {detail.prs.map((p, i) => <div key={i}>• {p}</div>)}
            </div>
          )}
          <div className="space-y-2">
            {detail.exercises.map((ex, i) => (
              <div key={i} className="rounded-xl border border-line bg-ink-800/40 p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-medium text-white">{ex.name}</span>
                  <span className="text-[11px] text-muted">{ex.sets.filter((s) => s.done).length}/{ex.sets.length} sets</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ex.sets.map((s, j) => (
                    <span key={j} className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${s.done ? 'bg-lime/12 text-lime' : 'bg-ink-500 text-muted-soft line-through'}`}>
                      {ex.metric === 'hold' || ex.metric === 'duration' ? `${s.holdSeconds ?? 0}s` : `${s.reps ?? 0}`}
                      {s.weightKg ? ` +${s.weightKg}kg` : ''}
                      {s.rpe ? ` @${s.rpe}` : ''}
                    </span>
                  ))}
                </div>
                {ex.notes && <p className="mt-1.5 text-[11px] italic text-muted">{ex.notes}</p>}
              </div>
            ))}
          </div>
          {detail.notes && <p className="mt-4 rounded-xl bg-ink-800/60 p-3 text-xs italic text-muted">“{detail.notes}”</p>}
        </Modal>
      )}
    </Stagger>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-ink-800/60 py-2 text-center">
      <div className="stat-value text-sm text-white">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
    </div>
  )
}