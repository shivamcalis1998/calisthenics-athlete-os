'use client'

// ============================================================================
// Long-Term Roadmap — backend-driven (/api/roadmap) for the selected stage +
// the user's milestones. Milestones linked to a skill show that skill's live
// progress and auto-complete when it passes a threshold; unlinked ones (coaching
// / academy) stay manual. Stage curriculum is reference text.
// ============================================================================
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { Card, Badge, PageHeader, ProgressBar, RingProgress } from '@/components/ui'
import { RoadmapSkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'

const ROADMAP = [
  { t: 'Foundation', y: 'Year 1', d: 'Pull-ups, dips, push-ups, L-sit and wall handstand to a strong base.', k: ['10 strict pull-ups', '20 dips', '1 min handstand'] },
  { t: 'Intermediate Skills', y: 'Year 2', d: 'Tuck planche, tuck front lever, first muscle-up and freestanding handstand.', k: ['Muscle-up', 'Tuck planche', 'Tuck front lever'] },
  { t: 'Advanced Skills', y: 'Year 2–3', d: 'Straddle planche, front lever progressions, human flag.', k: ['Advanced tuck', 'Straddle', 'Human flag'] },
  { t: 'Freestyle Development', y: 'Year 3', d: 'Flow, transitions, dismounts, ring work and combinations.', k: ['Combos', 'Ring flow', 'Dismounts'] },
  { t: 'Performance', y: 'Year 3', d: 'Skill testing, competition-style routines, consistent peak weeks.', k: ['Routine', 'Testing', 'Peaking'] },
  { t: 'Coaching Development', y: 'Year 4', d: 'Coach education, programming for beginners, injury-aware progressions.', k: ['Coaching cert', 'Programming', 'First students'] },
  { t: 'Academy Creation', y: 'Year 4+', d: 'Open a calisthenics academy: levels, facility, team and brand.', k: ['Facility', 'Classes', 'Launch'] },
]

// Milestone → skill link + the skill % at which the milestone counts as achieved.
const MS_SKILL: Record<string, { skill: string; at: number }> = {
  'ms-musclup': { skill: 'muscleup', at: 100 },
  'ms-free-hs': { skill: 'handstand', at: 80 },
  'ms-10s-hs': { skill: 'handstand', at: 60 },
  'ms-tuck-planche': { skill: 'planche', at: 40 },
  'ms-tuck-fl': { skill: 'frontlever', at: 20 },
  'ms-backlever': { skill: 'backlever', at: 100 },
  'ms-flag': { skill: 'humanflag', at: 100 },
  'ms-oapu': { skill: 'onearm', at: 100 },
}

interface Milestone { id: string; title: string; phase: string; achieved: boolean; date?: string }
interface SkillLite { id: string; name: string; pct: number }

export default function Roadmap() {
  type RCache = { sel: number; milestones: Milestone[]; skills: SkillLite[] }
  const c0 = cacheGet<RCache>('roadmap')
  const [sel, setSel] = useState(c0?.sel ?? 1)
  const [milestones, setMilestones] = useState<Milestone[]>(c0?.milestones ?? [])
  const [skills, setSkills] = useState<SkillLite[]>(c0?.skills ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('roadmap'))
  const autoSaved = useRef(false)

  const load = useCallback(async () => {
    try {
      const [r, sk] = await Promise.all([api.getRoadmap(), api.getSkills()])
      const s = r.roadmapSel ?? 1
      const ms = (r.milestones ?? []) as Milestone[]
      const sl = ((sk.skills ?? []) as any[]).map((x) => ({ id: x.id, name: x.name, pct: x.pct ?? 0 })) as SkillLite[]
      setSel(s); setMilestones(ms); setSkills(sl)
      cacheSet('roadmap', { sel: s, milestones: ms, skills: sl })
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const skillPct = useCallback((id: string) => skills.find((s) => s.id === id)?.pct ?? 0, [skills])
  const skillName = useCallback((id: string) => skills.find((s) => s.id === id)?.name ?? id, [skills])

  // Derived per-milestone view (effective achieved + progress toward the goal).
  const view = milestones.map((m) => {
    const link = MS_SKILL[m.id]
    const pct = link ? skillPct(link.skill) : null
    const auto = link ? pct! >= link.at : false
    const achieved = m.achieved || auto
    const progress = link ? Math.min(100, Math.round((pct! / link.at) * 100)) : m.achieved ? 100 : 0
    return { m, link, pct, auto, achieved, progress }
  })

  // One-time: persist any skill-driven completions so the count sticks + other
  // screens (dashboard) see them. Only upgrades (never un-ticks).
  useEffect(() => {
    if (autoSaved.current || loading || !milestones.length || !skills.length) return
    const upgrades = view.filter((v) => v.auto && !v.m.achieved)
    if (!upgrades.length) { autoSaved.current = true; return }
    autoSaved.current = true
    const today = new Date().toISOString().slice(0, 10)
    const ids = new Set(upgrades.map((u) => u.m.id))
    const next = milestones.map((m) => (ids.has(m.id) ? { ...m, achieved: true, date: m.date ?? today } : m))
    setMilestones(next); cacheSet('roadmap', { sel, milestones: next, skills })
    api.saveRoadmap(next, sel).catch(() => { /* non-fatal */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, milestones, skills])

  if (loading && !c0) return <RoadmapSkeleton />

  const select = (i: number) => { setSel(i); cacheSet('roadmap', { sel: i, milestones, skills }); void api.saveRoadmap(undefined, i) }
  const toggleMs = (id: string) => {
    const next = milestones.map((m) => (m.id === id ? { ...m, achieved: !m.achieved, date: !m.achieved ? new Date().toISOString().slice(0, 10) : undefined } : m))
    setMilestones(next); cacheSet('roadmap', { sel, milestones: next, skills })
    api.saveRoadmap(next, sel).catch(() => toast.error('Could not save'))
  }

  const st = ROADMAP[sel] ?? ROADMAP[0]
  const msDone = view.filter((v) => v.achieved).length
  const donePct = milestones.length ? Math.round((msDone / milestones.length) * 100) : 0

  return (
    <Stagger className="space-y-4 overflow-x-clip pb-16">
      <PageHeader title="Long-Term Roadmap" subtitle="From foundation to opening your own academy — milestones tick themselves as your skills grow." />

      {/* timeline */}
      <Card className="p-5">
        <div className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]">
          {ROADMAP.map((r, i) => {
            const active = i === sel
            const last = i === ROADMAP.length - 1
            return (
              <button key={i} onClick={() => select(i)} className="flex w-24 shrink-0 flex-col items-center text-center sm:w-28">
                <span className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${active ? 'border-lime bg-lime text-ink-900' : 'border-line-strong bg-ink-600 text-muted'}`}>
                  {last ? <Icons.Star size={15} fill={active ? 'currentColor' : 'none'} /> : <span className="text-xs font-bold">{i + 1}</span>}
                </span>
                <span className={`mt-2 text-[11px] font-semibold ${active ? 'text-lime' : 'text-muted-soft'}`}>{r.y}</span>
                <span className={`text-[11px] leading-tight ${active ? 'text-white' : 'text-muted'}`}>{r.t}</span>
              </button>
            )
          })}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        {/* stage detail + overall progress */}
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-white">{st.t}</h2>
            <Badge tone="lime">{st.y}</Badge>
          </div>
          <p className="mt-2 text-sm text-muted">{st.d}</p>

          <div className="mt-5 flex items-center gap-4 rounded-xl border border-line bg-ink-600/40 p-4">
            <RingProgress value={donePct} size={84} stroke={9} label={<span className="text-lg">{donePct}%</span>} sublabel="complete" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white">{msDone} of {milestones.length} milestones</div>
              <p className="mt-1 text-xs text-muted">Skill-linked milestones complete automatically as you progress in the Skills Lab.</p>
            </div>
          </div>

          <h4 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Key focus</h4>
          <ul className="space-y-2 text-sm text-white">
            {st.k.map((k) => <li key={k} className="flex items-center gap-2"><Icons.Crosshair size={15} className="shrink-0 text-lime" />{k}</li>)}
          </ul>
        </Card>

        {/* milestones */}
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime/10 text-lime"><Icons.Medal size={16} /></span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">Milestones</h3>
              <p className="text-xs text-muted">{msDone} / {milestones.length} achieved</p>
            </div>
          </div>

          <ul className="mt-4 space-y-2.5">
            {view.map(({ m, link, pct, auto, achieved, progress }) => (
              <li
                key={m.id}
                className={`rounded-xl border px-3.5 py-3 transition ${achieved ? 'border-lime/40 bg-lime/10' : 'border-line bg-ink-700'}`}
              >
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => !auto && toggleMs(m.id)}
                    disabled={auto}
                    aria-pressed={achieved}
                    title={auto ? 'Completed automatically from your skill progress' : 'Tap to toggle'}
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${achieved ? 'border-lime bg-lime text-ink-900' : 'border-[#5a6063] text-transparent hover:border-line-strong'} ${auto ? 'cursor-default' : ''}`}
                  >
                    <Icons.Check size={13} strokeWidth={3} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={`text-sm ${achieved ? 'text-white' : 'text-white'}`}>{m.title}</span>
                      {link && <Badge tone={achieved ? 'lime' : 'muted'}><Icons.Sparkles size={10} /> {skillName(link.skill)}</Badge>}
                      {auto && <Badge tone="lime">Auto</Badge>}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-soft">{m.phase}{achieved && m.date ? ` · ${m.date}` : ''}</div>
                    {link && (
                      <div className="mt-2 flex items-center gap-2">
                        <ProgressBar value={progress} className="h-1.5 flex-1" tone={achieved ? 'lime' : 'blue'} />
                        <span className="shrink-0 text-[11px] font-semibold text-muted">{pct}%</span>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            ))}
            {milestones.length === 0 && <li className="text-xs text-muted-soft">No milestones yet.</li>}
          </ul>
        </Card>
      </div>

      {/* Skill milestones — every tracked skill, auto-driven from the Skills Lab */}
      <Card className="p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime/10 text-lime"><Icons.Sparkles size={16} /></span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white">Skill milestones</h3>
            <p className="text-xs text-muted">{skills.filter((s) => s.pct >= 100).length} / {skills.length} skills mastered · updates live with the Skills Lab</p>
          </div>
        </div>
        {skills.length === 0 ? (
          <p className="mt-4 text-xs text-muted">No skills tracked yet. Add some in the Skills Lab.</p>
        ) : (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {[...skills].sort((a, b) => b.pct - a.pct).map((s) => {
              const done = s.pct >= 100
              const tone = done ? 'lime' : s.pct >= 50 ? 'blue' : 'amber'
              return (
                <div key={s.id} className={`rounded-xl border px-3.5 py-3 ${done ? 'border-lime/40 bg-lime/10' : 'border-line bg-ink-700'}`}>
                  <div className="flex items-center gap-3">
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${done ? 'border-lime bg-lime text-ink-900' : 'border-[#5a6063] text-transparent'}`}><Icons.Check size={13} strokeWidth={3} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm text-white">{s.name}</span>
                        <span className={`shrink-0 text-[11px] font-semibold ${done ? 'text-lime' : 'text-muted'}`}>{s.pct}%</span>
                      </div>
                      <ProgressBar value={s.pct} className="mt-1.5 h-1.5" tone={tone} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </Stagger>
  )
}
