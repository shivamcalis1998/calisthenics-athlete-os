// ============================================================================
// CALISTHENICS ATHLETE OS — Data model
// ============================================================================

export type ISODate = string // 'YYYY-MM-DD'
export type ISODateTime = string // full ISO string

export type Units = 'metric' | 'imperial'

export type SkillLevel =
  | 'Foundation'
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Mastered'

export const SKILL_LEVELS: SkillLevel[] = [
  'Foundation',
  'Beginner',
  'Intermediate',
  'Advanced',
  'Mastered',
]

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------
export interface Profile {
  name: string
  age?: number
  heightCm: number
  weightKg: number
  trainingDaysPerWeek: number
  sessionMinutes: number
  restDay: string // e.g. 'Sunday'
  equipment: string[]
  objectives: string[]
  baselines: {
    pullUps: string
    dips: string
    pushUps: string
    totalPushUps: string
    lSitSeconds: number
    wallHandstandSeconds: number
    running: string
    injuries: string
  }
  startDate: ISODate // programme start
}

// ---------------------------------------------------------------------------
// Training plan / exercises
// ---------------------------------------------------------------------------
export type ExerciseMetric = 'reps' | 'hold' | 'duration' | 'distance'

export interface Exercise {
  id: string
  name: string
  metric: ExerciseMetric // what we primarily track
  sets: number
  reps?: string // e.g. "5-7" or "12"
  holdSeconds?: string // e.g. "12-20"
  restSeconds: number
  weightKg?: number
  notes?: string
  skillTag?: string // link to a skill id
}

export type WeekdayKey =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday'

export interface DayPlan {
  key: WeekdayKey
  label: string // "Monday"
  title: string // "Planche + Push"
  focus: string
  isRest: boolean
  exercises: Exercise[]
}

// ---------------------------------------------------------------------------
// Workout logging (interactive session results)
// ---------------------------------------------------------------------------
export interface LoggedSet {
  reps?: number
  weightKg?: number
  holdSeconds?: number
  rpe?: number
  done: boolean
}

export interface LoggedExercise {
  exerciseId: string
  name: string
  metric: ExerciseMetric
  targetReps?: string
  targetHold?: string
  sets: LoggedSet[]
  notes?: string
  skipped?: boolean
}

export interface WorkoutLog {
  id: string
  date: ISODate
  startedAt: ISODateTime
  finishedAt?: ISODateTime
  dayKey: WeekdayKey
  title: string
  durationSeconds: number
  exercises: LoggedExercise[]
  notes?: string
  // computed snapshots
  totalSets: number
  totalReps: number
  totalVolumeKg: number
  prs: string[]
}

// ---------------------------------------------------------------------------
// Skills Lab
// ---------------------------------------------------------------------------
export interface SkillProgression {
  id: string
  name: string
}

export interface Skill {
  id: string
  name: string
  category: string
  icon: string
  description: string
  progressions: SkillProgression[]
  // user state
  currentProgressionId: string
  level: SkillLevel
  bestHoldSeconds?: number
  bestReps?: number
  notes: string
  history: SkillEntry[]
  cautions?: string
}

export interface SkillEntry {
  id: string
  date: ISODate
  progressionId: string
  holdSeconds?: number
  reps?: number
  note?: string
}

// ---------------------------------------------------------------------------
// Progress tracker — generic metric series
// ---------------------------------------------------------------------------
export type MetricCategory = 'strength' | 'static' | 'balance' | 'endurance' | 'body'

export interface MetricDef {
  id: string
  label: string
  unit: string
  category: MetricCategory
  higherIsBetter: boolean
}

export interface MetricEntry {
  id: string
  metricId: string
  date: ISODate
  value: number
  note?: string
}

// ---------------------------------------------------------------------------
// Nutrition
// ---------------------------------------------------------------------------
export interface NutritionTargets {
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  waterMl: number
}

