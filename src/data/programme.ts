import type { DayPlan, Exercise, ProgrammeWeek, WeekdayKey } from '@/store/types'

let c = 0
const uid = (k: string) => `${k}-${++c}`

function ex(
  name: string,
  metric: Exercise['metric'],
  sets: number,
  opts: Partial<Exercise> = {},
): Exercise {
  return {
    id: uid('ex'),
    name,
    metric,
    sets,
    restSeconds: 90,
    ...opts,
  }
}

// ---------------------------------------------------------------------------
// Weekly split — preloaded from the athlete's 12-week programme
// ---------------------------------------------------------------------------
export const DEFAULT_PLAN: DayPlan[] = [
  {
    key: 'monday',
    label: 'Monday',
    title: 'Planche + Push',
    focus: 'Straight-arm pushing strength and pressing volume',
    isRest: false,
    exercises: [
      ex('Wrist circles', 'duration', 1, { holdSeconds: '60', restSeconds: 30, notes: 'Warm-up' }),
      ex('Palm pulses', 'reps', 2, { reps: '15', restSeconds: 30 }),
      ex('Wrist extensions', 'reps', 2, { reps: '15', restSeconds: 30 }),
      ex('Scapular push-ups', 'reps', 2, { reps: '12', restSeconds: 45 }),
      ex('Planche leans', 'hold', 4, { holdSeconds: '12-20', restSeconds: 90, skillTag: 'planche' }),
      ex('Frog stand', 'hold', 3, { holdSeconds: '15-20', restSeconds: 90, skillTag: 'planche' }),
      ex('Pseudo-planche push-ups', 'reps', 3, { reps: '6-8', restSeconds: 120, skillTag: 'planche' }),
      ex('Ring dips', 'reps', 3, { reps: '6-10', restSeconds: 120 }),
      ex('Pike push-ups', 'reps', 3, { reps: '8-10', restSeconds: 90, skillTag: 'handstand' }),
      ex('Ring push-ups', 'reps', 2, { reps: '10-12', restSeconds: 90 }),
      ex('Hollow body hold', 'hold', 3, { holdSeconds: '30-40', restSeconds: 60 }),
    ],
  },
  {
    key: 'tuesday',
    label: 'Tuesday',
    title: 'Pull + Muscle-up',
    focus: 'Vertical pulling power and muscle-up transition',
    isRest: false,
    exercises: [
      ex('Dead hang', 'hold', 2, { holdSeconds: '20', restSeconds: 60, notes: 'Warm-up' }),
      ex('Scapular pull-ups', 'reps', 2, { reps: '10', restSeconds: 45 }),
      ex('Explosive pull-ups', 'reps', 5, { reps: '3', restSeconds: 120, skillTag: 'muscleup' }),
      ex('Chest-to-bar pull-ups', 'reps', 3, { reps: '3-5', restSeconds: 120, skillTag: 'muscleup' }),
      ex('Low-bar muscle-up transitions', 'reps', 3, { reps: '3-5', restSeconds: 150, skillTag: 'muscleup' }),
      ex('Strict pull-ups', 'reps', 3, { reps: '5-7', restSeconds: 120 }),
      ex('Ring rows', 'reps', 3, { reps: '10-12', restSeconds: 90 }),
      ex('Ring chin-ups', 'reps', 2, { reps: '6-8', restSeconds: 90 }),
      ex('Hanging leg raises', 'reps', 3, { reps: '8-12', restSeconds: 90 }),
    ],
  },
  {
    key: 'wednesday',
    label: 'Wednesday',
    title: 'Handstand + Legs + Cardio',
    focus: 'Balance, lower body and easy conditioning',
    isRest: false,
    exercises: [
      ex('Wall handstand', 'hold', 2, { holdSeconds: '40-60', restSeconds: 90, skillTag: 'handstand' }),
      ex('Wall heel pulls', 'reps', 4, { reps: '4-6', restSeconds: 90, skillTag: 'handstand' }),
      ex('Freestanding kick-ups', 'reps', 1, { reps: '10 attempts', restSeconds: 90, skillTag: 'handstand' }),
      ex('Handstand weight shifts', 'reps', 3, { reps: '5 each side', restSeconds: 90, skillTag: 'handstand' }),
      ex('Bulgarian split squats', 'reps', 3, { reps: '10 each leg', restSeconds: 90 }),
      ex('Squats', 'reps', 3, { reps: '12-15', restSeconds: 90 }),
      ex('Calf raises', 'reps', 3, { reps: '15-20', restSeconds: 60 }),
      ex('L-sit', 'hold', 3, { holdSeconds: '15-20', restSeconds: 90 }),
      ex('Easy cardio', 'duration', 1, { holdSeconds: '600-900', restSeconds: 0, notes: '10–15 min easy' }),
    ],
  },
  {
    key: 'thursday',
    label: 'Thursday',
    title: 'Planche + Push',
    focus: 'Planche development and pressing',
    isRest: false,
    exercises: [
      ex('Planche leans', 'hold', 3, { holdSeconds: '12-15', restSeconds: 90, skillTag: 'planche' }),
      ex('Tuck planche progression', 'hold', 4, { holdSeconds: '5-8', restSeconds: 120, skillTag: 'planche', notes: 'Only if ready' }),
      ex('Planche lean push-ups', 'reps', 3, { reps: '5-6', restSeconds: 120, skillTag: 'planche' }),
      ex('Feet-elevated push-ups', 'reps', 3, { reps: '10-12', restSeconds: 90 }),
      ex('Ring support hold', 'hold', 3, { holdSeconds: '20', restSeconds: 90 }),
      ex('Ring triceps extensions', 'reps', 2, { reps: '10-12', restSeconds: 90 }),
      ex('Side plank', 'hold', 3, { holdSeconds: '30 each side', restSeconds: 60 }),
    ],
  },
  {
    key: 'friday',
    label: 'Friday',
    title: 'Front Lever + Pull',
    focus: 'Horizontal pulling and front lever progression',
    isRest: false,
    exercises: [
      ex('Tuck front lever', 'hold', 4, { holdSeconds: '8-12', restSeconds: 120, skillTag: 'frontlever' }),
      ex('Tuck front lever rows', 'reps', 3, { reps: '5-8', restSeconds: 120, skillTag: 'frontlever' }),
      ex('Pull-ups', 'reps', 3, { reps: '5-6', restSeconds: 120 }),
      ex('Ring rows', 'reps', 3, { reps: '10', restSeconds: 90 }),
      ex('Ring face pulls', 'reps', 3, { reps: '12', restSeconds: 60 }),
      ex('Ring curls', 'reps', 2, { reps: '10-12', restSeconds: 90 }),
      ex('Dead hangs', 'hold', 2, { holdSeconds: '30-45', restSeconds: 90 }),
      ex('Reverse crunches', 'reps', 3, { reps: '15', restSeconds: 60 }),
    ],
  },
  {
    key: 'saturday',
    label: 'Saturday',
    title: 'Freestyle + Endurance + Mobility',
    focus: 'Skill play, aerobic base and mobility',
    isRest: false,
    exercises: [
      ex('Freestyle practice', 'duration', 1, { holdSeconds: '900-1200', restSeconds: 0, notes: '15–20 min' }),
      ex('Running', 'duration', 1, { holdSeconds: '1800-2400', restSeconds: 0, notes: '30–40 min comfortable' }),
      ex('Mobility', 'duration', 1, { holdSeconds: '600-900', restSeconds: 0, notes: '10–15 min' }),
    ],
  },
  {
    key: 'sunday',
    label: 'Sunday',
    title: 'Rest',
    focus: 'Full recovery',
    isRest: true,
    exercises: [],
  },
]

export const WEEKDAY_ORDER: WeekdayKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]

// ---------------------------------------------------------------------------
// 12-week programme scaffold
// ---------------------------------------------------------------------------
export function buildProgramme(): ProgrammeWeek[] {
  const weeks: ProgrammeWeek[] = []
  for (let w = 1; w <= 12; w++) {
    const phase: 1 | 2 | 3 = w <= 4 ? 1 : w <= 8 ? 2 : 3
    const phaseName =
      phase === 1
        ? 'Foundation'
        : phase === 2
          ? 'Strength & Skill Development'
          : 'Consolidation & Testing'
    weeks.push({
      week: w,
      phase,
      phaseName,
      isDeload: w === 4 || w === 8,
      isEvaluation: w === 12,
      completedDays: {},
      missedDays: {},
      notes: '',
    })
  }
  return weeks
}
