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
interface SessionExercise { exerciseId?: string | null; name: string; targetSets?: number; targetReps?: string; targetHold?: string; skipped?: boolean; sets: { reps?: number; holdSeconds?: number; done?: boolean }[] }
interface SessionLog { id: string; date: string; startedAt?: string; exercises: SessionExercise[] }
interface WState {
  i: number; set: number; phase: 'work' | 'rest'; rest: number; restTotal: number
  sw: { running: boolean; remaining: number; endAt: number; targetSeconds: number; pausedByWorkout: boolean }
  records: Record<string, SetRecord[]>; setsDone: Record<string, number>; done: string[]
  t0: number; paused: boolean; pausedAt: number; pausedTotal: number
  fin: boolean; saving: boolean; saved: boolean; prs: string[]; saveErr?: string
  skillAdvances: string[]
  notice?: string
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
    sw: { running: false, remaining: 0, endAt: 0, targetSeconds: 0, pausedByWorkout: false },
    records: {}, setsDone: {}, done: [...initialDone.filter((id) => list.some((e) => e.id === id))],
    t0: Date.now(), paused: false, pausedAt: 0, pausedTotal: 0,
    fin: false, saving: false, saved: false, prs: [], skillAdvances: [],
  })
  const savedRef = useRef(false)
  const closeRef = useRef<() => void>(() => onClose())

  // Prefill the inputs for an exercise: show the LAST value you already logged
  // for it (so going back shows your real numbers), else the plan's target.
  const resetActuals = (ex?: FlatExercise) => {
    W.current.sw = { running: false, remaining: 0, endAt: 0, targetSeconds: 0, pausedByWorkout: false }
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
  const holdRemaining = () => {
    const timer = W.current.sw
    return timer.running ? Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000)) : timer.remaining
  }

  useEffect(() => {
    const id = setInterval(() => {
      const w = W.current
      if (w.fin || w.paused) { force(); return }
      if (w.phase === 'rest') {
        const now = Date.now()
        if (now - lastT.current >= 950) { lastT.current = now; w.rest--; if (w.rest <= 0) { beep(880, 180); w.phase = 'work'; w.set++; w.notice = undefined } }
      }
      if (w.sw.running) {
        w.sw.remaining = Math.max(0, Math.ceil((w.sw.endAt - Date.now()) / 1000))
        if (w.sw.remaining === 0) {
          const heldFor = w.sw.targetSeconds
          w.sw.running = false
          w.notice = `Set ${w.set} complete · logged automatically`
          beep(1040, 260)
          completeSet(heldFor)
          return
        }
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

  // Remaining time while the target countdown is active; actual held time otherwise.
  const heldNow = () => {
    const w = W.current
    if (w.sw.running || w.sw.remaining > 0) return holdRemaining()
    const e = list[w.i]
    return actHold !== '' ? Number(actHold) : parseHold(e?.holdSeconds)
  }
  const toggleHoldTimer = () => {
    const w = W.current, timer = w.sw
    w.notice = undefined
    if (timer.running) {
      timer.remaining = holdRemaining()
      timer.running = false
    } else {
      const seconds = Math.round(Number(actHold) || parseHold(list[w.i]?.holdSeconds))
      if (seconds <= 0) return
      timer.targetSeconds = timer.remaining > 0 ? timer.targetSeconds : seconds
      timer.remaining = timer.remaining > 0 ? timer.remaining : seconds
      timer.endAt = Date.now() + timer.remaining * 1000
      timer.running = true
    }
    force()
  }

  function completeSet(autoHeldSeconds?: number) {
    const w = W.current, cur = list[w.i]
    if (!cur) return
    if (autoHeldSeconds == null) w.notice = undefined
    const rec: SetRecord = { set: w.set }
    if (cur.metric === 'reps' || cur.metric === 'distance') {
      rec.reps = Number(actReps) || firstNum(cur.reps) || 0
      if (actWeight) rec.weightKg = Number(actWeight) || undefined
    } else {
      rec.holdSeconds = autoHeldSeconds ?? (heldNow() || 0)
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
    W.current.sw = { running: false, remaining: 0, endAt: 0, targetSeconds: 0, pausedByWorkout: false }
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
        targetSets: e.sets, targetReps: e.reps, targetHold: e.holdSeconds,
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
  const pause = () => {
    const w = W.current
    if (w.paused) {
      w.pausedTotal += Date.now() - w.pausedAt
      w.paused = false
      if (w.sw.pausedByWorkout && w.sw.remaining > 0) {
        w.sw.endAt = Date.now() + w.sw.remaining * 1000
        w.sw.running = true
        w.sw.pausedByWorkout = false
      }
    } else {
      w.paused = true
      w.pausedAt = Date.now()
      if (w.sw.running) {
        w.sw.remaining = holdRemaining()
        w.sw.running = false
        w.sw.pausedByWorkout = true
      }
    }
    force()
  }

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

  const targetSeconds = Number(actHold) || parseHold(cur.holdSeconds)
  const countdown = w.sw.running || w.sw.remaining > 0 ? holdRemaining() : targetSeconds
  const setProgress = (w.setsDone[cur.id] || 0) / Math.max(1, cur.sets)

  return createPortal(
    <Shell>
      <div className="relative flex h-full min-h-0 flex-col bg-[radial-gradient(ellipse_at_top,_rgba(128,240,42,0.08),_transparent_48%)]">
        <header className="z-[1] flex shrink-0 items-center gap-2.5 border-b border-white/10 bg-ink-900/90 px-3 py-3 backdrop-blur-xl sm:gap-4 sm:px-6">
          <button onClick={handleClose} aria-label="Exit workout" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-white/[0.04] text-muted transition hover:text-white"><Icons.X size={19} /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-lime">{day.label} · {day.title}</p>
            <p className="truncate text-sm font-semibold text-white">Exercise {w.i + 1} <span className="font-normal text-muted">of {list.length}</span></p>
          </div>
          <div aria-label={`Workout elapsed time ${fmt(elapsed())}`} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-white/[0.04] px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
            <Icons.Clock size={14} className="text-lime" />
            <span><span className="block text-[8px] font-semibold uppercase tracking-wider text-muted">Workout</span><span className="block font-mono text-xs font-bold leading-none tabular-nums text-white sm:text-sm">{fmt(elapsed())}</span></span>
          </div>
          <button onClick={pause} aria-label={w.paused ? 'Resume workout' : 'Pause workout'} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line-strong bg-white/[0.06] px-2.5 text-xs font-semibold text-white transition hover:bg-white/10 sm:px-3">
            {w.paused ? <Icons.Play size={15} className="text-lime" /> : <Icons.Pause size={15} className="text-lime" />}<span className="hidden sm:inline">{w.paused ? 'Resume' : 'Pause'}</span>
          </button>
          <button onClick={() => setShowList(true)} aria-label="Open workout plan" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-white/[0.04] text-muted transition hover:text-white"><Icons.ListChecks size={18} /></button>
        </header>

        <div className="h-1 shrink-0 bg-white/[0.06]"><div className="h-full bg-gradient-to-r from-lime-500 to-lime-300 transition-all duration-500" style={{ width: `${donePct}%` }} /></div>

        {w.notice && <div role="status" className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-2xl items-center gap-2 rounded-xl border border-lime/25 bg-lime/10 px-3 py-2 text-xs font-semibold text-lime"><Icons.CheckCircle2 size={15} />{w.notice}</div>}

        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-6">
          <div className="mx-auto flex w-full max-w-xl flex-col">
            <div className="mb-3 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
              <span>Now training</span>
              <span className="rounded-full border border-line bg-white/[0.04] px-2.5 py-1 text-white">{cur.sectionName}</span>
            </div>
            <div className="relative h-36 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#20251e] via-[#151816] to-[#0d0f10] shadow-2xl sm:h-48">
              {cur.imageUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={cur.imageUrl} alt={cur.name} className="h-full w-full object-cover opacity-90" />
                : <div className="flex h-full w-full items-center justify-center text-white/20"><Icons.Dumbbell size={48} strokeWidth={1.5} /></div>}
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
              <span className="absolute bottom-3 left-4 text-xs font-medium text-white/80">{day.title}</span>
              <span className="absolute bottom-3 right-4 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">{w.i + 1} / {list.length}</span>
            </div>

            <div className="mt-4 text-center">
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{cur.name}</h2>
              <p className="mt-1.5 text-sm text-muted">Set <b className="text-white">{w.set}</b> of {cur.sets}<span className="px-2 text-white/20">·</span>Target <b className="text-white">{targetLabel(cur)}</b></p>
              <div className="mx-auto mt-3 flex max-w-[180px] gap-1.5" aria-label={`${Math.round(setProgress * 100)} percent of sets completed`}>
                {Array.from({ length: cur.sets }).map((_, k) => { const n = k + 1; const ok = (w.setsDone[cur.id] || 0) >= n; return <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors ${ok ? 'bg-lime' : n === w.set ? 'bg-white/70' : 'bg-white/15'}`} /> })}
              </div>
            </div>

            <section className="mt-3 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.025] px-3.5 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-lime"><Icons.ChevronRight size={19} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">{next ? 'Up next' : 'Workout finish'}</p>
                <p className="truncate text-sm font-semibold text-white">{next ? next.name : 'Last exercise — you are nearly there'}</p>
              </div>
              {next && <span className="shrink-0 text-[10px] text-muted">{targetLabel(next)}</span>}
            </section>

            <section className="mt-5 rounded-2xl border border-white/10 bg-white/[0.045] p-4 shadow-xl sm:p-5">
              {w.phase === 'rest' ? (
                <div className="flex flex-col items-center text-center">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Rest before next set</p>
                  <div className="mt-2 font-mono text-5xl font-bold tabular-nums tracking-tight text-white">{fmt(w.rest)}</div>
                  <p className="mt-1 text-xs text-muted">Your next set starts automatically at zero.</p>
                  <div className="mt-4 flex w-full gap-2">
                    <button onClick={() => { w.rest += 15; w.restTotal += 15; force() }} className="h-10 flex-1 rounded-xl border border-line-strong bg-white/[0.04] text-sm font-semibold text-white transition hover:bg-white/10">+15 sec</button>
                    <button onClick={() => { w.phase = 'work'; w.set++; w.notice = undefined; force() }} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go transition hover:brightness-105">Start set {w.set + 1}<Icons.SkipForward size={15} /></button>
                  </div>
                </div>
              ) : isTimed ? (
                <div className="flex flex-col items-center text-center">
                  <div className="flex w-full items-start justify-between gap-3 text-left">
                    <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Hold timer</p><p className="mt-1 text-xs text-muted">Timer completion logs this set for you.</p></div>
                    <label className="flex shrink-0 flex-col items-end gap-1 text-[9px] font-bold uppercase tracking-wider text-muted">Timer length
                      <span className="flex h-9 items-center gap-1 rounded-lg border border-line-strong bg-ink-900/70 px-2 focus-within:border-lime/50">
                        <input type="number" min={1} value={actHold} onChange={(e) => setActHold(e.target.value)} disabled={w.sw.running || w.sw.remaining > 0} aria-label="Hold timer length in seconds" className="h-full w-12 bg-transparent text-right text-sm font-semibold text-white outline-none disabled:opacity-60" />
                        <span className="text-[10px] font-medium normal-case text-muted">sec</span>
                      </span>
                    </label>
                  </div>
                  <div className="relative mt-3 h-36 w-36">
                    <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90"><circle cx={60} cy={60} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={7} /><circle cx={60} cy={60} r={R} fill="none" stroke="#80F02A" strokeWidth={7} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - (targetSeconds ? countdown / (w.sw.targetSeconds || targetSeconds) : 0))} style={{ transition: 'stroke-dashoffset 250ms linear' }} /></svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-[9px] font-bold uppercase tracking-[0.18em] text-muted">{w.sw.running ? 'Hold now' : w.sw.remaining > 0 ? 'Paused' : 'Ready'}</span><span className="mt-1 font-mono text-4xl font-bold tabular-nums tracking-tight text-white">{fmt(countdown)}</span></div>
                  </div>
                  <button onClick={toggleHoldTimer} disabled={w.paused || (!w.sw.running && w.sw.remaining === 0 && targetSeconds <= 0)} className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50">
                    {w.sw.running ? <><Icons.Pause size={17} />Pause hold timer</> : w.sw.remaining > 0 ? <><Icons.Play size={17} />Resume hold timer</> : targetSeconds > 0 ? <><Icons.Timer size={17} />Start {fmt(targetSeconds)} countdown</> : 'Enter a timer length'}
                  </button>
                  {!w.sw.running && w.sw.remaining === 0 && <button onClick={() => completeSet()} className="mt-2 h-9 text-xs font-semibold text-muted transition hover:text-white">Log actual time manually</button>}
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <p className="w-full text-left text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Record this set</p>
                  <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-2.5">
                    <button onClick={() => setActReps(String(Math.max(0, (Number(actReps) || 0) - 1)))} aria-label="Decrease reps" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-ink-900/70 text-white hover:bg-white/10"><Icons.Minus size={18} /></button>
                    <div className="flex h-12 w-[88px] items-center justify-center rounded-xl border border-line-strong bg-ink-900/70 focus-within:border-lime/50"><input type="number" min={0} value={actReps} onChange={(e) => setActReps(e.target.value)} aria-label="Completed reps" className="h-full w-full bg-transparent text-center text-2xl font-bold text-white outline-none" /></div>
                    <button onClick={() => setActReps(String((Number(actReps) || 0) + 1))} aria-label="Increase reps" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-ink-900/70 text-white hover:bg-white/10"><Icons.Plus size={18} /></button>
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">reps</span>
                    <label className="flex h-12 items-center gap-1 rounded-xl border border-line-strong bg-ink-900/70 px-3 focus-within:border-lime/50"><input type="number" min={0} value={actWeight} onChange={(e) => setActWeight(e.target.value)} placeholder="0" aria-label="Added weight in kilograms" className="h-full w-12 bg-transparent text-center text-base font-semibold text-white outline-none placeholder:text-muted-soft" /><span className="text-xs text-muted">kg</span></label>
                  </div>
                  <button onClick={() => completeSet()} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go transition hover:brightness-105"><Icons.Check size={17} strokeWidth={3} />Complete set {w.set}</button>
                </div>
              )}
            </section>

            <div className="mt-4 flex items-center justify-between pb-2">
              <button onClick={() => nav(-1)} disabled={w.i === 0} className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-muted transition hover:bg-white/[0.05] hover:text-white disabled:opacity-30"><Icons.ChevronLeft size={16} />Previous</button>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">{donePct}% workout complete</span>
              <button onClick={() => nav(1)} disabled={!next} className="inline-flex h-10 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-white transition hover:bg-white/[0.05] disabled:opacity-30">Skip exercise<Icons.ChevronRight size={16} /></button>
            </div>
          </div>
        </main>

        {showList && <div className="absolute inset-0 z-20 flex flex-col bg-ink-900/95 backdrop-blur-xl">
          <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-4 sm:px-6"><div><h4 className="text-base font-bold text-white">Workout plan</h4><p className="mt-0.5 text-xs text-muted">{w.done.length} of {list.length} exercises complete</p></div><button onClick={() => setShowList(false)} aria-label="Close workout plan" className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-ink-700 text-muted"><Icons.X size={18} /></button></div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-6"><div className="mx-auto max-w-xl">{stepList}</div></div>
          <div className="shrink-0 border-t border-line p-4 sm:px-6"><div className="mx-auto flex max-w-xl items-center justify-between gap-3"><span className="text-xs text-muted">Workout time <b className="font-mono text-white">{fmt(elapsed())}</b></span><button onClick={() => void finish()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-lime/30 bg-lime/10 px-4 text-sm font-semibold text-lime transition hover:bg-lime/15">Finish workout<Icons.Flag size={15} /></button></div></div>
        </div>}

        {w.paused && <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm"><div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#171a17] p-6 text-center shadow-2xl"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-lime/10 text-lime"><Icons.Pause size={25} /></span><p className="mt-4 text-lg font-bold text-white">Workout paused</p><p className="mt-1 text-sm text-muted">Your workout and hold timer are on hold.</p><button onClick={pause} className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-lime-300 to-lime-500 text-sm font-bold text-ink-900 shadow-go"><Icons.Play size={17} />Resume workout</button></div></div>}
      </div>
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