export interface Food {
  id: string
  name: string
  category: 'protein' | 'carb' | 'fat' | 'veg' | 'other'
  // per serving
  serving: string // "1 egg", "100 g", "1 scoop"
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  custom?: boolean
}

export type MealType = 'breakfast' | 'midmorning' | 'lunch' | 'preworkout' | 'postworkout' | 'dinner' | 'snack'

export interface MealEntry {
  id: string
  date: ISODate
  meal: MealType
  foodId: string
  foodName: string
  quantity: number
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
}

export interface WaterEntry {
  date: ISODate
  ml: number
}

// ---------------------------------------------------------------------------
// Cardio & endurance
// ---------------------------------------------------------------------------
export interface RunEntry {
  id: string
  date: ISODate
  distanceKm: number
  durationMin: number
  rpe?: number
  routeNotes?: string
}

export interface SkipEntry {
  id: string
  date: ISODate
  skips: number
  durationMin: number
  rounds: number
  restSeconds: number
}

// ---------------------------------------------------------------------------
// Recovery
// ---------------------------------------------------------------------------
export interface RecoveryEntry {
  id: string
  date: ISODate
  sleepHours: number
  sleepQuality: number // 1-5
  soreness: number // 1-5 (5 = very sore)
  fatigue: number // 1-5
  jointPain: number // 1-5
  mood: number // 1-5
  readiness: number // 1-5 (5 = fully ready) — self reported
  note?: string
}

// ---------------------------------------------------------------------------
// 12-week programme tracker
// ---------------------------------------------------------------------------
export interface ProgrammeWeek {
  week: number
  phase: 1 | 2 | 3
  phaseName: string
  isDeload: boolean
  isEvaluation: boolean
  // dayKey -> completed? (per week)
  completedDays: Partial<Record<WeekdayKey, boolean>>
  missedDays: Partial<Record<WeekdayKey, boolean>>
  notes: string
}

// ---------------------------------------------------------------------------
// Roadmap milestones
// ---------------------------------------------------------------------------
export interface Milestone {
  id: string
  title: string
  phase: string // "Year 1" etc
  achieved: boolean
  date?: ISODate
  note?: string
}

// ---------------------------------------------------------------------------
// Academy planner
// ---------------------------------------------------------------------------
export interface AcademyVision {
  name: string
  tagline: string
  mission: string
  audience: string
  location: string
  goals: string
}

export interface AcademyClass {
  id: string
  name: string
  level: string
  priceMonthly: number
  capacity: number
  sessionsPerWeek: number
}

export interface EquipmentItem {
  id: string
  name: string
  cost: number
  acquired: boolean
}

export interface AcademyFinancials {
  initialInvestment: number
  monthlyRent: number
  equipmentExpense: number
  instructorExpense: number
  marketing: number
  otherMonthly: number
  members: number
  avgMembership: number
}

// ---------------------------------------------------------------------------
// Root state
// ---------------------------------------------------------------------------
export interface AppState {
  version: number
  units: Units
  onboarded: boolean
  profile: Profile
  plan: DayPlan[]
  workoutLogs: WorkoutLog[]
  activeSession: ActiveSession | null
  skills: Skill[]
  metrics: MetricDef[]
  metricEntries: MetricEntry[]
  nutritionTargets: NutritionTargets
  foods: Food[]
  meals: MealEntry[]
  water: WaterEntry[]
  runs: RunEntry[]
  skips: SkipEntry[]
  recovery: RecoveryEntry[]
  programme: ProgrammeWeek[]
  currentWeek: number
  milestones: Milestone[]
  academyVision: AcademyVision
  academyClasses: AcademyClass[]
  academyEquipment: EquipmentItem[]
  academyFinancials: AcademyFinancials
}

// ---------------------------------------------------------------------------
// Active workout session (in-progress)
// ---------------------------------------------------------------------------
export interface ActiveSession {
  id: string
  dayKey: WeekdayKey
  title: string
  startedAt: ISODateTime
  currentIndex: number
  exercises: LoggedExercise[]
}
