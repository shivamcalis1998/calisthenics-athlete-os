'use client'

// ============================================================================
// WorkoutMode — full-screen guided trainer, backend-driven.
// Records ACTUAL performance per set (reps / weight / hold seconds), saves a
// workout log to /api/sessions on finish, and logs a metric PR when you beat
// your best (dips, pull-ups, holds…) so the Dashboard + Progress update.
// Exactly one viewport tall; controls always visible.
// ============================================================================
import { useEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icons } from '@/components/icons'
import { cacheSet } from '@/lib/cache'
import { api } from '@/lib/api/client'
import { flattenExercises, firstNum, parseHold, targetLabel, exerciseMetric, genericMetric, type PlanDay, type FlatExercise } from '@/lib/plan'
import type { Skill } from '@/store/types'

const fmt = (s: number) => {
  s = Math.max(0, Math.round(s))
  return ('0' + Math.floor(s / 60)).slice(-2) + ':' + ('0' + (s % 60)).slice(-2)
}
const todayIso = () => new Date().toISOString().slice(0, 10)

function beep(f: number, ms: number) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx(); const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = f; g.gain.value = 0.05; o.connect(g); g.connect(ctx.destination); o.start()
    setTimeout(() => { o.stop(); ctx.close() }, ms)
  } catch { /* no audio */ }
}

interface SetRecord { set: number; reps?: number; weightKg?: number; holdSeconds?: number }
interface SessionExercise { exerciseId?: string | null; name: string; targetReps?: string; targetHold?: string; skipped?: boolean; sets: { reps?: number; holdSeconds?: number; done?: boolean }[] }
interface SessionLog { id: string; date: string; startedAt?: string; exercises: SessionExercise[] }
interface WState {
  i: number; set: number; phase: 'work' | 'rest'; rest: number; restTotal: number
  sw: { running: boolean; base: number; start: number } // hold stopwatch
  records: Record<string, SetRecord[]>; setsDone: Record<string, number>; done: string[]
  t0: number; paused: boolean; pausedAt: number; pausedTotal: number
  fin: boolean; saving: boolean; saved: boolean; prs: string[]; saveErr?: string
  skillAdvances: string[]
  summary?: { secs: number; ex: number; total: number; sets: number }
}

function actualsMeetTarget(exercise: FlatExercise, records: SetRecord[]): boolean {
  if (records.length < exercise.sets) return false
  if (exercise.metric === 'reps') {
    const target = firstNum(exercise.reps)
    return target > 0 && records.slice(0, exercise.sets).every((record) => (record.reps ?? 0) >= target)
  }
  if (exercise.metric === 'hold' || exercise.metric === 'duration') {
    const target = parseHold(exercise.holdSeconds)
    return target > 0 && records.slice(0, exercise.sets).every((record) => (record.holdSeconds ?? 0) >= target)
  }
  return false
}

function loggedMeetsTarget(logged: SessionExercise | undefined, exercise: FlatExercise): boolean {
  if (!logged || logged.skipped || logged.sets.length < exercise.sets) return false
  if (exercise.metric === 'reps') {
    const target = firstNum(logged.targetReps) || firstNum(exercise.reps)
    return target > 0 && logged.sets.every((set) => set.done !== false && (set.reps ?? 0) >= target)
  }
  if (exercise.metric === 'hold' || exercise.metric === 'duration') {
    const target = parseHold(logged.targetHold) || parseHold(exercise.holdSeconds)
    return target > 0 && logged.sets.every((set) => set.done !== false && (set.holdSeconds ?? 0) >= target)
  }
  return false
}

