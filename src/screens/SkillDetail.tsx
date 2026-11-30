'use client'

// ============================================================================
// Skill Detail — backend-driven (/api/skills), cached, autosaves. Edit the
// current rung, personal record, progress %, notes and training history.
// Saving replaces the whole skills array (how /api/skills PUT works).
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from '@/components/router'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Visual } from '@/components/Pose'
import { Icons } from '@/components/icons'
import { Card, CardHeader, Button, Input, Textarea, Badge, RingProgress, EmptyState } from '@/components/ui'
import { SkillDetailSkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'

interface SkillHist { d: string; t: string }
interface Skill { id: string; name: string; vis?: string; pct: number; cur: number; pr: string; note: string; steps: string[]; hist: SkillHist[] }

export default function SkillDetail() {
  const { id } = useParams<{ id: string }>()
  const [skills, setSkills] = useState<Skill[]>(() => cacheGet<Skill[]>('skills') ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('skills'))
  const [histText, setHistText] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    try { const r = await api.getSkills(); const s = (r.skills ?? []) as Skill[]; setSkills(s); cacheSet('skills', s) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const scheduleSave = (arr: Skill[]) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { api.saveSkills(arr).catch(() => toast.error('Could not save')) }, 700)
  }
  const apply = (fn: (s: Skill) => Skill) => setSkills((prev) => {
    const next = prev.map((s) => (s.id === id ? fn(s) : s))
    cacheSet('skills', next); scheduleSave(next); return next
  })
  const update = (patch: Partial<Skill>) => apply((s) => ({ ...s, ...patch }))

  if (loading && skills.length === 0) return <SkillDetailSkeleton />

  const skill = skills.find((s) => s.id === id)
  if (!skill) {
    return <div className="animate-fade-in"><Card className="p-8"><EmptyState icon="SearchX" title="Skill not found" description="It may have been removed." action={<Link to="/skills" className="text-sm font-semibold text-lime">← Back to Skills Lab</Link>} /></Card></div>
  }
  const cur = skill.cur
  const addHist = () => {
    const t = histText.trim(); if (!t) return
    apply((s) => ({ ...s, hist: [...s.hist, { d: new Date().toISOString().slice(0, 10), t }] }))
    setHistText(''); toast.success('Added to history')
  }

  return (
    <Stagger className="pb-16">
      <Link to="/skills" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-white"><Icons.ChevronLeft size={16} /> Skills Lab</Link>
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[28px]">{skill.name}</h1>
        <p className="mt-1 text-sm text-muted">{skill.steps[cur] ?? '—'} · {skill.pct}% progress</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Hero visual */}
        <Card className="relative overflow-hidden lg:row-span-2">
          <div className="relative h-56 bg-gradient-to-b from-ink-600 to-ink-800 [&>div]:h-full [&_img]:h-full [&_img]:w-full [&_img]:object-cover [&_svg]:h-full [&_svg]:w-full sm:h-72">
            <Visual vis={skill.vis ?? ''} alt={skill.name} />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-800 via-transparent to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4">
              <div>
                <Badge tone="lime">Level {cur + 1} / {skill.steps.length}</Badge>
                <h2 className="mt-1.5 text-xl font-bold text-white">{skill.steps[cur] ?? '—'}</h2>
              </div>
              <RingProgress value={skill.pct} size={78} stroke={8} label={`${skill.pct}%`} />
            </div>
          </div>
        </Card>

        {/* Progression ladder */}
        <Card className="p-5">
          <CardHeader title="Progression ladder" subtitle="Tap a step to set your current level" icon="ListOrdered" className="px-0 pt-0" />
          <ol className="mt-4 space-y-1.5">
            {skill.steps.map((st, i) => (
              <li key={st}>
                <button onClick={() => update({ cur: i })}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${i === cur ? 'border-lime/40 bg-lime/10' : 'border-line hover:border-line-strong hover:bg-ink-600'}`}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${i < cur ? 'bg-lime text-ink-900' : i === cur ? 'border-2 border-lime text-lime' : 'bg-ink-500 text-muted-soft'}`}>
                    {i < cur ? <Icons.Check size={13} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="flex-1 text-sm font-medium text-white">{st}</span>
                  {i === cur ? <Badge tone="lime">Current</Badge> : i === cur + 1 ? <Badge tone="muted">Next</Badge> : null}
                </button>
              </li>
            ))}
          </ol>
        </Card>

        {/* Stats */}
        <Card className="p-5">
          <CardHeader title="Skill stats" icon="Gauge" className="px-0 pt-0" />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label mb-1.5 block">Personal record</span>
              <Input className="h-11" value={skill.pr} onChange={(e) => update({ pr: e.target.value })} placeholder="e.g. 8 sec" />
            </label>
            <div className="block">
              <span className="label mb-1.5 block">Next progression</span>
              <div className="flex h-11 items-center rounded-xl border border-line bg-ink-700/60 px-3.5 text-sm font-medium text-white">{skill.steps[cur + 1] || 'Mastered 🎉'}</div>
            </div>
            <div className="sm:col-span-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="label">Skill progress</span>
                <span className="text-sm font-bold text-lime">{skill.pct}%</span>
              </div>
              <input type="range" min={0} max={100} value={skill.pct} onChange={(e) => update({ pct: Number(e.target.value) })}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-ink-500 accent-lime" />
            </div>
          </div>
        </Card>

        {/* Notes */}
        <Card className="p-5">
          <CardHeader title="Notes" icon="StickyNote" className="px-0 pt-0" />
          <Textarea className="mt-4" rows={4} value={skill.note} onChange={(e) => update({ note: e.target.value })} placeholder="Cues, form notes, reminders…" />
        </Card>

        {/* History */}
        <Card className="p-5">
          <CardHeader title="Training history" icon="History" className="px-0 pt-0" />
          <form onSubmit={(e) => { e.preventDefault(); addHist() }} className="mt-4 flex gap-2">
            <Input value={histText} onChange={(e) => setHistText(e.target.value)} placeholder="e.g. Held tuck planche 6 sec" />
            <Button type="submit" variant="secondary" icon="Plus">Add</Button>
          </form>
          {skill.hist.length ? (
            <ul className="mt-4 space-y-1.5">
              {[...skill.hist].reverse().map((x, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm">
                  <span className="shrink-0 text-xs text-muted-soft">{x.d}</span>
                  <span className="min-w-0 flex-1 text-white">{x.t}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-xs text-muted-soft">No history yet. Add a note after a session.</p>}
        </Card>
      </div>
    </Stagger>
  )
}
