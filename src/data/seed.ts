import type {
  AcademyClass,
  AcademyFinancials,
  AcademyVision,
  AppState,
  EquipmentItem,
  Milestone,
  NutritionTargets,
  Profile,
} from '@/store/types'
import { DEFAULT_PLAN, buildProgramme } from './programme'
import { DEFAULT_SKILLS } from './skills'
import { DEFAULT_METRICS } from './metrics'
import { DEFAULT_FOODS } from './foods'

export const STORE_VERSION = 1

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
  calories: 2600,
  proteinG: 126, // midpoint of 112–140
  carbsG: 280, // midpoint of 210–350
  fatG: 60, // midpoint of 50–70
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

export const DEFAULT_ACADEMY_VISION: AcademyVision = {
  name: '',
  tagline: '',
  mission: '',
  audience: 'Beginners to advanced calisthenics athletes in my city',
  location: '',
  goals: 'Build a profitable, community-driven calisthenics academy',
}

export const DEFAULT_ACADEMY_CLASSES: AcademyClass[] = [
  { id: 'cls-beg', name: 'Beginner', level: 'Foundation', priceMonthly: 2000, capacity: 15, sessionsPerWeek: 3 },
  { id: 'cls-int', name: 'Intermediate', level: 'Strength', priceMonthly: 2500, capacity: 12, sessionsPerWeek: 3 },
  { id: 'cls-adv', name: 'Advanced', level: 'Skill', priceMonthly: 3000, capacity: 10, sessionsPerWeek: 4 },
  { id: 'cls-free', name: 'Freestyle', level: 'Dynamic', priceMonthly: 3000, capacity: 10, sessionsPerWeek: 2 },
  { id: 'cls-perf', name: 'Performance', level: 'Competition / Stage', priceMonthly: 4000, capacity: 8, sessionsPerWeek: 4 },
]

export const DEFAULT_ACADEMY_EQUIPMENT: EquipmentItem[] = [
  { id: 'eq-rig', name: 'Pull-up rig', cost: 80000, acquired: false },
  { id: 'eq-pbars', name: 'Parallel bars', cost: 25000, acquired: false },
  { id: 'eq-rings', name: 'Gymnastic rings (sets)', cost: 8000, acquired: false },
  { id: 'eq-adjbars', name: 'Adjustable bars', cost: 30000, acquired: false },
  { id: 'eq-bands', name: 'Resistance bands', cost: 6000, acquired: false },
  { id: 'eq-crash', name: 'Crash mats', cost: 40000, acquired: false },
  { id: 'eq-landing', name: 'Landing mats', cost: 25000, acquired: false },
  { id: 'eq-boxes', name: 'Plyometric boxes', cost: 12000, acquired: false },
  { id: 'eq-floor', name: 'Flooring', cost: 60000, acquired: false },
  { id: 'eq-firstaid', name: 'First-aid kit', cost: 3000, acquired: false },
]

export const DEFAULT_ACADEMY_FINANCIALS: AcademyFinancials = {
  initialInvestment: 500000,
  monthlyRent: 40000,
  equipmentExpense: 289000,
  instructorExpense: 30000,
  marketing: 15000,
  otherMonthly: 10000,
  members: 40,
  avgMembership: 2500,
}

export function createInitialState(): AppState {
  return {
    version: STORE_VERSION,
    units: 'metric',
    onboarded: false,
    profile: DEFAULT_PROFILE,
    plan: DEFAULT_PLAN,
    workoutLogs: [],
    activeSession: null,
    skills: DEFAULT_SKILLS,
    metrics: DEFAULT_METRICS,
    metricEntries: [],
    nutritionTargets: DEFAULT_NUTRITION_TARGETS,
    foods: DEFAULT_FOODS,
    meals: [],
    water: [],
    runs: [],
    skips: [],
    recovery: [],
    programme: buildProgramme(),
    currentWeek: 1,
    milestones: DEFAULT_MILESTONES,
    academyVision: DEFAULT_ACADEMY_VISION,
    academyClasses: DEFAULT_ACADEMY_CLASSES,
    academyEquipment: DEFAULT_ACADEMY_EQUIPMENT,
    academyFinancials: DEFAULT_ACADEMY_FINANCIALS,
  }
}
