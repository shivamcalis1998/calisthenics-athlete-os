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
// 10-DAY ROTATING CYCLE — a beginner-friendly skill + strength programme that
// repeats regardless of weekday (the app picks "today" from the calendar date
// modulo the cycle length). Built for weak pull-ups and no muscle-up yet:
//   • 3 pull exposures (Days 1, 5, 9) centred on building a first strict pull-up
//     (negatives, band-assist, rows) — research: 2–3× / week with rest between.
//   • Muscle-up kept as PREP only (false grip + explosive pulls), not practice,
//     until pull-ups are strong (~8–10 strict).
//   • Handstand trained often and short (Days 4, 6, 8, 9) — frequency > volume.
//   • 2 active-recovery + mobility days (4, 8) and 1 full rest (10) for recovery
//     and staying lean (easy zone-2 cardio), plus push (2, 6) and legs (3, 7).
// Difficulty is scaled (incline push-ups, bench dips, planche LEANS, tuck
// levers, wall handstands); progress each movement before advancing the skill.
// ---------------------------------------------------------------------------
export const DEFAULT_PLAN: DayPlan[] = [
  {
    key: 'day-01',
    label: 'Day 1',
    title: 'Pull Strength',
    focus: 'Build your first strict pull-up — negatives, band work and rows',
    isRest: false,
    exercises: [
      ex('Dead hang', 'hold', 3, { holdSeconds: '15-30', restSeconds: 60, notes: 'Warm-up — build grip' }),
      ex('Scapular pull-ups', 'reps', 3, { reps: '8-10', restSeconds: 45, notes: 'Shoulders down, no elbow bend' }),
      ex('Negative pull-ups', 'reps', 4, { reps: '3-5', restSeconds: 120, notes: 'Jump to the top, 2s hold, 3-5s lower' }),
      ex('Band-assisted pull-ups', 'reps', 3, { reps: '5-8', restSeconds: 120, notes: 'Only as many as stay strict' }),
      ex('Australian rows', 'reps', 3, { reps: '8-12', restSeconds: 90, notes: 'Lower the bar to make it harder' }),
      ex('Ring / inverted rows', 'reps', 3, { reps: '8-12', restSeconds: 90 }),
      ex('Hollow body hold', 'hold', 3, { holdSeconds: '20-40', restSeconds: 60, skillTag: 'dragonflag' }),
      ex('Ring biceps curls', 'reps', 2, { reps: '10-12', restSeconds: 90 }),
    ],
  },
  {
    key: 'day-02',
    label: 'Day 2',
    title: 'Push Strength',
    focus: 'Push-up and dip strength, first planche and HSPU foundations',
    isRest: false,
    exercises: [
      ex('Wrist & shoulder prep', 'duration', 1, { holdSeconds: '90', restSeconds: 30, notes: 'Warm-up' }),
      ex('Push-ups (incline to full)', 'reps', 4, { reps: '8-12', restSeconds: 90, notes: 'Use an incline until you reach full depth' }),
      ex('Pseudo-planche push-ups', 'reps', 3, { reps: '5-8', restSeconds: 120, skillTag: 'pseudoplanche', notes: 'Keep the scapula protracted' }),
      ex('Planche lean', 'hold', 3, { holdSeconds: '10-20', restSeconds: 90, skillTag: 'planche' }),
      ex('Dips (bench to parallel bar)', 'reps', 3, { reps: '5-8', restSeconds: 120, notes: 'Bench/support-assisted until strong' }),
      ex('Pike push-ups', 'reps', 3, { reps: '6-10', restSeconds: 90, skillTag: 'hspu' }),
      ex('Diamond push-ups', 'reps', 2, { reps: '8-12', restSeconds: 60 }),
      ex('Hollow rocks', 'reps', 3, { reps: '12-16', restSeconds: 60 }),
    ],
  },
  {
    key: 'day-03',
    label: 'Day 3',
    title: 'Legs + Core',
    focus: 'Lower-body strength, single-leg control and midline',
    isRest: false,
    exercises: [
      ex('Leg swings & hip openers', 'duration', 1, { holdSeconds: '90', restSeconds: 30, notes: 'Warm-up' }),
      ex('Bodyweight squats', 'reps', 4, { reps: '15-20', restSeconds: 90 }),
      ex('Bulgarian split squats', 'reps', 3, { reps: '8-12 each leg', restSeconds: 90 }),
      ex('Pistol squat progression', 'reps', 3, { reps: '3-6 each leg', restSeconds: 90, skillTag: 'pistol', notes: 'Box/assisted until controlled' }),
      ex('Nordic curl negatives', 'reps', 3, { reps: '4-6', restSeconds: 90 }),
      ex('Calf raises', 'reps', 3, { reps: '15-20', restSeconds: 60 }),
      ex('Hanging knee raises', 'reps', 3, { reps: '8-12', restSeconds: 90, skillTag: 'lsit' }),
      ex('Plank', 'hold', 3, { holdSeconds: '30-45', restSeconds: 60 }),
    ],
  },
  {
    key: 'day-04',
    label: 'Day 4',
    title: 'Active Recovery + Mobility',
    focus: 'Light movement, mobility and short handstand prep — aid recovery, stay lean',
    isRest: false,
    exercises: [
      ex('Full-body mobility flow', 'duration', 1, { holdSeconds: '900', restSeconds: 0, notes: 'Shoulders, hips, wrists, thoracic — slow' }),
      ex('Handstand wrist & shoulder prep', 'duration', 1, { holdSeconds: '300', restSeconds: 0, skillTag: 'handstand', notes: 'Daily handstand prep — frequency over intensity' }),
      ex('Easy zone-2 cardio', 'duration', 1, { holdSeconds: '1200-1800', restSeconds: 0, notes: '20-30 min walk/cycle — stay lean' }),
      ex('Deep stretch & foam roll', 'duration', 1, { holdSeconds: '600', restSeconds: 0, notes: 'Hamstrings, hips, chest' }),
    ],
  },
  {
    key: 'day-05',
    label: 'Day 5',
    title: 'Pull + Muscle-up Prep',
    focus: 'More pulling strength plus the muscle-up grip and explosive pull',
    isRest: false,
    exercises: [
      ex('Dead hang + scap pulls', 'hold', 2, { holdSeconds: '30', restSeconds: 60, notes: 'Warm-up' }),
      ex('Pull-ups or negatives', 'reps', 4, { reps: '3-6', restSeconds: 120, notes: 'Strict reps if you have them, else slow negatives' }),
      ex('False-grip hang', 'hold', 3, { holdSeconds: '10-20', restSeconds: 90, skillTag: 'muscleup', notes: 'Builds the muscle-up grip' }),
      ex('Explosive / chest-to-bar attempts', 'reps', 4, { reps: '2-4', restSeconds: 150, skillTag: 'muscleup', notes: 'Pull as high and as fast as you can' }),
      ex('Tuck front lever hold', 'hold', 3, { holdSeconds: '8-15', restSeconds: 120, skillTag: 'frontlever' }),
      ex('Ring rows', 'reps', 3, { reps: '8-12', restSeconds: 90 }),
      ex('Hanging knee raises', 'reps', 3, { reps: '8-12', restSeconds: 90, skillTag: 'lsit' }),
    ],
  },
  {
    key: 'day-06',
    label: 'Day 6',
    title: 'Push + Handstand',
    focus: 'Handstand balance plus pressing and dip strength',
    isRest: false,
    exercises: [
      ex('Wrist & shoulder prep', 'duration', 1, { holdSeconds: '120', restSeconds: 30, notes: 'Warm-up' }),
      ex('Wall plank (hollow)', 'hold', 2, { holdSeconds: '30-45', restSeconds: 60, skillTag: 'handstand' }),
      ex('Chest-to-wall handstand hold', 'hold', 4, { holdSeconds: '20-45', restSeconds: 90, skillTag: 'handstand', notes: 'Ribs in, push tall, point the toes' }),
      ex('Pike push-ups / wall HSPU negatives', 'reps', 3, { reps: '5-8', restSeconds: 120, skillTag: 'hspu' }),
      ex('Dips', 'reps', 3, { reps: '5-8', restSeconds: 120, skillTag: 'ringdips', notes: 'Parallel bar; try rings when stable' }),
      ex('Push-ups', 'reps', 3, { reps: '10-15', restSeconds: 90 }),
      ex('Hollow body hold', 'hold', 3, { holdSeconds: '20-40', restSeconds: 60, skillTag: 'dragonflag' }),
    ],
  },
  {
    key: 'day-07',
    label: 'Day 7',
    title: 'Legs + Conditioning',
    focus: 'Lower-body power and conditioning to build work capacity and stay lean',
    isRest: false,
    exercises: [
      ex('Leg swings & ankle prep', 'duration', 1, { holdSeconds: '90', restSeconds: 30, notes: 'Warm-up' }),
      ex('Squats / jump squats', 'reps', 4, { reps: '12-15', restSeconds: 90 }),
      ex('Walking lunges', 'reps', 3, { reps: '10 each leg', restSeconds: 90 }),
      ex('Step-ups', 'reps', 3, { reps: '10 each leg', restSeconds: 60 }),
      ex('Skipping intervals', 'duration', 1, { holdSeconds: '600', restSeconds: 0, notes: '30s on / 30s off x 10' }),
      ex('Easy-moderate run', 'duration', 1, { holdSeconds: '1200-1500', restSeconds: 0, notes: '20-25 min' }),
      ex('Side plank', 'hold', 3, { holdSeconds: '20-40 each side', restSeconds: 60 }),
    ],
  },
  {
    key: 'day-08',
    label: 'Day 8',
    title: 'Active Recovery + Mobility',
    focus: 'Second recovery day — mobility, light handstand practice, easy cardio',
    isRest: false,
    exercises: [
      ex('Full-body mobility flow', 'duration', 1, { holdSeconds: '900', restSeconds: 0, notes: 'Slow, controlled' }),
      ex('Handstand wall holds (easy)', 'hold', 3, { holdSeconds: '20-40', restSeconds: 60, skillTag: 'handstand', notes: 'Light practice — little and often' }),
      ex('Easy zone-2 cardio', 'duration', 1, { holdSeconds: '1200-1800', restSeconds: 0, notes: '20-30 min easy' }),
      ex('Stretch & breathe', 'duration', 1, { holdSeconds: '600', restSeconds: 0 }),
    ],
  },
  {
    key: 'day-09',
    label: 'Day 9',
    title: 'Skill + Full Body',
    focus: 'Fresh skill practice plus a light full-body strength touch',
    isRest: false,
    exercises: [
      ex('Handstand free practice', 'duration', 1, { holdSeconds: '600', restSeconds: 0, skillTag: 'handstand', notes: 'Fresh — chase balance' }),
      ex('Tuck front lever hold', 'hold', 3, { holdSeconds: '8-15', restSeconds: 120, skillTag: 'frontlever' }),
      ex('Skin the cat / tuck back lever', 'reps', 3, { reps: '3-5', restSeconds: 90, skillTag: 'backlever', notes: 'Ease slowly into the shoulders' }),
      ex('Ring support + dips', 'reps', 3, { reps: '5-8', restSeconds: 120, skillTag: 'ringdips' }),
      ex('Pull-ups or rows', 'reps', 3, { reps: '5-10', restSeconds: 120 }),
      ex('L-sit (tuck to full)', 'hold', 3, { holdSeconds: '10-20', restSeconds: 90, skillTag: 'lsit' }),
      ex('Dragon flag negatives', 'reps', 3, { reps: '3-5', restSeconds: 90, skillTag: 'dragonflag' }),
    ],
  },
  {
    key: 'day-10',
    label: 'Day 10',
    title: 'Rest',
    focus: 'Full recovery — sleep, nutrition, light walking only',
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
