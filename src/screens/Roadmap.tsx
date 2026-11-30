'use client'

// ============================================================================
// Long-Term Roadmap — backend-driven (/api/roadmap) for the selected stage +
// the user's achievable milestones. Stage curriculum is reference text.
// ============================================================================
import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { Card, CardHeader, Badge, PageHeader } from '@/components/ui'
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

interface Milestone { id: string; title: string; phase: string; achieved: boolean; date?: string }

export default function Roadmap() {
  type RCache = { sel: number; milestones: Milestone[] }
  const c0 = cacheGet<RCache>('roadmap')
  const [sel, setSel] = useState(c0?.sel ?? 1)
  const [milestones, setMilestones] = useState<Milestone[]>(c0?.milestones ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('roadmap'))

  const load = useCallback(async () => {
    try {
      const r = await api.getRoadmap()
      const s = r.roadmapSel ?? 1, ms = (r.milestones ?? []) as Milestone[]
      setSel(s); setMilestones(ms); cacheSet('roadmap', { sel: s, milestones: ms })
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  if (loading && !c0) return <RoadmapSkeleton />

  const select = (i: number) => { setSel(i); cacheSet('roadmap', { sel: i, milestones }); void api.saveRoadmap(undefined, i) }
  const toggleMs = (id: string) => {
    const next = milestones.map((m) => (m.id === id ? { ...m, achieved: !m.achieved, date: !m.achieved ? new Date().toISOString().slice(0, 10) : undefined } : m))
    setMilestones(next); cacheSet('roadmap', { sel, milestones: next })
    api.saveRoadmap(next, sel).catch(() => toast.error('Could not save'))
  }

  const st = ROADMAP[sel] ?? ROADMAP[0]
  const msDone = milestones.filter((m) => m.achieved).length

  return (
    <Stagger className="pb-16">
      <PageHeader title="Long-Term Roadmap" subtitle="From foundation to opening your own academy — tap a stage." />

      {/* timeline */}
      <Card className="p-5">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {ROADMAP.map((r, i) => {
            const active = i === sel
            const last = i === ROADMAP.length - 1
            return (
              <button key={i} onClick={() => select(i)} className="flex w-28 shrink-0 flex-col items-center text-center">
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

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* stage detail */}
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-white">{st.t}</h2>
            <Badge tone="lime">{st.y}</Badge>
          </div>
          <p className="mt-2 text-sm text-muted">{st.d}</p>
          <h4 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Key focus</h4>
          <ul className="space-y-2 text-sm text-white">
            {st.k.map((k) => <li key={k} className="flex items-center gap-2"><Icons.Crosshair size={15} className="shrink-0 text-lime" />{k}</li>)}
          </ul>
        </Card>

        {/* milestones */}
        <Card className="p-5">
          <CardHeader title="Milestones" subtitle={`${msDone} / ${milestones.length} achieved`} icon="Medal" className="px-0 pt-0" />
          <ul className="mt-4 space-y-2">
            {milestones.map((m) => (
              <li key={m.id}>
                <button onClick={() => toggleMs(m.id)} aria-pressed={m.achieved}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${m.achieved ? 'border-lime/40 bg-lime/10' : 'border-line bg-ink-700 hover:border-line-strong'}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${m.achieved ? 'border-lime bg-lime text-ink-900' : 'border-[#5a6063] text-transparent'}`}><Icons.Check size={13} strokeWidth={3} /></span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${m.achieved ? 'text-white line-through opacity-70' : 'text-white'}`}>{m.title}</span>
                    <span className="block text-[11px] text-muted-soft">{m.phase}{m.achieved && m.date ? ` · ${m.date}` : ''}</span>
                  </span>
                </button>
              </li>
            ))}
            {milestones.length === 0 && <li className="text-xs text-muted-soft">No milestones yet.</li>}
          </ul>
        </Card>
      </div>
    </Stagger>
  )
}
