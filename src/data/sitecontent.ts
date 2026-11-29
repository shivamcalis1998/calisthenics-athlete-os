// Programme content — YOUR original 12-week plan (exercises, sets/reps/rest from
// the starting brief). The UI/design follows the reference site; this is the real
// plan data. Per-user progress lives in the store (synced to Supabase).
import type { WeekdayKey } from '@/store/types'

// id: [name, visual, sets, work, rest(sec), level]
// visual: 'img:<key>' (photo) or a pose key
export const EX: Record<string, [string, string, number, string, number, string]> = {
  // --- warm-up / prep ---
  wristCircles: ['Wrist Circles', 'mobility', 1, '1 min', 30, 'Prep'],
  palmPulses: ['Palm Pulses', 'mobility', 2, '15 reps', 30, 'Prep'],
  wristExt: ['Wrist Extensions', 'mobility', 2, '15 reps', 30, 'Prep'],
  scapPush: ['Scapular Push-ups', 'psPush', 2, '12 reps', 45, 'Prep'],
  deadHangWu: ['Dead Hang', 'deadHang', 2, '20 sec', 45, 'Prep'],
  scapPull: ['Scapular Pull-ups', 'pullup', 2, '10 reps', 45, 'Prep'],

  // --- Monday / Thursday: planche + push ---
  plancheLean: ['Planche Leans', 'img:plancheBars', 4, '12–20 sec', 90, 'Skill'],
  frog: ['Frog Stand', 'frog', 3, '15–20 sec', 90, 'Skill'],
  pseudoPP: ['Pseudo-Planche Push-ups', 'psPush', 3, '6–8 reps', 120, 'Strength'],
  ringDips: ['Ring Dips', 'img:rings', 3, '6–10 reps', 120, 'Strength'],
  pikePush: ['Pike Push-ups', 'img:pike', 3, '8–10 reps', 90, 'Strength'],
  ringPush: ['Ring Push-ups', 'ringPush', 2, '10–12 reps', 90, 'Strength'],
  hollow: ['Hollow Body Hold', 'hollow', 3, '30–40 sec', 60, 'Core'],
  plancheLeanThu: ['Planche Leans', 'img:plancheBars', 3, '12–15 sec', 90, 'Skill'],
  tuckPlanche: ['Tuck Planche Progression', 'tuckPlanche', 4, '5–8 sec', 120, 'Skill'],
  leanPush: ['Planche Lean Push-ups', 'leanPush', 3, '5–6 reps', 120, 'Strength'],
  feetElev: ['Feet-Elevated Push-ups', 'feetElev', 3, '10–12 reps', 90, 'Strength'],
  ringSupport: ['Ring Support Hold', 'img:rings', 3, '20 sec', 60, 'Stability'],
  ringTri: ['Ring Triceps Extensions', 'ringTri', 2, '10–12 reps', 90, 'Strength'],
  sidePlank: ['Side Plank', 'sidePlank', 3, '30 sec / side', 45, 'Core'],

  // --- Tuesday: pull + muscle-up ---
  explPull: ['Explosive Pull-ups', 'pullup', 5, '3 reps', 120, 'Power'],
  c2b: ['Chest-to-Bar Pull-ups', 'c2b', 3, '3–5 reps', 120, 'Power'],
  lowBar: ['Low-Bar Muscle-up Transitions', 'img:muscleUp', 3, '3–5 reps', 150, 'Skill'],
  strictPull: ['Strict Pull-ups', 'pullup', 3, '5–7 reps', 120, 'Strength'],
  ringRows: ['Ring Rows', 'ringRows', 3, '10–12 reps', 90, 'Strength'],
  ringChin: ['Ring Chin-ups', 'ringChin', 2, '6–8 reps', 90, 'Strength'],
  hangLeg: ['Hanging Leg Raises', 'hangLeg', 3, '8–12 reps', 60, 'Core'],

  // --- Wednesday: handstand + legs ---
  wallHS: ['Wall Handstand', 'wallHS', 2, '40–60 sec', 90, 'Skill'],
  heelPull: ['Wall Heel Pulls', 'heelPull', 4, '4–6 reps', 90, 'Skill'],
  kickup: ['Freestanding Kick-ups', 'kickup', 1, '10 attempts', 90, 'Skill'],
  weightShift: ['Handstand Weight Shifts', 'weightShift', 3, '5 / side', 90, 'Skill'],
  bulg: ['Bulgarian Split Squats', 'bulg', 3, '10 / leg', 90, 'Strength'],
  squat: ['Squats', 'squat', 3, '12–15 reps', 90, 'Strength'],
  calf: ['Calf Raises', 'calf', 3, '15–20 reps', 60, 'Strength'],
  lsit: ['L-Sit', 'lsit', 3, '15–20 sec', 90, 'Core'],
  easyCardio: ['Easy Cardio', 'run', 1, '10–15 min', 0, 'Cardio'],

  // --- Friday: front lever + pull ---
  tuckFL: ['Tuck Front Lever', 'tuckFL', 4, '8–12 sec', 120, 'Skill'],
  flRows: ['Tuck Front Lever Rows', 'flRows', 3, '5–8 reps', 120, 'Skill'],
  pullups: ['Pull-ups', 'pullup', 3, '5–6 reps', 120, 'Strength'],
  ringRowsFri: ['Ring Rows', 'ringRows', 3, '10 reps', 90, 'Strength'],
  facePull: ['Ring Face Pulls', 'facePull', 3, '12 reps', 60, 'Scapular'],
  ringCurls: ['Ring Curls', 'ringCurls', 2, '10–12 reps', 90, 'Strength'],
  deadHang: ['Dead Hangs', 'deadHang', 2, '30–45 sec', 90, 'Scapular'],
  revCrunch: ['Reverse Crunches', 'revCrunch', 3, '15 reps', 60, 'Core'],

  // --- Saturday: freestyle + endurance ---
  freestyle: ['Freestyle Practice', 'combos', 1, '15–20 min', 0, 'Freestyle'],
  running: ['Running', 'run', 1, '30–40 min', 0, 'Endurance'],
  mobility: ['Mobility', 'mobility', 1, '10–15 min', 0, 'Mobility'],

  // --- Sunday: recovery ---
  mobilityFlow: ['Mobility Flow', 'mobility', 1, '10 min', 0, 'Mobility'],
  walk: ['Easy Walk', 'walking', 1, '30 min', 0, 'Recovery'],
}

