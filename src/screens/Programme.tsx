'use client'

// ============================================================================
// 12-Week Programme — backend-driven (/api/programme) for the current week +
// per-week completion. The phase curriculum (goals/targets) is reference text.
// ============================================================================
import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet, cacheHas } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { Card, CardHeader, Badge, Button, RingProgress, ProgressBar, PageHeader } from '@/components/ui'
import { ProgrammeSkeleton } from '@/components/skeletons'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'

const WEEKDAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const PH: [string, string, string, [number, number]][] = [
  ['Phase 1', 'Weeks 1–4', 'Foundation', [1, 4]],
  ['Phase 2', 'Weeks 5–8', 'Strength & Skill', [5, 8]],
  ['Phase 3', 'Weeks 9–12', 'Consolidation', [9, 12]],
]
const PGOALS = [
  { sk: ['30 sec wall handstand', 'Tuck front lever hold, 5 sec', 'Planche lean, 15 sec'], st: ['8 strict pull-ups', '15 dips', '40 push-ups'] },
  { sk: ['Tuck planche, 8 sec', 'Advanced tuck front lever attempts', '25 sec L-sit'], st: ['10 strict pull-ups', '20 dips', '50 push-ups'] },
  { sk: ['First muscle-up', 'Tuck planche, 10 sec', '2+ min handstand'], st: ['12 strict pull-ups', '25 dips', '60 push-ups'] },
]
const PROG: [string, string][] = [
  ['Foundation', 'Movement quality, base strength, positions'], ['Foundation', 'Volume build on pulls and pushes'], ['Foundation', 'First static holds'], ['Deload', 'Reduce volume, test baselines'],
  ['Strength & Skill', 'Planche lean and front lever tuck density'], ['Strength & Skill', 'Skill quality + strength work'], ['Strength & Skill', 'Advanced tuck attempts'], ['Deload', 'Reduce volume, mobility focus'],
  ['Consolidation', 'Repeat best skill holds with clean form'], ['Consolidation', 'Muscle-up transition attempts'], ['Consolidation', 'Skill testing and combinations'], ['Consolidation', 'Final testing and next-block planning'],
]

interface Week { week: number; completedDays: Record<string, boolean> }

