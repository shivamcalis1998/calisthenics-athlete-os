import type { PlanDay, PlanExercise } from '@/lib/plan'
import { firstNum } from '@/lib/plan'

export interface RecoverySnapshot {
  date: string
  sleep: number
  readiness: number
  energy: number
  fatigue: number
  soreness: 'Low' | 'Moderate' | 'High'
}

interface LoggedExercise {
  exerciseId?: string | null
  name: string
  targetReps?: string
  targetHold?: string
  skipped?: boolean
  sets?: { reps?: number; holdSeconds?: number; done?: boolean }[]
}

export interface RecentWorkout {
  date: string
  startedAt?: string
  exercises?: LoggedExercise[]
}

export interface AdaptiveSession {
  day: PlanDay
  score?: number
  status: string
  reason: string
  changes: string[]
}

function recoveryScore(r: RecoverySnapshot): number {
  const soreness = ({ Low: 3, Moderate: 2, High: 1 } as const)[r.soreness]
  const score = (r.sleep / 480) * 3 + (r.energy / 10) * 2.5 + ((10 - r.fatigue) / 10) * 2.5 + (soreness / 3) * 2
  return Math.min(100, Math.max(0, Math.round(score * 10)))
}

function changeNumbers(value: string | undefined, change: (n: number) => number): string | undefined {
  return value?.replace(/\d+/g, (raw) => String(Math.max(1, change(Number(raw)))))
}

function sameExercise(logged: LoggedExercise, exercise: PlanExercise): boolean {
  return logged.exerciseId === exercise.id || logged.name.trim().toLowerCase() === exercise.name.trim().toLowerCase()
}

function metTarget(logged: LoggedExercise, exercise: PlanExercise): boolean {
  if (logged.skipped || !logged.sets?.length || logged.sets.length < exercise.sets) return false
  if (exercise.metric === 'reps') {
    const target = firstNum(logged.targetReps) || firstNum(exercise.reps)
    return target > 0 && logged.sets.every((set) => set.done !== false && (set.reps ?? 0) >= target)
  }
  if (exercise.metric === 'hold' || exercise.metric === 'duration') {
    const target = firstNum(logged.targetHold) || firstNum(exercise.holdSeconds)
    return target > 0 && logged.sets.every((set) => set.done !== false && (set.holdSeconds ?? 0) >= target)
  }
  return false
}

function earnedProgression(exercise: PlanExercise, logs: RecentWorkout[]): { reps?: string; hold?: string } | undefined {
  const recent = logs
    .slice()
    .sort((a, b) => (b.startedAt ?? b.date).localeCompare(a.startedAt ?? a.date))
    .flatMap((log) => (log.exercises ?? []).filter((logged) => sameExercise(logged, exercise)).map((logged) => ({ log, logged })))
    .slice(0, 2)
  if (recent.length !== 2 || recent.some(({ logged }) => logged.skipped) || !recent.every(({ logged }) => metTarget(logged, exercise))) return undefined
  const newest = recent[0].logged
  const bumpFromRecent = (current: string | undefined, previous: string | undefined, increase: number) => {
    if (!current) return current
    const previousNumbers = previous?.match(/\d+/g)?.map(Number) ?? []
    let index = 0
    return current.replace(/\d+/g, (raw) => {
      const recentValue = previousNumbers[index++] ?? Number(raw)
      return String(Math.max(Number(raw), recentValue) + increase)
    })
  }
  return {
    reps: bumpFromRecent(exercise.reps, newest.targetReps, 1),
    hold: bumpFromRecent(exercise.holdSeconds, newest.targetHold, 3),
  }
}

