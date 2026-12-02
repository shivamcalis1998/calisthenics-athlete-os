'use client'

// ============================================================================
// Skill Detail — backend-driven (/api/skills), cached, autosaves. Edit the
// progression ladder (add / rename / reorder / delete rungs), the current rung,
// record, progress %, notes, visual and history — or delete the skill.
// Saving replaces the whole skills array (how /api/skills PUT works).
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useNavigate } from '@/components/router'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Visual } from '@/components/Pose'
import { Icons } from '@/components/icons'
import { Card, CardHeader, Button, Input, Textarea, Select, Badge, RingProgress, EmptyState, ProgressBar } from '@/components/ui'
import { SkillDetailSkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'
import { VIS_OPTIONS } from '@/data/skillLibrary'
import { flattenExercises, targetLabel, orderDays, dayOrderIndex, type PlanDay } from '@/lib/plan'

interface SkillHist { d: string; t: string }
interface Skill { id: string; name: string; vis?: string; pct: number; cur: number; pr: string; note: string; steps: string[]; hist: SkillHist[] }

export default function SkillDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [skills, setSkills] = useState<Skill[]>(() => cacheGet<Skill[]>('skills') ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('skills'))
  const [histText, setHistText] = useState('')
  const [stepResult, setStepResult] = useState('')
  const [savingStep, setSavingStep] = useState(false)
  const [editLadder, setEditLadder] = useState(false)
  const [planDays, setPlanDays] = useState<PlanDay[]>(() => cacheGet<PlanDay[]>('plan-days') ?? [])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    try { const r = await api.getSkills(); const s = (r.skills ?? []) as Skill[]; setSkills(s); cacheSet('skills', s) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => { setStepResult('') }, [id])
  useEffect(() => {
    api.getPlan().then((r) => { const p = (r.plan ?? []) as PlanDay[]; setPlanDays(p); cacheSet('plan-days', p) }).catch(() => { /* non-blocking */ })
  }, [])

  const scheduleSave = (arr: Skill[]) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { api.saveSkills(arr).catch(() => toast.error('Could not save')) }, 700)
  }
  const saveNow = (arr: Skill[]) => { if (timer.current) clearTimeout(timer.current); return api.saveSkills(arr) }

  const apply = (fn: (s: Skill) => Skill) => setSkills((prev) => {
    const next = prev.map((s) => {
      if (s.id !== id) return s
      const changed = fn(s)
      const current = Math.max(0, Math.min(changed.cur, changed.steps.length))
      return { ...changed, pct: changed.steps.length ? Math.round((current / changed.steps.length) * 100) : 0 }
    })
    cacheSet('skills', next); scheduleSave(next); return next
  })
  const update = (patch: Partial<Skill>) => apply((s) => ({ ...s, ...patch }))

  if (loading && skills.length === 0) return <SkillDetailSkeleton />

  const skill = skills.find((s) => s.id === id)
  if (!skill) {
    return <div className="animate-fade-in"><Card className="p-8"><EmptyState icon="SearchX" title="Skill not found" description="It may have been removed." action={<Link to="/skills" className="text-sm font-semibold text-lime">← Back to Skills Lab</Link>} /></Card></div>
  }
  const cur = Math.max(0, Math.min(skill.cur, skill.steps.length))
  const progressPct = skill.steps.length ? Math.round((cur / skill.steps.length) * 100) : 0
  const completeStep = () => {
    const result = stepResult.trim()
    if (!result) { toast.error('Enter the time or reps you achieved'); return }
    if (cur >= skill.steps.length) { toast.success('All progression steps are complete'); return }
    const nextCur = cur + 1
    const next = skills.map((s) => s.id === id ? {
      ...s,
      cur: nextCur,
      pct: Math.round((nextCur / s.steps.length) * 100),
      pr: result,
      hist: [...(s.hist ?? []), { d: new Date().toISOString().slice(0, 10), t: `${s.steps[cur]} — ${result}` }],
    } : s)
    if (timer.current) clearTimeout(timer.current)
    setSkills(next); cacheSet('skills', next)
    setStepResult('')
    setSavingStep(true)
    saveNow(next).then(() => {
      toast.success(nextCur >= skill.steps.length ? 'Skill mastered!' : 'Step saved. Next step unlocked.')
    }).catch(() => { setStepResult(result); toast.error('Could not save step') }).finally(() => setSavingStep(false))
  }
  const addHist = () => {
    const t = histText.trim(); if (!t) return
    apply((s) => ({ ...s, hist: [...s.hist, { d: new Date().toISOString().slice(0, 10), t }] }))
    setHistText(''); toast.success('Added to history')
  }

  // --- ladder editing -------------------------------------------------------
  const setStep = (i: number, label: string) => apply((s) => { const steps = [...s.steps]; steps[i] = label; return { ...s, steps } })
  const addStep = () => apply((s) => {
    const steps = [...s.steps, `Step ${s.steps.length + 1}`]
    return { ...s, steps, pct: Math.round((Math.min(s.cur, steps.length) / steps.length) * 100) }
  })
  const removeStep = (i: number) => apply((s) => {
    if (s.steps.length <= 1) { toast.error('Keep at least one step'); return s }
    const steps = s.steps.filter((_, j) => j !== i)
    const curStep = s.cur > i ? s.cur - 1 : Math.min(s.cur, steps.length)
    return { ...s, steps, cur: curStep, pct: Math.round((curStep / steps.length) * 100) }
  })
  const moveStep = (i: number, dir: -1 | 1) => apply((s) => {
    const j = i + dir; if (j < 0 || j >= s.steps.length) return s
    const steps = [...s.steps];[steps[i], steps[j]] = [steps[j], steps[i]]
    return { ...s, steps }
  })

  const deleteSkill = () => {
    if (!confirm(`Delete “${skill.name}” and its progress? This can't be undone.`)) return
    const next = skills.filter((s) => s.id !== id)
    setSkills(next); cacheSet('skills', next)
    saveNow(next).then(() => { toast.success('Skill deleted'); navigate('/skills') }).catch(() => toast.error('Could not delete'))
  }

  // Coordination: every weekly-plan exercise tagged with this skill.
  const linked = orderDays(planDays)
    .flatMap((d) => flattenExercises(d).filter((e) => e.skillTag === id).map((e) => ({ day: `Day ${dayOrderIndex(d.key)}`, ex: e })))

  return (
    <Stagger className="pb-16">
      <Link to="/skills" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-white"><Icons.ChevronLeft size={16} /> Skills Lab</Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[28px]">{skill.name}</h1>
          <p className="mt-1 text-sm text-muted">{skill.steps[cur] ?? 'All steps complete'} · {progressPct}% progress</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link to={`/exercises?skill=${encodeURIComponent(skill.name)}`} className="inline-flex h-9 items-center gap-2 rounded-xl border border-lime/30 bg-lime/10 px-3 text-xs font-semibold text-lime transition hover:bg-lime/15"><Icons.Dumbbell size={15} />Build skill workout</Link>
          <Button variant="danger" size="sm" icon="Trash2" onClick={deleteSkill}>Delete</Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Hero visual */}
        <Card className="relative overflow-hidden lg:row-span-2">
          <div className="relative h-56 bg-gradient-to-b from-ink-600 to-ink-800 [&>div]:h-full [&_img]:h-full [&_img]:w-full [&_img]:object-cover [&_svg]:h-full [&_svg]:w-full sm:h-72">
            <Visual vis={skill.vis ?? ''} alt={skill.name} />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-800 via-transparent to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4">
              <div>
                <Badge tone="lime">{cur >= skill.steps.length ? 'Mastered' : `Level ${cur + 1} / ${skill.steps.length}`}</Badge>
                <h2 className="mt-1.5 text-xl font-bold text-white">{skill.steps[cur] ?? skill.steps[cur - 1] ?? '—'}</h2>
              </div>
              <RingProgress value={progressPct} size={78} stroke={8} label={`${progressPct}%`} />
            </div>
          </div>
          {/* Name + visual editor */}
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <label className="block"><span className="label mb-1.5 block">Skill name</span>
              <Input className="h-11" value={skill.name} onChange={(e) => update({ name: e.target.value })} /></label>
            <label className="block"><span className="label mb-1.5 block">Illustration</span>
              <Select className="h-11" value={skill.vis ?? ''} onChange={(e) => update({ vis: e.target.value })}>
                {VIS_OPTIONS.some((o) => o.value === (skill.vis ?? '')) ? null : <option value={skill.vis ?? ''}>Current</option>}
                {VIS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select></label>
          </div>
        </Card>

        {/* Progression ladder */}
        <Card className="p-5">
          <CardHeader title="Progression ladder" subtitle={editLadder ? 'Rename, reorder or remove rungs' : 'Complete each step to unlock the next'} icon="ListOrdered" className="px-0 pt-0"
            action={<Button variant={editLadder ? 'primary' : 'ghost'} size="sm" icon={editLadder ? 'Check' : 'Pencil'} onClick={() => setEditLadder((v) => !v)}>{editLadder ? 'Done' : 'Edit'}</Button>} />
          <ol className="mt-4 space-y-1.5">
            {skill.steps.map((st, i) => (
              <li key={i}>
                {editLadder ? (
                  <div className="flex items-center gap-2 rounded-xl border border-line px-2 py-1.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-500 text-[11px] font-bold text-muted-soft">{i + 1}</span>
                    <Input className="h-9 flex-1" value={st} onChange={(e) => setStep(i, e.target.value)} />
                    <div className="flex shrink-0 items-center">
                      <button onClick={() => moveStep(i, -1)} disabled={i === 0} className="rounded-md p-1.5 text-muted hover:bg-ink-600 hover:text-white disabled:opacity-30" aria-label="Move up"><Icons.ChevronUp size={15} /></button>
                      <button onClick={() => moveStep(i, 1)} disabled={i === skill.steps.length - 1} className="rounded-md p-1.5 text-muted hover:bg-ink-600 hover:text-white disabled:opacity-30" aria-label="Move down"><Icons.ChevronDown size={15} /></button>
                      <button onClick={() => removeStep(i)} className="rounded-md p-1.5 text-red-300/80 hover:bg-red-500/15 hover:text-red-300" aria-label="Remove"><Icons.Trash2 size={15} /></button>
                    </div>
                  </div>
                ) : (
                  <div className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left ${i === cur ? 'border-lime/40 bg-lime/10' : 'border-line'}`}>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${i < cur ? 'bg-lime text-ink-900' : i === cur ? 'border-2 border-lime text-lime' : 'bg-ink-500 text-muted-soft'}`}>
                      {i < cur ? <Icons.Check size={13} strokeWidth={3} /> : i + 1}
                    </span>
                    <span className="flex-1 text-sm font-medium text-white">{st}</span>
                    {i < cur ? <Badge tone="lime">Complete</Badge> : i === cur && cur < skill.steps.length ? <Badge tone="lime">Current</Badge> : i === cur + 1 ? <Badge tone="muted">Next</Badge> : null}
                  </div>
                )}
              </li>
            ))}
          </ol>
          {editLadder && <Button variant="secondary" size="sm" icon="Plus" className="mt-3" onClick={addStep}>Add step</Button>}
        </Card>

        {/* Stats */}
        <Card className="p-5">
          <CardHeader title="Skill stats" icon="Gauge" className="px-0 pt-0" />
          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className="label mb-1.5 block">Current step</span>
                <div className="flex min-h-11 items-center rounded-xl border border-line bg-ink-700/60 px-3.5 text-sm font-medium text-white">{skill.steps[cur] ?? 'All steps complete'}</div>
              </div>
              <div>
                <span className="label mb-1.5 block">Next step</span>
                <div className="flex min-h-11 items-center rounded-xl border border-line bg-ink-700/60 px-3.5 text-sm font-medium text-white">
                  {cur < skill.steps.length - 1 ? skill.steps[cur + 1] : cur >= skill.steps.length ? 'Mastered' : 'Final step'}
                </div>
              </div>
            </div>
            {cur < skill.steps.length && (
              <div>
                <label className="label mb-1.5 block" htmlFor="step-result">Result for {skill.steps[cur]}</label>
                <Input id="step-result" className="h-11" value={stepResult} disabled={savingStep} onChange={(e) => setStepResult(e.target.value)} placeholder="e.g. 20 sec or 8 reps" />
                <p className="mt-1 text-[11px] text-muted-soft">Enter your best hold time, reps, or other result.</p>
              </div>
            )}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="label">Completed steps</span>
                <span className="text-sm font-bold text-lime">{progressPct}%</span>
              </div>
              <ProgressBar value={progressPct} />
              <p className="mt-1 text-[11px] text-muted-soft">{cur} of {skill.steps.length} steps complete</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted">Latest result: <span className="font-medium text-white">{skill.pr || '—'}</span></p>
              {cur < skill.steps.length && <Button variant="primary" icon="Check" disabled={savingStep} onClick={completeStep}>{savingStep ? 'Saving…' : 'Save & complete step'}</Button>}
              {cur >= skill.steps.length && <Badge tone="lime">All steps complete</Badge>}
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

      {/* Coordination — how this skill is trained in the weekly plan */}
      <Card className="mt-4 p-5">
        <CardHeader
          title="In your training plan"
          subtitle={linked.length ? `Trained ${linked.length}× a week — these plan exercises build ${skill.name}` : undefined}
          icon="CalendarRange" className="px-0 pt-0"
          action={<Link to="/plan" className="inline-flex items-center gap-1 text-xs font-semibold text-lime hover:underline">Edit plan <Icons.ChevronRight size={13} /></Link>}
        />
        {linked.length ? (
          <ul className="mt-4 divide-y divide-line">
            {linked.map((l, i) => (
              <li key={i} className="flex items-center gap-3 py-2.5">
                <span className="w-16 shrink-0"><Badge tone="muted">{l.day}</Badge></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{l.ex.name}</p>
                  <p className="truncate text-[11px] text-muted-soft">{l.ex.sectionName} · {l.ex.sets} × {targetLabel(l.ex)}{l.ex.notes ? ` · ${l.ex.notes}` : ''}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-ink-700/40 p-4 text-center">
            <p className="text-sm text-muted">No plan exercises are linked to this skill yet.</p>
            <p className="mt-1 text-[12px] text-muted-soft">Open the <Link to="/plan" className="font-semibold text-lime hover:underline">Training Plan</Link>, add or edit an exercise, and set <span className="text-white">Develops skill → {skill.name}</span>.</p>
          </div>
        )}
      </Card>
    </Stagger>
  )
}