export interface DayFeature {
  img?: string
  pose?: string
  tag: string
  title: string
  meta: string
  prog: string[]
}
export interface SiteDay {
  key: WeekdayKey
  short: string
  name: string
  title: string
  skill: string
  focus: string
  mins: number
  rest?: boolean
  feature: DayFeature
  groups: [string, string[]][]
}

export const DAYS: SiteDay[] = [
  {
    key: 'monday', short: 'MON', name: 'Monday', title: 'Planche + Push', skill: 'Planche', focus: 'Planche Lean & Push-up Progression', mins: 90,
    feature: { img: 'planche', tag: 'STATIC STRENGTH', title: 'PLANCHE DEVELOPMENT', meta: 'SKILL TRAINING · 20 MIN', prog: ['LEAN', 'FROG STAND', 'TUCK PLANCHE'] },
    groups: [['Warm-up', ['wristCircles', 'palmPulses', 'wristExt', 'scapPush']], ['Planche Skill', ['plancheLean', 'frog', 'pseudoPP']], ['Push Strength', ['ringDips', 'pikePush', 'ringPush']], ['Core Control', ['hollow']]],
  },
  {
    key: 'tuesday', short: 'TUE', name: 'Tuesday', title: 'Pull + Muscle-up', skill: 'Muscle-up', focus: 'Explosive Pulling & Muscle-up Transition', mins: 85,
    feature: { pose: 'muscleUp', tag: 'EXPLOSIVE POWER', title: 'MUSCLE-UP DEVELOPMENT', meta: 'SKILL TRAINING · 25 MIN', prog: ['EXPLOSIVE PULL', 'CHEST-TO-BAR', 'LOW-BAR TRANSITION'] },
    groups: [['Warm-up', ['deadHangWu', 'scapPull']], ['Explosive & Muscle-up', ['explPull', 'c2b', 'lowBar']], ['Back Strength', ['strictPull', 'ringRows', 'ringChin']], ['Core', ['hangLeg']]],
  },
  {
    key: 'wednesday', short: 'WED', name: 'Wednesday', title: 'Handstand + Legs', skill: 'Handstand', focus: 'Balance, Leg Strength & Easy Cardio', mins: 90,
    feature: { pose: 'handstand', tag: 'BALANCE & LINE', title: 'HANDSTAND PRACTICE', meta: 'SKILL TRAINING · 25 MIN', prog: ['WALL', 'KICK-UPS', 'FREESTANDING'] },
    groups: [['Handstand Balance', ['wallHS', 'heelPull', 'kickup', 'weightShift']], ['Leg Strength', ['bulg', 'squat', 'calf']], ['Core', ['lsit']], ['Cardio', ['easyCardio']]],
  },
  {
    key: 'thursday', short: 'THU', name: 'Thursday', title: 'Planche + Push', skill: 'Planche', focus: 'Planche & Push-up Development', mins: 90,
    feature: { img: 'planche', tag: 'STATIC STRENGTH', title: 'PLANCHE DEVELOPMENT', meta: 'SKILL TRAINING · 20 MIN', prog: ['LEAN', 'TUCK PLANCHE', 'PUSH'] },
    groups: [['Planche Skill', ['plancheLeanThu', 'tuckPlanche']], ['Push Strength', ['leanPush', 'feetElev']], ['Ring Stability', ['ringSupport', 'ringTri']], ['Core', ['sidePlank']]],
  },
  {
    key: 'friday', short: 'FRI', name: 'Friday', title: 'Front Lever + Pull', skill: 'Front Lever', focus: 'Front Lever Progressions & Back Strength', mins: 85,
    feature: { pose: 'frontLever', tag: 'HORIZONTAL PULL', title: 'FRONT LEVER DEVELOPMENT', meta: 'SKILL TRAINING · 25 MIN', prog: ['TUCK', 'ROWS', 'ADVANCED TUCK'] },
    groups: [['Front Lever', ['tuckFL', 'flRows']], ['Back Strength', ['pullups', 'ringRowsFri', 'ringCurls']], ['Scapular Control', ['facePull', 'deadHang']], ['Core', ['revCrunch']]],
  },
  {
    key: 'saturday', short: 'SAT', name: 'Saturday', title: 'Freestyle + Endurance', skill: 'Freestyle', focus: 'Flow, Transitions & Running', mins: 80,
    feature: { pose: 'barTrans', tag: 'FLOW & MOVEMENT', title: 'FREESTYLE SESSION', meta: 'MOVEMENT SKILLS · 30 MIN', prog: ['FREESTYLE', 'RUNNING', 'MOBILITY'] },
    groups: [['Freestyle', ['freestyle']], ['Endurance', ['running']], ['Mobility', ['mobility']]],
  },
  {
    key: 'sunday', short: 'SUN', name: 'Sunday', title: 'Recovery', skill: 'Recovery', focus: 'Mobility, Walking & Sleep', mins: 40, rest: true,
    feature: { pose: 'mobility', tag: 'RESTORE', title: 'RECOVERY DAY', meta: 'NO HARD TRAINING', prog: ['MOBILITY', 'WALK', 'SLEEP'] },
    groups: [['Mobility', ['mobilityFlow']], ['Walking', ['walk']]],
  },
]

export const dayByKey = (k: WeekdayKey) => DAYS.find((d) => d.key === k)!
export const dayExercises = (d: SiteDay) => d.groups.flatMap((g) => g[1])
export const featureVisual = (d: SiteDay) => (d.feature.img ? 'img:' + d.feature.img : d.feature.pose!)