export function buildAdaptiveSession(
  plan: PlanDay,
  checkIn: RecoverySnapshot | undefined,
  logs: RecentWorkout[],
): AdaptiveSession {
  const day: PlanDay = { ...plan, sections: plan.sections.map((section) => ({ ...section, exercises: section.exercises.map((exercise) => ({ ...exercise })) })) }

  if (plan.isRest) return { day, status: 'Rest day', reason: 'Your plan has scheduled recovery today.', changes: [] }
  if (!checkIn) return {
    day,
    status: 'Plan ready',
    reason: 'Save today’s recovery check-in to let the coach adjust volume and rest.',
    changes: [],
  }

  const score = recoveryScore(checkIn)
  const low = score < 60 || checkIn.readiness <= 4 || checkIn.soreness === 'High' || checkIn.fatigue >= 8
  const moderate = !low && (score < 80 || checkIn.readiness <= 6 || checkIn.soreness === 'Moderate' || checkIn.fatigue >= 6)
  const lowDrivers = [
    ...(score < 60 ? ['low recovery score'] : []),
    ...(checkIn.readiness <= 4 ? ['low self-rated readiness'] : []),
    ...(checkIn.soreness === 'High' ? ['high soreness'] : []),
    ...(checkIn.fatigue >= 8 ? ['high fatigue'] : []),
  ]
  const moderateDrivers = [
    ...(score >= 60 && score < 80 ? ['moderate recovery score'] : []),
    ...(checkIn.readiness > 4 && checkIn.readiness <= 6 ? ['moderate self-rated readiness'] : []),
    ...(checkIn.soreness === 'Moderate' ? ['moderate soreness'] : []),
    ...(checkIn.fatigue >= 6 ? ['elevated fatigue'] : []),
  ]
  const changes: string[] = []

  if (low) {
    for (const section of day.sections) for (const exercise of section.exercises) {
      const oldSets = exercise.sets
      const oldReps = exercise.reps
      const oldHold = exercise.holdSeconds
      const oldRest = exercise.restSeconds
      exercise.sets = Math.max(1, Math.floor(exercise.sets * 0.75))
      if (exercise.metric === 'reps') exercise.reps = changeNumbers(exercise.reps, (n) => n - Math.max(1, Math.round(n * 0.1)))
      if (exercise.metric === 'hold' || exercise.metric === 'duration') exercise.holdSeconds = changeNumbers(exercise.holdSeconds, (n) => n - Math.max(1, Math.round(n * 0.1)))
      if (exercise.restSeconds > 0) exercise.restSeconds += 30
      if (exercise.sets !== oldSets || exercise.reps !== oldReps || exercise.holdSeconds !== oldHold || exercise.restSeconds !== oldRest) {
        const details = [
          ...(oldSets !== exercise.sets ? [`${oldSets} to ${exercise.sets} sets`] : []),
          ...(oldReps !== exercise.reps ? [`reps ${oldReps} to ${exercise.reps}`] : []),
          ...(oldHold !== exercise.holdSeconds ? [`hold ${oldHold} to ${exercise.holdSeconds}s`] : []),
          ...(oldRest !== exercise.restSeconds ? [`${exercise.restSeconds}s rest`] : []),
        ]
        if (details.length) changes.push(`${exercise.name}: ${details.join(" · ")}`)
      }
    }
    return {
      day, score, status: 'Recovery adjustment',
      reason: changes.length
        ? `Recovery is ${score}%. The coach lowered today’s load for ${lowDrivers.join(', ')}.`
        : `Recovery is ${score}%. This plan is already at low volume, so keep the session easy and focus on clean reps.`,
      changes,
    }
  }

  if (moderate) {
    for (const section of day.sections) for (const exercise of section.exercises) {
      const oldSets = exercise.sets
      const oldRest = exercise.restSeconds
      if (exercise.sets > 2) exercise.sets -= 1
      if (exercise.restSeconds > 0) exercise.restSeconds += 15
      if (exercise.sets !== oldSets || exercise.restSeconds !== oldRest) changes.push(`${exercise.name}: ${exercise.sets} sets, ${exercise.restSeconds}s rest`)
    }
    return {
      day, score, status: 'Steady session',
      reason: changes.length
        ? `Recovery is ${score}%. The coach kept the session manageable for ${moderateDrivers.join(', ')}.`
        : `Recovery is ${score}%. This plan already has light volume, so today’s targets stay manageable.`,
      changes,
    }
  }

  for (const section of day.sections) for (const exercise of section.exercises) {
    const earned = earnedProgression(exercise, logs)
    if (!earned) continue
    if (exercise.metric === 'reps' && exercise.reps) {
      const before = exercise.reps
      exercise.reps = earned.reps
      changes.push(`${exercise.name}: ${before} → ${exercise.reps} reps`)
    } else if ((exercise.metric === 'hold' || exercise.metric === 'duration') && exercise.holdSeconds) {
      const before = exercise.holdSeconds
      exercise.holdSeconds = earned.hold
      changes.push(`${exercise.name}: ${before} → ${exercise.holdSeconds} sec`)
    }
  }

  return {
    day, score, status: changes.length ? 'Progression earned' : 'Ready to train',
    reason: changes.length
      ? `Recovery is ${score}% and you met the target in two recent sessions. Today’s targets move up slightly.`
      : `Recovery is ${score}%. Your targets stay the same until you meet them in two recent sessions.`,
    changes,
  }
}
