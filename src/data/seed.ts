import type {
  AcadObj,
  AppState,
  Milestone,
  NutritionTargets,
  Profile,
  RecObj,
} from '@/store/types'
import { DEFAULT_PLAN, buildProgramme } from './programme'
import { DEFAULT_SKILLS } from './skills'
import { DEFAULT_METRICS } from './metrics'
import { DEFAULT_FOODS } from './foods'

export const STORE_VERSION = 7

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export const DEFAULT_PROFILE: Profile = {
  name: 'Athlete',
  heightCm: 181,
  weightKg: 70,
  trainingDaysPerWeek: 6,
  sessionMinutes: 90,
  restDay: 'Sunday',
  equipment: [
    'Gymnastic rings',
    'Pull-up bars',
    '5 kg weights',
    'Planned weighted vest (up to 25 kg)',
  ],
  objectives: [
    'Lean muscular physique',
    'Advanced calisthenics strength',
    'Muscle-up',
    'Freestanding handstand',
    'Planche',
    'Planche push-ups',
    'Handstand push-ups',
    'Front lever',
    'Back lever',
    'Human flag',
    'One-arm pull-up',
    'Freestyle calisthenics',
    'Stage performance',
    'Professional athlete development',
    'Establish my own calisthenics academy',
  ],
  baselines: {
    pullUps: '8–10 strict',
    dips: '15 strict',
    pushUps: '50 continuous',
    totalPushUps: '~200 across sets',
    lSitSeconds: 25,
    wallHandstandSeconds: 120,
    running: '10 km in 50–60 min',
    injuries: 'None reported',
  },
  startDate: today(),
}

export const DEFAULT_NUTRITION_TARGETS: NutritionTargets = {
  calories: 2800,
  proteinG: 140,
  carbsG: 350,
  fatG: 70,
  waterMl: 3000,
}

export const DEFAULT_MILESTONES: Milestone[] = [
  { id: 'ms-musclup', title: 'First muscle-up', phase: 'Year 1', achieved: false },
  { id: 'ms-free-hs', title: 'First freestanding handstand', phase: 'Year 1', achieved: false },
  { id: 'ms-10s-hs', title: 'First 10-second handstand', phase: 'Year 1', achieved: false },
  { id: 'ms-tuck-planche', title: 'First tuck planche', phase: 'Year 1', achieved: false },
  { id: 'ms-tuck-fl', title: 'First tuck front lever', phase: 'Year 1', achieved: false },
  { id: 'ms-backlever', title: 'First back lever', phase: 'Year 2', achieved: false },
  { id: 'ms-flag', title: 'First human flag', phase: 'Year 2', achieved: false },
  { id: 'ms-oapu', title: 'First one-arm pull-up', phase: 'Year 3', achieved: false },
  { id: 'ms-freestyle', title: 'First freestyle performance', phase: 'Year 3', achieved: false },
  { id: 'ms-first-batch', title: 'First coaching batch', phase: 'Years 4–6+', achieved: false },
  { id: 'ms-academy', title: 'Academy launch', phase: 'Years 4–6+', achieved: false },
]

// New users start with an empty recovery log — values are entered, not seeded.
export const DEFAULT_REC: RecObj = {
  sleep: 0, energy: 0, fatigue: 0, soreness: 'Low', readiness: 0, mob: [],
}

export const DEFAULT_ACAD: AcadObj = {
  rent: 60000, instr: 45000, util: 8000, mkt: 10000, ins: 3000, misc: 5000, setup: 150000,
  eq: [
    ['Pull-up rig / bars', 2, 45000, 1], ['Parallettes', 8, 4500, 1], ['Gymnastic rings', 8, 3000, 1],
    ['Floor mats (sq ft)', 400, 90, 1], ['Resistance bands', 20, 600, 0], ['Wall bars / handstand wall', 1, 40000, 0],
  ],
  lv: { Beginner: [14, 3000], Intermediate: [10, 3500], Advanced: [8, 4500], Freestyle: [8, 4500] },
  ms: [
    ['Define curriculum & levels', 0], ['Complete coaching certification', 0], ['Pick a location & budget', 0],
    ['Secure equipment quotes', 0], ['Pilot classes with a small group', 0], ['Legal, licence & insurance', 0],
    ['Launch plan & brand', 0], ['Open the academy', 0],
  ],
}

export function createInitialState(): AppState {
  return {
    version: STORE_VERSION,
    units: 'metric',
    onboarded: false,
    profile: DEFAULT_PROFILE,
    plan: DEFAULT_PLAN,
    dayDone: {},
    workoutLogs: [],
    activeSession: null,
    skills: DEFAULT_SKILLS,
    metrics: DEFAULT_METRICS,
    // No seeded progress — the user logs their own baselines in onboarding / Progress.
    metricEntries: [],
    nutritionTargets: DEFAULT_NUTRITION_TARGETS,
    foods: DEFAULT_FOODS,
    meals: [],
    water: [],
    runs: [],
    skips: [],
    rec: DEFAULT_REC,
    programme: buildProgramme(),
    currentWeek: 1,
    roadmapSel: 0,
    milestones: DEFAULT_MILESTONES,
    acad: DEFAULT_ACAD,
  }
}