export default function Programme() {
  type PCache = { cur: number; programme: Week[] }
  const c0 = cacheGet<PCache>('programme')
  const [cur, setCur] = useState(c0?.cur ?? 1)
  const [programme, setProgramme] = useState<Week[]>(c0?.programme ?? [])
  const [sel, setSel] = useState(c0?.cur ?? 1)
  const [loading, setLoading] = useState(() => !cacheHas('programme'))

  const load = useCallback(async () => {
    try {
      const r = await api.getProgramme()
      const cw = r.currentWeek ?? 1
      const pg = (r.programme ?? []) as Week[]
      setCur(cw); setProgramme(pg); setSel((s) => (s === (c0?.cur ?? 1) ? cw : s)); cacheSet('programme', { cur: cw, programme: pg })
    } finally { setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { void load() }, [load])

  if (loading && !c0) return <ProgrammeSkeleton />

  const weekCompletion = (w: number) => {
    const pw = programme.find((p) => p.week === w)
    if (!pw) return 0
    return Math.round((WEEKDAY_ORDER.filter((k) => pw.completedDays?.[k]).length / 6) * 100)
  }
  const setCurrent = async (w: number) => {
    setCur(w); cacheSet('programme', { cur: w, programme })
    try { await api.saveProgramme(undefined, w); toast.success(`Current week → ${w}`) } catch { toast.error('Could not update') }
  }

  const pi = sel <= 4 ? 0 : sel <= 8 ? 1 : 2
  const w = PROG[sel - 1]
  const g = PGOALS[pi]
  const completion = sel < cur ? 100 : sel === cur ? weekCompletion(sel) : 0
  const pctAll = Math.round(((cur - 0.5) / 12) * 100)

  return (
    <Stagger className="pb-16">
      <PageHeader title="12-Week Programme" subtitle={`Week ${cur} of 12 · Phase ${pi + 1}. Tap a week to view it.`} />

      {/* overview */}
      <Card className="flex flex-col items-center gap-5 p-5 sm:flex-row">
        <RingProgress value={pctAll} size={96} stroke={9} label={`W${cur}`} />
        <div className="w-full">
          <div className="flex gap-0.5">
            {PROG.map((p, i) => { const n = i + 1, dl = p[0] === 'Deload'; return <span key={n} className={`h-2 flex-1 rounded-sm ${n < cur ? 'bg-[#6FDC20]' : n === cur ? 'bg-lime shadow-[0_0_10px_rgba(161,255,66,0.45)]' : dl ? 'bg-amber-500/30' : 'bg-ink-500'}`} /> })}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-[11.5px] leading-tight text-muted">
            {PH.map((p) => <div key={p[0]} className={cur >= p[3][0] && cur <= p[3][1] ? 'text-lime' : ''}><b className="block text-white">{p[0]}</b>{p[1]}<br />{p[2]}</div>)}
          </div>
        </div>
      </Card>

      {/* week selector */}
      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
        {PROG.map((p, i) => {
          const n = i + 1, done = n < cur, isCur = n === cur, dl = p[0] === 'Deload'
          return (
            <motion.button key={n} onClick={() => setSel(n)} whileTap={{ scale: 0.95 }}
              className={`flex flex-col items-center rounded-xl px-2 py-2.5 transition ${n === sel ? 'border border-lime/50 bg-lime/10' : done ? 'glass-chip border-lime/25' : 'glass-chip hover:border-white/20'}`}>
              <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-soft">Week</span>
              <span className={`text-lg font-bold ${isCur ? 'text-lime' : 'text-white'}`}>{n}</span>
              <span className={`text-[9px] ${dl ? 'text-amber-300' : 'text-muted-soft'}`}>{dl ? 'Deload' : p[0].split(' ')[0]}</span>
              {done && <Icons.Check size={12} className="mt-0.5 text-lime" strokeWidth={3} />}
            </motion.button>
          )
        })}
      </div>

      {/* week detail */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Week {sel}</h3>
            {w[0] === 'Deload' ? <Badge tone="amber">Deload</Badge> : <Badge tone="lime">{w[0]}</Badge>}
          </div>
          <p className="mt-2 text-sm text-muted">{w[1]}</p>
          <div className="mt-4">
            <div className="mb-1 flex items-center justify-between text-xs"><span className="text-muted">Completion</span><b className="text-lime">{completion}%</b></div>
            <ProgressBar value={completion} />
          </div>
          {sel !== cur && <Button variant="outline" size="sm" icon="CalendarRange" className="mt-4" onClick={() => void setCurrent(sel)}>Set as current week</Button>}
        </Card>

        <Card className="p-5"><CardHeader title="Skill milestones" subtitle={PH[pi][2]} icon="Star" className="px-0 pt-0" /><ul className="mt-3 space-y-2 text-sm text-white">{g.sk.map((x) => <li key={x} className="flex gap-2"><Icons.Star size={15} className="mt-0.5 shrink-0 text-lime" />{x}</li>)}</ul></Card>
        <Card className="p-5"><CardHeader title="Strength targets" subtitle="suggested" icon="Dumbbell" className="px-0 pt-0" /><ul className="mt-3 space-y-2 text-sm text-white">{g.st.map((x) => <li key={x} className="flex gap-2"><Icons.Dumbbell size={15} className="mt-0.5 shrink-0 text-lime" />{x}</li>)}</ul></Card>
        <Card className="p-5"><CardHeader title="Upcoming goals" icon="CalendarDays" className="px-0 pt-0" /><ul className="mt-3 space-y-2 text-sm text-white">{PROG.slice(cur, cur + 3).map((x, i) => <li key={i} className="flex gap-2"><Icons.CalendarDays size={15} className="mt-0.5 shrink-0 text-lime" />Week {cur + 1 + i}: {x[0] === 'Deload' ? 'Deload · ' : ''}{x[1]}</li>)}</ul></Card>
      </div>
    </Stagger>
  )
}
