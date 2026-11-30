'use client'

// ============================================================================
// Skills Lab — backend-driven (/api/skills), cached + skeleton. Grid of skill
// cards with progression + progress ring. Opens the detail page per skill.
// ============================================================================
import { useCallback, useEffect, useState } from 'react'
import { Link } from '@/components/router'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Visual } from '@/components/Pose'
import { Card, RingProgress, ProgressBar, PageHeader } from '@/components/ui'
import { SkillsSkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'

interface Skill { id: string; name: string; vis?: string; pct: number; cur: number; pr: string; note: string; steps: string[]; hist: { d: string; t: string }[] }

export default function SkillsLab() {
  const [skills, setSkills] = useState<Skill[]>(() => cacheGet<Skill[]>('skills') ?? [])
  const [loading, setLoading] = useState(() => !cacheHas('skills'))

  const load = useCallback(async () => {
    try { const r = await api.getSkills(); const s = (r.skills ?? []) as Skill[]; setSkills(s); cacheSet('skills', s) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  if (loading && skills.length === 0) return <SkillsSkeleton />

  return (
    <Stagger>
      <PageHeader title="Skills Lab" subtitle="Eight skills, one progression ladder each — open a skill for its full page." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {skills.map((s) => {
          const next = s.steps[s.cur + 1]
          return (
            <Link key={s.id} to={`/skills/${s.id}`}>
              <Card hover className="overflow-hidden">
                <div className="relative h-40 overflow-hidden bg-gradient-to-b from-ink-600 to-ink-800 [&>div]:h-full [&_img]:h-full [&_img]:w-full [&_img]:object-cover [&_svg]:h-full [&_svg]:w-full">
                  <Visual vis={s.vis ?? ''} alt={s.name} />
                  <div className="absolute right-3 top-3"><RingProgress value={s.pct} size={54} stroke={5} label={`${s.pct}%`} /></div>
                </div>
                <div className="p-4">
                  <h3 className="text-sm font-semibold text-white">{s.name}</h3>
                  <dl className="mt-2 space-y-1 text-[12px]">
                    <Row k="Current" v={s.steps[s.cur] ?? '—'} />
                    <Row k="Next" v={next || 'Mastered'} />
                    <Row k="Record" v={s.pr || '—'} />
                  </dl>
                  <ProgressBar value={s.pct} className="mt-3" />
                </div>
              </Card>
            </Link>
          )
        })}
      </div>
    </Stagger>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex items-center justify-between gap-2"><dt className="text-muted">{k}</dt><dd className="min-w-0 truncate font-medium text-white">{v}</dd></div>
}
