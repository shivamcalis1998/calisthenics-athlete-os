'use client'

// ============================================================================
// Skills Lab — backend-driven (/api/skills), cached + skeleton. Grid of skill
// cards with progression + progress ring. Add skills from the library or a
// custom one; open a card for the full editable skill page.
// ============================================================================
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '@/components/router'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Visual } from '@/components/Pose'
import { Card, RingProgress, ProgressBar, PageHeader, Button, Modal, Input, Badge } from '@/components/ui'
import { SkillsSkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'
import { SKILL_LIBRARY } from '@/data/skillLibrary'

interface Skill { id: string; name: string; vis?: string; pct: number; cur: number; pr: string; note: string; steps: string[]; hist: { d: string; t: string }[] }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || `skill-${Date.now()}`

export default function SkillsLab() {
  const [skills, setSkills] = useState<Skill[]>(() => cacheGet<Skill[]>('skills') ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('skills'))
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    try { const r = await api.getSkills(); const s = (r.skills ?? []) as Skill[]; setSkills(s); cacheSet('skills', s) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const persist = useCallback((next: Skill[]) => {
    setSkills(next); cacheSet('skills', next)
    api.saveSkills(next).catch(() => toast.error('Could not save skills'))
  }, [])

  if (loading && skills.length === 0) return <SkillsSkeleton />

  return (
    <Stagger>
      <PageHeader
        title="Skills Lab"
        subtitle="Your calisthenics skills, each with an editable progression ladder. Add more any time."
        action={<Button variant="primary" icon="Plus" onClick={() => setAdding(true)}>Add skill</Button>}
      />
      {skills.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm text-muted">No skills yet.</p>
          <Button variant="primary" icon="Plus" className="mt-4" onClick={() => setAdding(true)}>Add your first skill</Button>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {skills.map((s) => {
            const cur = Math.max(0, Math.min(s.cur, s.steps.length))
            const pct = s.steps.length ? Math.round((cur / s.steps.length) * 100) : 0
            const current = s.steps[cur] ?? (cur >= s.steps.length ? 'Mastered' : '—')
            const next = cur < s.steps.length - 1 ? s.steps[cur + 1] : cur >= s.steps.length ? 'Mastered' : 'Final step'
            return (
              <Link key={s.id} to={`/skills/${s.id}`}>
                <Card hover className="overflow-hidden">
                  <div className="relative h-40 overflow-hidden bg-gradient-to-b from-ink-600 to-ink-800 [&>div]:h-full [&_img]:h-full [&_img]:w-full [&_img]:object-cover [&_svg]:h-full [&_svg]:w-full">
                    <Visual vis={s.vis ?? ''} alt={s.name} />
                    <div className="absolute right-3 top-3"><RingProgress value={pct} size={54} stroke={5} label={`${pct}%`} /></div>
                  </div>
                  <div className="p-4">
                    <h3 className="text-sm font-semibold text-white">{s.name}</h3>
                    <dl className="mt-2 space-y-1 text-[12px]">
                      <Row k="Current" v={current} />
                      <Row k="Next" v={next} />
                      <Row k="Record" v={s.pr || '—'} />
                    </dl>
                    <ProgressBar value={pct} className="mt-3" />
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}

      <AddSkillModal open={adding} onClose={() => setAdding(false)} existing={skills} onAdd={(toAdd) => { persist([...skills, ...toAdd]); setAdding(false) }} />
    </Stagger>
  )
}

function AddSkillModal({ open, onClose, existing, onAdd }: { open: boolean; onClose: () => void; existing: Skill[]; onAdd: (s: Skill[]) => void }) {
  const have = useMemo(() => new Set(existing.map((s) => s.id)), [existing])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [customName, setCustomName] = useState('')

  useEffect(() => { if (open) { setPicked(new Set()); setCustomName('') } }, [open])

  const available = SKILL_LIBRARY.filter((s) => !have.has(s.id))
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n })

  const mk = (name: string, vis: string, note: string, steps: string[], id?: string): Skill => {
    let base = id ?? slug(name); let uid = base, i = 2
    while (have.has(uid)) uid = `${base}-${i++}`
    return { id: uid, name, vis, pct: 0, cur: 0, pr: '', note, steps: steps.length ? [...steps] : ['Step 1'], hist: [] }
  }

  const confirm = () => {
    const out: Skill[] = []
    SKILL_LIBRARY.filter((s) => picked.has(s.id)).forEach((s) => out.push(mk(s.name, s.vis, s.note, s.steps, s.id)))
    const cn = customName.trim()
    if (cn) out.push(mk(cn, 'mobility', '', ['Step 1', 'Step 2', 'Step 3']))
    if (!out.length) { toast.error('Pick a skill or name a custom one'); return }
    onAdd(out)
    toast.success(out.length === 1 ? 'Skill added' : `${out.length} skills added`)
  }

  return (
    <Modal open={open} onClose={onClose} title="Add skills" size="lg"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" icon="Plus" onClick={confirm}>Add selected</Button></>}>
      <div className="space-y-5">
        <div>
          <p className="label mb-2">From the library</p>
          {available.length === 0 ? (
            <p className="text-sm text-muted-soft">You already have every library skill. Add a custom one below.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {available.map((s) => {
                const on = picked.has(s.id)
                return (
                  <button key={s.id} type="button" onClick={() => toggle(s.id)}
                    className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${on ? 'border-lime/50 bg-lime/10' : 'border-line hover:border-line-strong hover:bg-ink-600'}`}>
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${on ? 'border-lime bg-lime text-ink-900' : 'border-line-strong'}`}>{on ? '✓' : ''}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><span className="text-sm font-semibold text-white">{s.name}</span><Badge tone="muted">{s.group}</Badge></span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted-soft">{s.steps.length} steps · {s.steps[0]} → {s.steps[s.steps.length - 1]}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div>
          <p className="label mb-2">Custom skill</p>
          <Input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="e.g. Hefesto, Victorian, Nordic curl…" />
          <p className="mt-1 text-[11px] text-muted-soft">Starts with a blank 3-step ladder you can edit on the skill page.</p>
        </div>
      </div>
    </Modal>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex items-center justify-between gap-2"><dt className="text-muted">{k}</dt><dd className="min-w-0 truncate font-medium text-white">{v}</dd></div>
}