export default function WorkoutMode({
  day, startId, initialDone = [], currentWeek, onPersistDone, onClose,
}: {
  day: PlanDay
  startId?: string
  initialDone?: string[]
  currentWeek?: number
  onPersistDone: (ids: string[]) => void
  onClose: () => void
}) {
  const list: FlatExercise[] = flattenExercises(day)
  const [, force] = useReducer((x) => x + 1, 0)
  const [showList, setShowList] = useState(false)
  // editable actuals for the current set
  const [actReps, setActReps] = useState('')
  const [actWeight, setActWeight] = useState('')
  const [actHold, setActHold] = useState('')
  const lastT = useRef(0)

  const startIdx = startId ? Math.max(0, list.findIndex((e) => e.id === startId)) : 0
  const W = useRef<WState>({
    i: startIdx, set: 1, phase: 'work', rest: 0, restTotal: 0,
    sw: { running: false, base: 0, start: 0 },
    records: {}, setsDone: {}, done: [...initialDone.filter((id) => list.some((e) => e.id === id))],
    t0: Date.now(), paused: false, pausedAt: 0, pausedTotal: 0,
    fin: false, saving: false, saved: false, prs: [], skillAdvances: [],
  })
  const savedRef = useRef(false)
  const closeRef = useRef<() => void>(() => onClose())

  // Prefill the inputs for an exercise: show the LAST value you already logged
  // for it (so going back shows your real numbers), else the plan's target.
  const resetActuals = (ex?: FlatExercise) => {
    W.current.sw = { running: false, base: 0, start: 0 }
    if (!ex) return
    const recs = W.current.records[ex.id] ?? []
    const last = recs[recs.length - 1]
    if (ex.metric === 'reps' || ex.metric === 'distance') {
      setActReps(last?.reps != null ? String(last.reps) : (firstNum(ex.reps) ? String(firstNum(ex.reps)) : ''))
      setActWeight(last?.weightKg != null ? String(last.weightKg) : (ex.weightKg ? String(ex.weightKg) : ''))
      setActHold('')
    } else {
      setActHold(last?.holdSeconds != null ? String(last.holdSeconds) : (parseHold(ex.holdSeconds) ? String(parseHold(ex.holdSeconds)) : ''))
      setActReps(''); setActWeight('')
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { resetActuals(list[startIdx]) }, [])

  const elapsed = () => { const w = W.current; const now = w.paused ? w.pausedAt : Date.now(); return Math.floor((now - w.t0 - w.pausedTotal) / 1000) }
  const swElapsed = () => { const s = W.current.sw; return s.base + (s.running ? (Date.now() - s.start) / 1000 : 0) }

  useEffect(() => {
    const id = setInterval(() => {
      const w = W.current
      if (w.fin || w.paused) { force(); return }
      if (w.phase === 'rest') {
        const now = Date.now()
        if (now - lastT.current >= 950) { lastT.current = now; w.rest--; if (w.rest <= 0) { beep(880, 180); w.phase = 'work'; w.set++ } }
      }
      force()
    }, 250)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [])

  const curIsTimed = () => { const e = list[W.current.i]; return e && (e.metric === 'hold' || e.metric === 'duration') }

  // held seconds currently showing (stopwatch while running, else the input/target)
  const heldNow = () => {
    const w = W.current
    if (w.sw.running || w.sw.base > 0) return Math.round(swElapsed())
    const e = list[w.i]
    return actHold !== '' ? Number(actHold) : parseHold(e?.holdSeconds)
  }
  const toggleStopwatch = () => {
    const s = W.current.sw
    if (s.running) { s.base += (Date.now() - s.start) / 1000; s.running = false; setActHold(String(Math.round(s.base))) }
    else { s.start = Date.now(); s.running = true }
    force()
  }

  function completeSet() {
    const w = W.current, cur = list[w.i]
    if (!cur) return
    const rec: SetRecord = { set: w.set }
    if (cur.metric === 'reps' || cur.metric === 'distance') {
      rec.reps = Number(actReps) || firstNum(cur.reps) || 0
      if (actWeight) rec.weightKg = Number(actWeight) || undefined
    } else {
      rec.holdSeconds = heldNow() || 0
    }
    ;(w.records[cur.id] ??= []).push(rec)
    w.setsDone[cur.id] = Math.max(w.setsDone[cur.id] || 0, w.set)

    if (w.set >= cur.sets) {
      if (!w.done.includes(cur.id)) w.done.push(cur.id)
      onPersistDone([...w.done])
      if (w.i < list.length - 1) { w.i++; w.set = 1; w.phase = 'work'; resetActuals(list[w.i]); force() }
      else { void finish() }
      return
    }
    // next set of same exercise
    if (cur.restSeconds > 0) { w.phase = 'rest'; w.rest = w.restTotal = cur.restSeconds; lastT.current = Date.now() }
    else { w.set++ }
    W.current.sw = { running: false, base: 0, start: 0 }
    force()
  }

  async function autoAdvanceSkills(savedSessionId: string): Promise<string[]> {
    const tagged = list.filter((exercise) => exercise.skillTag)
    if (!tagged.length) return []
    const [skillData, sessionData] = await Promise.all([api.getSkills(), api.getSessions()])
    const skills = (skillData.skills ?? []) as Skill[]
    const previousLogs = ((sessionData.logs ?? []) as SessionLog[])
      .filter((log) => log.id !== savedSessionId)
      .sort((a, b) => (b.startedAt ?? b.date).localeCompare(a.startedAt ?? a.date))
    const advances: string[] = []
    const updated = skills.map((skill) => {
      const stepIndex = Math.max(0, Math.min(skill.cur, skill.steps.length))
      if (stepIndex >= skill.steps.length) return skill
      const linked = tagged.filter((exercise) => exercise.skillTag === skill.id)
      if (!linked.length || !linked.every((exercise) => actualsMeetTarget(exercise, W.current.records[exercise.id] ?? []))) return skill
      const previous = previousLogs.find((log) => linked.some((exercise) => log.exercises.some((logged) => logged.exerciseId === exercise.id || logged.name.trim().toLowerCase() === exercise.name.trim().toLowerCase())))
      if (!previous || !linked.every((exercise) => {
        const logged = previous.exercises.find((item) => item.exerciseId === exercise.id || item.name.trim().toLowerCase() === exercise.name.trim().toLowerCase())
        return loggedMeetsTarget(logged, exercise)
      })) return skill

      const nextStep = stepIndex + 1
      const result = linked.map((exercise) => {
        const records = W.current.records[exercise.id] ?? []
        const best = records.reduce((max, record) => Math.max(max, exercise.metric === 'reps' ? record.reps ?? 0 : record.holdSeconds ?? 0), 0)
        return `${exercise.name}: ${best}${exercise.metric === 'reps' ? ' reps' : ' sec'}`
      }).join(', ')
      advances.push(`${skill.name}: ${skill.steps[stepIndex]} → ${skill.steps[nextStep] ?? 'Mastered'}`)
      return {
        ...skill,
        cur: nextStep,
        pct: Math.round((nextStep / skill.steps.length) * 100),
        pr: result,
        hist: [...(skill.hist ?? []), {
          d: todayIso(),
          t: `${skill.steps[stepIndex]} auto-completed after two target sessions — ${result}`,
        }],
      }
    })
    if (advances.length) {
      await api.saveSkills(updated)
      cacheSet('skills', updated)
    }
    return advances
  }

  // Save the session (guarded so it only persists once). Called by Finish and
  // also when closing the trainer, so completed sets/times are never lost.
  async function persistSession() {
    const w = W.current
    if (savedRef.current) return
    if (Object.keys(w.records).length === 0) return // nothing logged → nothing to save
    savedRef.current = true
    const secs = elapsed()
    const exercises = list.map((e) => {
      const recs = w.records[e.id] ?? []
      return {
        exerciseId: e.id, name: e.name, metric: e.metric,
        targetReps: e.reps, targetHold: e.holdSeconds,
        skipped: recs.length === 0,
        sets: recs.map((r) => ({ reps: r.reps, weightKg: r.weightKg, holdSeconds: r.holdSeconds, done: true })),
      }
    })
    const totalSets = Object.values(w.setsDone).reduce((a, b) => a + b, 0)
    const totalReps = list.reduce((a, e) => a + (w.records[e.id] ?? []).reduce((s, r) => s + (r.reps || 0), 0), 0)
    const totalVolumeKg = list.reduce((a, e) => a + (w.records[e.id] ?? []).reduce((s, r) => s + (r.reps || 0) * (r.weightKg || 0), 0), 0)
    try {
      const saved = await api.saveSession({
        date: todayIso(), startedAt: new Date(w.t0).toISOString(), finishedAt: new Date().toISOString(),
        dayKey: day.key, title: day.title, durationSeconds: secs, exercises, totalSets, totalReps, totalVolumeKg, prs: [],
      })
      try { w.skillAdvances = await autoAdvanceSkills(saved.id) } catch { /* non-fatal */ }
      w.prs = await recordPRs()
      if (currentWeek && w.done.length > 0) {
        try { await api.markProgrammeDay(currentWeek, day.key, 'completed') } catch { /* non-fatal */ }
      }
    } catch (e) {
      w.saveErr = e instanceof Error ? e.message : 'Could not save session.'
      savedRef.current = false // allow a retry
    }
  }

  async function finish() {
    const w = W.current
    w.fin = true
    onPersistDone([...w.done])
    w.summary = { secs: elapsed(), ex: w.done.length, total: list.length, sets: Object.values(w.setsDone).reduce((a, b) => a + b, 0) }
    w.saving = true; force()
    await persistSession()
    w.saving = false; w.saved = true; force()
  }

  // Closing the trainer saves any completed sets first (partial workouts count).
  const handleClose = () => {
    if (!savedRef.current && Object.keys(W.current.records).length > 0) {
      void persistSession().finally(onClose)
    } else {
      onClose()
    }
  }
  closeRef.current = handleClose

  // Record a personal best for EVERY exercise logged this session. Built-in
  // movements (push-ups, pull-ups, holds…) map to catalog metrics so the
  // Dashboard tiles update; anything else gets its own auto-created metric so a
  // new best still shows up in the Progress tracker. A best is only saved when
  // it beats your previous best for that exercise.
  async function recordPRs(): Promise<string[]> {
    const prs: string[] = []
    try {
      const m = await api.getMetrics() // { entries: [{metricId, value, date}] }
      const best: Record<string, number> = {}
      for (const en of m.entries as { metricId: string; value: number }[]) {
        best[en.metricId] = Math.max(best[en.metricId] ?? -Infinity, en.value)
      }
      for (const e of list) {
        const recs = W.current.records[e.id] ?? []
        if (recs.length === 0) continue // not performed this session
        const mapped = exerciseMetric(e)
        const gen = mapped ? null : genericMetric(e)
        const id = mapped ? mapped.id : gen!.id
        const kind = mapped ? mapped.kind : gen!.kind
        const unit = mapped ? (mapped.kind === 'sec' ? 's' : ' reps') : (gen!.unit ? ` ${gen!.unit}` : '')
        const mine = recs.reduce((mx, r) => Math.max(mx, kind === 'reps' ? (r.reps || 0) : (r.holdSeconds || 0)), 0)
        if (mine <= 0) continue
        const prev = best[id]
        if (prev === undefined || mine > prev) {
          // Make sure a definition exists for custom exercises so the Progress
          // tracker can label the metric (built-in ones already have one).
          if (gen) {
            try {
              await api.ensureMetricDef({ id: gen.id, label: gen.label, unit: gen.unit, category: gen.category, higherIsBetter: gen.higherIsBetter })
            } catch { /* non-fatal — entry still saves */ }
          }
          await api.addMetricEntry({ metricId: id, date: todayIso(), value: mine })
          best[id] = mine
          prs.push(`${e.name}: ${mine}${unit}`)
        }
      }
    } catch { /* non-fatal */ }
    return prs
  }

  // Resume an exercise at its next un-done set (or last set if fully done).
  const goTo = (i: number) => { const w = W.current; w.i = i; w.set = Math.min((w.setsDone[list[i].id] || 0) + 1, list[i].sets); w.phase = 'work'; resetActuals(list[i]); force() }
  const nav = (d: number) => { const ni = W.current.i + d; if (ni < 0 || ni >= list.length) return; goTo(ni) }
  const jump = (i: number) => { goTo(i); setShowList(false) }
  const pause = () => { const w = W.current; if (w.paused) { w.pausedTotal += Date.now() - w.pausedAt; w.paused = false } else { w.paused = true; w.pausedAt = Date.now() } force() }

  const w = W.current
  const donePct = Math.round((list.filter((x) => w.done.includes(x.id)).length / Math.max(1, list.length)) * 100)

  // ---- Finish summary ------------------------------------------------------
  if (w.fin && w.summary) {
    const sm = w.summary
    return createPortal(
      <Shell>
        <div className="mx-auto flex h-full w-full max-w-lg flex-col px-5 py-6">
          <div className="flex shrink-0 flex-col items-center text-center">
            <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-lime/15 text-lime"><Icons.Trophy size={28} /></span>
            <span className="text-[11px] font-bold uppercase tracking-widest text-lime">Workout complete</span>
            <h2 className="mt-1 text-2xl font-bold text-white">{day.title}</h2>
            <p className="mt-1 text-sm text-muted">
              {w.saving ? 'Saving your session…' : w.saveErr ? w.saveErr : sm.ex === sm.total ? 'Saved. Every exercise finished.' : `Saved — ${sm.total - sm.ex} exercise(s) left open.`}
            </p>
            <div className="mt-4 grid w-full grid-cols-3 gap-3">
              {[['Total time', fmt(sm.secs)], ['Exercises', `${sm.ex}/${sm.total}`], ['Sets logged', String(sm.sets)]].map(([l, v]) => (
                <div key={l} className="rounded-2xl border border-line bg-ink-700 p-4">
                  <div className="text-xl font-bold text-white">{v}</div>
                  <div className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-soft">{l}</div>
                </div>
              ))}
            </div>
            {w.prs.length > 0 && (
              <div className="mt-4 w-full rounded-2xl border border-lime/30 bg-lime/10 p-3 text-left">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lime"><Icons.TrendingUp size={14} /> New personal bests</div>
                <ul className="space-y-0.5 text-sm text-white">{w.prs.map((p) => <li key={p}>• {p}</li>)}</ul>
              </div>
            )}
          </div>
          {w.skillAdvances.length > 0 && (
            <div className="mt-4 w-full rounded-2xl border border-lime/30 bg-lime/10 p-3 text-left">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lime"><Icons.Sparkles size={14} /> Skill progression unlocked</div>
              <ul className="space-y-0.5 text-sm text-white">{w.skillAdvances.map((step) => <li key={step}>{step}</li>)}</ul>
            </div>
          )}
          <ul className="mt-5 min-h-0 flex-1 space-y-1.5 overflow-y-auto text-left">
            {list.map((e) => {
              const dn = w.done.includes(e.id)
              const recs = w.records[e.id] ?? []
              const detail = recs.length
                ? recs.map((r) => (r.holdSeconds != null ? `${r.holdSeconds}s` : `${r.reps ?? 0}${r.weightKg ? `×${r.weightKg}kg` : ''}`)).join(', ')
                : '—'
              return (
                <li key={e.id} className="flex items-center gap-2.5 rounded-xl border border-line bg-ink-700/60 px-3 py-2">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${dn ? 'bg-lime text-ink-900' : 'bg-ink-500 text-muted-soft'}`}>
                    {dn ? <Icons.Check size={13} strokeWidth={3} /> : <Icons.X size={13} />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-white">{e.name}</span>
                  <span className="shrink-0 text-[11px] text-muted-soft">{detail}</span>
                </li>
              )
            })}
          </ul>
          <button onClick={onClose} disabled={w.saving} className="mt-5 inline-flex h-12 shrink-0 items-center justify-center gap-2 self-center rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 px-7 text-sm font-bold text-ink-900 shadow-go transition hover:brightness-105 disabled:opacity-50">
            {w.saving ? 'Saving…' : 'Done'} {!w.saving && <Icons.Check size={16} strokeWidth={3} />}
          </button>
        </div>
      </Shell>,
      document.body,
    )
  }

  const cur = list[w.i]
  if (!cur) {
    return createPortal(
      <Shell><div className="flex h-full items-center justify-center px-6 text-center"><div><p className="text-sm text-muted">This day has no exercises yet.</p><button onClick={onClose} className="mt-4 rounded-xl border border-line-strong bg-ink-600 px-5 py-2.5 text-sm font-semibold text-white">Close</button></div></div></Shell>,
      document.body,
    )
  }

  const next = list[w.i + 1]
  const isTimed = curIsTimed()
  const R = 52, C = 2 * Math.PI * R

  const stepList = (
    <ol className="space-y-1">
      {list.map((e, i) => {
        const dn = w.done.includes(e.id)
        return (
          <li key={e.id}>
            <button onClick={() => jump(i)} className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${i === w.i ? 'border-lime/40 bg-lime/10' : 'border-transparent hover:bg-ink-600'}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${dn ? 'bg-lime text-ink-900' : i === w.i ? 'border-2 border-lime text-lime' : 'bg-ink-500 text-muted-soft'}`}>{dn ? <Icons.Check size={13} strokeWidth={3} /> : i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-white">{e.name}</span><span className="block truncate text-[11px] text-muted">{e.sectionName} · {e.sets} × {targetLabel(e)}</span></span>
            </button>
          </li>
        )
      })}
    </ol>
  )

  return createPortal(
    <Shell>
      <div className="flex h-full min-h-0 flex-col">
        {/* Top bar */}
        <header className="flex shrink-0 items-center gap-3 border-b border-white/10 bg-white/5 px-4 py-3 backdrop-blur-xl sm:px-6">
          <button onClick={handleClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-ink-700 text-muted hover:text-white"><Icons.X size={18} /></button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-semibold uppercase tracking-widest text-lime">{day.label} · {day.title}</div>
            <div className="truncate text-sm font-semibold text-white">Exercise {w.i + 1} of {list.length}</div>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-line bg-ink-700 px-3 py-1.5 font-mono text-sm font-semibold text-white tabular-nums"><Icons.Clock size={15} className="text-lime" /> {fmt(elapsed())}</div>
          <button onClick={pause} className="hidden h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-ink-600 px-3 text-xs font-semibold text-white hover:brightness-125 sm:inline-flex">{w.paused ? <Icons.Play size={14} /> : <Icons.Pause size={14} />}{w.paused ? 'Resume' : 'Pause'}</button>
          <button onClick={() => setShowList(true)} aria-label="Steps" className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-ink-700 text-muted hover:text-white lg:hidden"><Icons.ListChecks size={18} /></button>
        </header>

        <div className="h-1 shrink-0 bg-ink-600"><div className="h-full bg-gradient-to-r from-lime-500 to-lime-300 transition-all duration-500" style={{ width: `${donePct}%` }} /></div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Main */}
          <main className="flex min-h-0 min-w-0 flex-1 flex-col items-center overflow-hidden px-4 py-4 sm:px-8">
            <div className="flex h-full w-full max-w-md flex-col items-center">
              <div className="relative w-full min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl">
                {cur.imageUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={cur.imageUrl} alt={cur.name} className="h-full w-full object-contain" />
                  : <div className="flex h-full w-full items-center justify-center text-muted-soft"><Icons.Dumbbell size={48} /></div>}
                <span className="absolute left-3 top-3 rounded-full border border-lime/30 bg-black/50 px-2.5 py-1 text-[11px] font-semibold text-lime backdrop-blur">{cur.sectionName}</span>
              </div>

              <h2 className="mt-3 shrink-0 text-center text-xl font-bold tracking-tight text-white sm:text-2xl">{cur.name}</h2>
              <p className="mt-1 shrink-0 text-center text-sm text-muted">Set <b className="text-white">{w.set}</b> of {cur.sets} · target <b className="text-white">{targetLabel(cur)}</b></p>

              <div className="mt-2.5 flex shrink-0 items-center justify-center gap-1.5">
                {Array.from({ length: cur.sets }).map((_, k) => { const n = k + 1; const ok = n < w.set || (w.setsDone[cur.id] || 0) >= n; return <span key={k} className={`h-2 rounded-full transition-all ${ok ? 'w-6 bg-lime' : n === w.set ? 'w-6 bg-white/70' : 'w-2 bg-ink-500'}`} /> })}
              </div>

              {/* action area */}
              <div className="mt-4 w-full shrink-0">
                {w.phase === 'rest' ? (
                  <div className="flex flex-col items-center">
                    <div className="relative h-28 w-28">
                      <svg viewBox="0 0 120 120" className="-rotate-90"><circle cx={60} cy={60} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={9} /><circle cx={60} cy={60} r={R} fill="none" stroke="#80F02A" strokeWidth={9} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - w.rest / (w.restTotal || 1))} style={{ transition: 'stroke-dashoffset 1s linear' }} /></svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-[10px] font-bold uppercase tracking-widest text-muted">Rest</span><span className="font-mono text-xl font-bold text-white tabular-nums">{fmt(w.rest)}</span></div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button onClick={() => { w.rest += 15; w.restTotal += 15; force() }} className="h-10 rounded-xl border border-line-strong bg-ink-600 px-4 text-sm font-semibold text-white hover:brightness-125">+15s</button>
                      <button onClick={() => { w.rest += 30; w.restTotal += 30; force() }} className="h-10 rounded-xl border border-line-strong bg-ink-600 px-4 text-sm font-semibold text-white hover:brightness-125">+30s</button>
                      <button onClick={() => { w.phase = 'work'; w.set++; force() }} className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 px-4 text-sm font-bold text-ink-900 shadow-go hover:brightness-105">Skip rest <Icons.SkipForward size={15} /></button>
                    </div>
                  </div>
                ) : isTimed ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="font-mono text-5xl font-bold tabular-nums text-white">{fmt(heldNow())}</div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button onClick={toggleStopwatch} className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition ${w.sw.running ? 'border border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25' : 'border border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'}`}>
                        {w.sw.running ? <><Icons.Pause size={16} /> Stop</> : <><Icons.Timer size={16} /> Start timer</>}
                      </button>
                      <span className="text-xs text-muted">or</span>
                      <div className="flex h-11 items-center gap-1 rounded-xl border border-line-strong bg-ink-600 px-2 focus-within:border-lime/50">
                        <input type="number" min={0} value={actHold} onChange={(e) => setActHold(e.target.value)} disabled={w.sw.running} aria-label="Seconds held" className="h-full w-14 bg-transparent text-center text-base font-semibold text-white outline-none disabled:opacity-50" />
                        <span className="text-xs text-muted">sec</span>
                      </div>
                    </div>
                    <button onClick={completeSet} className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go transition hover:-translate-y-px hover:brightness-105">Complete set {w.set} <Icons.Check size={16} strokeWidth={3} /></button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button onClick={() => setActReps(String(Math.max(0, (Number(actReps) || 0) - 1)))} aria-label="Decrease reps" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-ink-600 text-white hover:brightness-125"><Icons.Minus size={18} /></button>
                      <div className="flex h-11 w-[72px] items-center justify-center rounded-xl border border-line-strong bg-ink-600 focus-within:border-lime/50">
                        <input type="number" min={0} value={actReps} onChange={(e) => setActReps(e.target.value)} aria-label="Reps" className="h-full w-full bg-transparent text-center text-2xl font-bold text-white outline-none" />
                      </div>
                      <button onClick={() => setActReps(String((Number(actReps) || 0) + 1))} aria-label="Increase reps" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-ink-600 text-white hover:brightness-125"><Icons.Plus size={18} /></button>
                      <span className="px-0.5 text-xs font-medium uppercase tracking-wide text-muted">reps</span>
                      <div className="flex h-11 items-center gap-1 rounded-xl border border-line-strong bg-ink-600 px-2 focus-within:border-lime/50">
                        <input type="number" min={0} value={actWeight} onChange={(e) => setActWeight(e.target.value)} placeholder="0" aria-label="Added weight (kg)" className="h-full w-12 bg-transparent text-center text-base font-semibold text-white outline-none placeholder:text-muted-soft" />
                        <span className="text-xs text-muted">kg</span>
                      </div>
                    </div>
                    <button onClick={completeSet} className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go transition hover:-translate-y-px hover:brightness-105">Complete set {w.set} <Icons.Check size={16} strokeWidth={3} /></button>
                  </div>
                )}
              </div>

              <div className="mt-3 flex w-full shrink-0 items-center justify-between text-xs text-muted">
                <button onClick={() => nav(-1)} disabled={w.i === 0} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-white disabled:opacity-30"><Icons.ChevronLeft size={16} />Prev</button>
                <span className="truncate px-2 text-center">{next ? <>Next: <b className="text-white">{next.name}</b></> : 'Last exercise'}</span>
                <button onClick={() => nav(1)} disabled={!next} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-white disabled:opacity-30">Next<Icons.ChevronRight size={16} /></button>
              </div>
            </div>
          </main>

          {/* Aside (desktop) */}
          <aside className="hidden w-[320px] shrink-0 flex-col border-l border-white/10 bg-white/[0.03] backdrop-blur-xl lg:flex">
            <div className="flex items-center justify-between px-4 py-3"><h4 className="text-sm font-semibold text-white">Exercises</h4><span className="text-xs font-semibold text-lime">{donePct}% done</span></div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3">{stepList}</div>
            <div className="border-t border-line/60 p-3"><button onClick={() => void finish()} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go hover:brightness-105">Finish workout <Icons.Flag size={15} /></button></div>
          </aside>
        </div>

        <div className="shrink-0 border-t border-line/60 p-3 lg:hidden"><button onClick={() => void finish()} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go hover:brightness-105">Finish workout <Icons.Flag size={15} /></button></div>
      </div>

      {showList && (
        <div className="absolute inset-0 z-10 flex flex-col bg-ink-900/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3"><h4 className="text-sm font-semibold text-white">Exercises · {donePct}% done</h4><button onClick={() => setShowList(false)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-ink-700 text-muted"><Icons.X size={18} /></button></div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">{stepList}</div>
        </div>
      )}
    </Shell>,
    document.body,
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[100] overflow-hidden bg-gradient-to-b from-ink-800 to-ink-900 animate-fade-in" role="dialog" aria-modal="true">
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden">{children}</div>
    </div>
  )
}
