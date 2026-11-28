'use client'

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { uid, todayISO } from '@/lib/utils'
import { userNamespacedStorage } from '@/lib/userStorage'
import { createInitialState, STORE_VERSION } from '@/data/seed'
import type {
  AppState,
  DayPlan,
  Exercise,
  Food,
  LoggedExercise,
  LoggedSet,
  MealEntry,
  MealType,
  MetricDef,
  Milestone,
  Profile,
  RecoveryEntry,
  RunEntry,
  Skill,
  SkillEntry,
  SkipEntry,
  WeekdayKey,
  WorkoutLog,
  NutritionTargets,
  AcademyVision,
  AcademyClass,
  EquipmentItem,
  AcademyFinancials,
  Units,
} from './types'

export interface OnboardingData {
  name: string
  age?: number
  heightCm: number
  weightKg: number
  // body measurements (cm)
  waist?: number
  chest?: number
  shoulders?: number
  arms?: number
  thighs?: number
  // strength
  pullUps?: number
  dips?: number
  pushUps?: number
  squats?: number
  // static
  lSitSeconds?: number
  wallHandstandSeconds?: number
  // endurance
  run5kMin?: number
  run10kMin?: number
  skipMax?: number
}

interface Actions {
  // onboarding
  completeOnboarding: (data: OnboardingData) => void

  // profile / settings
  updateProfile: (patch: Partial<Profile>) => void
  setUnits: (u: Units) => void

  // plan
  updateExercise: (dayKey: WeekdayKey, exId: string, patch: Partial<Exercise>) => void
  addExercise: (dayKey: WeekdayKey, ex: Omit<Exercise, 'id'>) => void
  removeExercise: (dayKey: WeekdayKey, exId: string) => void
  moveExercise: (dayKey: WeekdayKey, exId: string, dir: -1 | 1) => void
  updateDay: (dayKey: WeekdayKey, patch: Partial<Pick<DayPlan, 'title' | 'focus'>>) => void

  // workout session
  startSession: (dayKey: WeekdayKey) => void
  setSessionIndex: (i: number) => void
  updateSessionSet: (exIdx: number, setIdx: number, patch: Partial<LoggedSet>) => void
  addSessionSet: (exIdx: number) => void
  removeSessionSet: (exIdx: number, setIdx: number) => void
  setExerciseNotes: (exIdx: number, notes: string) => void
  skipExercise: (exIdx: number) => void
  cancelSession: () => void
  finishSession: (notes?: string) => WorkoutLog | null
  deleteWorkoutLog: (id: string) => void

  // skills
  updateSkill: (id: string, patch: Partial<Pick<Skill, 'level' | 'currentProgressionId' | 'notes' | 'bestHoldSeconds' | 'bestReps'>>) => void
  addSkillEntry: (skillId: string, entry: Omit<SkillEntry, 'id'>) => void
  deleteSkillEntry: (skillId: string, entryId: string) => void

  // metrics
  addMetricEntry: (metricId: string, value: number, date: string, note?: string) => void
  deleteMetricEntry: (id: string) => void
  addCustomMetric: (def: Omit<MetricDef, 'id'>) => void

  // nutrition
  updateNutritionTargets: (patch: Partial<NutritionTargets>) => void
  addFood: (food: Omit<Food, 'id' | 'custom'>) => void
  deleteFood: (id: string) => void
  addMeal: (meal: { date: string; meal: MealType; foodId: string; quantity: number }) => void
  deleteMeal: (id: string) => void
  setWater: (date: string, ml: number) => void

  // cardio
  addRun: (run: Omit<RunEntry, 'id'>) => void
  deleteRun: (id: string) => void
  addSkip: (skip: Omit<SkipEntry, 'id'>) => void
  deleteSkip: (id: string) => void

  // recovery
  addRecovery: (entry: Omit<RecoveryEntry, 'id'>) => void
  deleteRecovery: (id: string) => void

  // programme
  setCurrentWeek: (week: number) => void
  toggleProgrammeDay: (week: number, day: WeekdayKey, kind: 'completed' | 'missed') => void
  setProgrammeNotes: (week: number, notes: string) => void

  // milestones
  updateMilestone: (id: string, patch: Partial<Milestone>) => void

  // academy
  updateAcademyVision: (patch: Partial<AcademyVision>) => void
  addAcademyClass: (c: Omit<AcademyClass, 'id'>) => void
  updateAcademyClass: (id: string, patch: Partial<AcademyClass>) => void
  removeAcademyClass: (id: string) => void
  toggleEquipment: (id: string) => void
  updateEquipment: (id: string, patch: Partial<EquipmentItem>) => void
  addEquipment: (item: Omit<EquipmentItem, 'id'>) => void
  removeEquipment: (id: string) => void
  updateFinancials: (patch: Partial<AcademyFinancials>) => void

  // data management
  exportData: () => string
  importData: (json: string) => boolean
  resetAll: () => void
}

export type Store = AppState & Actions

function foodById(foods: Food[], id: string) {
  return foods.find((f) => f.id === id)
}

/** Keys of AppState that represent persistable data (no action functions). */
export const STATE_KEYS = [
  'version', 'units', 'onboarded', 'profile', 'plan', 'workoutLogs', 'activeSession',
  'skills', 'metrics', 'metricEntries', 'nutritionTargets', 'foods', 'meals', 'water',
  'runs', 'skips', 'recovery', 'programme', 'currentWeek', 'milestones',
  'academyVision', 'academyClasses', 'academyEquipment', 'academyFinancials',
] as const

/** Extract a plain data snapshot of the store (for cloud sync / export). */
export function snapshotState(s: AppState): AppState {
  const src = s as unknown as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of STATE_KEYS) out[k] = src[k]
  return out as unknown as AppState
}

/** Replace the in-memory store with cloud/imported data merged over the seed. */
export function applyState(partial: Partial<AppState>) {
  useStore.setState({
    ...createInitialState(),
    ...partial,
    activeSession: partial.activeSession ?? null,
  })
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...createInitialState(),

      // ------------------------------------------------- onboarding
      completeOnboarding: (data) =>
        set((s) => {
          const today = todayISO()
          const entries = [...s.metricEntries]
          const add = (metricId: string, value?: number) => {
            if (value == null || Number.isNaN(value)) return
            entries.unshift({ id: uid('me'), metricId, value, date: today })
          }
          add('m-weight', data.weightKg)
          add('m-waist', data.waist)
          add('m-chest', data.chest)
          add('m-shoulders', data.shoulders)
          add('m-arms', data.arms)
          add('m-thighs', data.thighs)
          add('m-pullups', data.pullUps)
          add('m-dips', data.dips)
          add('m-pushups', data.pushUps)
          add('m-squats', data.squats)
          add('m-lsit', data.lSitSeconds)
          add('m-wallhs', data.wallHandstandSeconds)
          add('m-run5k', data.run5kMin)
          add('m-run10k', data.run10kMin)
          add('m-skip', data.skipMax)

          return {
            onboarded: true,
            metricEntries: entries,
            profile: {
              ...s.profile,
              name: data.name || s.profile.name,
              age: data.age,
              heightCm: data.heightCm || s.profile.heightCm,
              weightKg: data.weightKg || s.profile.weightKg,
              baselines: {
                ...s.profile.baselines,
                pullUps: data.pullUps != null ? `${data.pullUps} strict` : s.profile.baselines.pullUps,
                dips: data.dips != null ? `${data.dips} strict` : s.profile.baselines.dips,
                pushUps: data.pushUps != null ? `${data.pushUps} continuous` : s.profile.baselines.pushUps,
                lSitSeconds: data.lSitSeconds ?? s.profile.baselines.lSitSeconds,
                wallHandstandSeconds: data.wallHandstandSeconds ?? s.profile.baselines.wallHandstandSeconds,
                running:
                  data.run10kMin != null
                    ? `10 km in ${data.run10kMin} min`
                    : data.run5kMin != null
                      ? `5 km in ${data.run5kMin} min`
                      : s.profile.baselines.running,
              },
            },
          }
        }),

      // ------------------------------------------------- profile / settings
      updateProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      setUnits: (u) => set({ units: u }),

      // ------------------------------------------------- plan
      updateExercise: (dayKey, exId, patch) =>
        set((s) => ({
          plan: s.plan.map((d) =>
            d.key === dayKey
              ? { ...d, exercises: d.exercises.map((e) => (e.id === exId ? { ...e, ...patch } : e)) }
              : d,
          ),
        })),
      addExercise: (dayKey, ex) =>
        set((s) => ({
          plan: s.plan.map((d) =>
            d.key === dayKey ? { ...d, exercises: [...d.exercises, { ...ex, id: uid('ex') }] } : d,
          ),
        })),
      removeExercise: (dayKey, exId) =>
        set((s) => ({
          plan: s.plan.map((d) =>
            d.key === dayKey ? { ...d, exercises: d.exercises.filter((e) => e.id !== exId) } : d,
          ),
        })),
      moveExercise: (dayKey, exId, dir) =>
        set((s) => ({
          plan: s.plan.map((d) => {
            if (d.key !== dayKey) return d
            const idx = d.exercises.findIndex((e) => e.id === exId)
            const next = idx + dir
            if (idx < 0 || next < 0 || next >= d.exercises.length) return d
            const arr = [...d.exercises]
            ;[arr[idx], arr[next]] = [arr[next], arr[idx]]
            return { ...d, exercises: arr }
          }),
        })),
      updateDay: (dayKey, patch) =>
        set((s) => ({ plan: s.plan.map((d) => (d.key === dayKey ? { ...d, ...patch } : d)) })),

      // ------------------------------------------------- workout session
      startSession: (dayKey) => {
        const day = get().plan.find((d) => d.key === dayKey)
        if (!day || day.isRest) return
        const exercises: LoggedExercise[] = day.exercises.map((e) => ({
          exerciseId: e.id,
          name: e.name,
          metric: e.metric,
          targetReps: e.reps,
          targetHold: e.holdSeconds,
          notes: '',
          sets: Array.from({ length: e.sets }, () => ({
            reps: undefined,
            weightKg: e.weightKg,
            holdSeconds: undefined,
            rpe: undefined,
            done: false,
          })),
        }))
        set({
          activeSession: {
            id: uid('sess'),
            dayKey,
            title: day.title,
            startedAt: new Date().toISOString(),
            currentIndex: 0,
            exercises,
          },
        })
      },
      setSessionIndex: (i) =>
        set((s) => (s.activeSession ? { activeSession: { ...s.activeSession, currentIndex: i } } : {})),
      updateSessionSet: (exIdx, setIdx, patch) =>
        set((s) => {
          if (!s.activeSession) return {}
          const exercises = s.activeSession.exercises.map((ex, i) =>
            i === exIdx
              ? { ...ex, sets: ex.sets.map((st, j) => (j === setIdx ? { ...st, ...patch } : st)) }
              : ex,
          )
          return { activeSession: { ...s.activeSession, exercises } }
        }),
      addSessionSet: (exIdx) =>
        set((s) => {
          if (!s.activeSession) return {}
          const exercises = s.activeSession.exercises.map((ex, i) =>
            i === exIdx
              ? { ...ex, sets: [...ex.sets, { done: false, weightKg: ex.sets[ex.sets.length - 1]?.weightKg }] }
              : ex,
          )
          return { activeSession: { ...s.activeSession, exercises } }
        }),
      removeSessionSet: (exIdx, setIdx) =>
        set((s) => {
          if (!s.activeSession) return {}
          const exercises = s.activeSession.exercises.map((ex, i) =>
            i === exIdx ? { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) } : ex,
          )
          return { activeSession: { ...s.activeSession, exercises } }
        }),
      setExerciseNotes: (exIdx, notes) =>
        set((s) => {
          if (!s.activeSession) return {}
          const exercises = s.activeSession.exercises.map((ex, i) =>
            i === exIdx ? { ...ex, notes } : ex,
          )
          return { activeSession: { ...s.activeSession, exercises } }
        }),
      skipExercise: (exIdx) =>
        set((s) => {
          if (!s.activeSession) return {}
          const exercises = s.activeSession.exercises.map((ex, i) =>
            i === exIdx ? { ...ex, skipped: !ex.skipped } : ex,
          )
          return { activeSession: { ...s.activeSession, exercises } }
        }),
      cancelSession: () => set({ activeSession: null }),

      finishSession: (notes) => {
        const s = get()
        const sess = s.activeSession
        if (!sess) return null
        const finishedAt = new Date().toISOString()
        const durationSeconds = Math.round(
          (new Date(finishedAt).getTime() - new Date(sess.startedAt).getTime()) / 1000,
        )
        const kept = sess.exercises.filter((ex) => !ex.skipped)
        let totalSets = 0
        let totalReps = 0
        let totalVolumeKg = 0
        for (const ex of kept) {
          for (const st of ex.sets) {
            if (!st.done) continue
            totalSets++
            totalReps += st.reps ?? 0
            totalVolumeKg += (st.reps ?? 0) * (st.weightKg ?? 0)
          }
        }
        // PR detection vs. prior logs
        const prs: string[] = []
        const prevLogs = s.workoutLogs
        for (const ex of kept) {
          const maxReps = Math.max(0, ...ex.sets.filter((x) => x.done && x.reps).map((x) => x.reps!))
          const maxHold = Math.max(0, ...ex.sets.filter((x) => x.done && x.holdSeconds).map((x) => x.holdSeconds!))
          const maxWeightedReps = Math.max(
            0,
            ...ex.sets.filter((x) => x.done && (x.weightKg ?? 0) > 0 && x.reps).map((x) => x.reps!),
          )
          let prevBestReps = 0
          let prevBestHold = 0
          for (const log of prevLogs) {
            for (const le of log.exercises) {
              if (le.name !== ex.name) continue
              for (const st of le.sets) {
                if (st.reps) prevBestReps = Math.max(prevBestReps, st.reps)
                if (st.holdSeconds) prevBestHold = Math.max(prevBestHold, st.holdSeconds)
              }
            }
          }
          if (maxReps > prevBestReps && maxReps > 0 && prevBestReps > 0)
            prs.push(`${ex.name}: ${maxReps} reps (PR)`)
          if (maxHold > prevBestHold && maxHold > 0 && prevBestHold > 0)
            prs.push(`${ex.name}: ${maxHold}s hold (PR)`)
          if (maxWeightedReps > 0) {
            // noop: weighted PR already captured by reps comparison
          }
        }

        const log: WorkoutLog = {
          id: uid('log'),
          date: todayISO(),
          startedAt: sess.startedAt,
          finishedAt,
          dayKey: sess.dayKey,
          title: sess.title,
          durationSeconds,
          exercises: kept,
          notes,
          totalSets,
          totalReps,
          totalVolumeKg,
          prs,
        }

        // auto-mark programme day complete for current week
        const programme = s.programme.map((w) =>
          w.week === s.currentWeek
            ? { ...w, completedDays: { ...w.completedDays, [sess.dayKey]: true } }
            : w,
        )

        set({ workoutLogs: [log, ...s.workoutLogs], activeSession: null, programme })
        return log
      },
      deleteWorkoutLog: (id) => set((s) => ({ workoutLogs: s.workoutLogs.filter((l) => l.id !== id) })),

      // ------------------------------------------------- skills
      updateSkill: (id, patch) =>
        set((s) => ({ skills: s.skills.map((sk) => (sk.id === id ? { ...sk, ...patch } : sk)) })),
      addSkillEntry: (skillId, entry) =>
        set((s) => ({
          skills: s.skills.map((sk) => {
            if (sk.id !== skillId) return sk
            const e: SkillEntry = { ...entry, id: uid('se') }
            const bestHoldSeconds = Math.max(sk.bestHoldSeconds ?? 0, entry.holdSeconds ?? 0) || undefined
            const bestReps = Math.max(sk.bestReps ?? 0, entry.reps ?? 0) || undefined
            return {
              ...sk,
              history: [e, ...sk.history],
              bestHoldSeconds,
              bestReps,
              currentProgressionId: entry.progressionId || sk.currentProgressionId,
            }
          }),
        })),
      deleteSkillEntry: (skillId, entryId) =>
        set((s) => ({
          skills: s.skills.map((sk) =>
            sk.id === skillId ? { ...sk, history: sk.history.filter((h) => h.id !== entryId) } : sk,
          ),
        })),

      // ------------------------------------------------- metrics
      addMetricEntry: (metricId, value, date, note) =>
        set((s) => ({
          metricEntries: [{ id: uid('me'), metricId, value, date, note }, ...s.metricEntries],
        })),
      deleteMetricEntry: (id) =>
        set((s) => ({ metricEntries: s.metricEntries.filter((m) => m.id !== id) })),
      addCustomMetric: (def) =>
        set((s) => ({ metrics: [...s.metrics, { ...def, id: uid('m') }] })),

      // ------------------------------------------------- nutrition
      updateNutritionTargets: (patch) =>
        set((s) => ({ nutritionTargets: { ...s.nutritionTargets, ...patch } })),
      addFood: (food) => set((s) => ({ foods: [...s.foods, { ...food, id: uid('food'), custom: true }] })),
      deleteFood: (id) => set((s) => ({ foods: s.foods.filter((f) => f.id !== id) })),
      addMeal: ({ date, meal, foodId, quantity }) =>
        set((s) => {
          const food = foodById(s.foods, foodId)
          if (!food) return {}
          const q = quantity
          const entry: MealEntry = {
            id: uid('meal'),
            date,
            meal,
            foodId,
            foodName: food.name,
            quantity: q,
            calories: Math.round(food.calories * q),
            proteinG: Math.round(food.proteinG * q * 10) / 10,
            carbsG: Math.round(food.carbsG * q * 10) / 10,
            fatG: Math.round(food.fatG * q * 10) / 10,
          }
          return { meals: [entry, ...s.meals] }
        }),
      deleteMeal: (id) => set((s) => ({ meals: s.meals.filter((m) => m.id !== id) })),
      setWater: (date, ml) =>
        set((s) => {
          const exists = s.water.find((w) => w.date === date)
          const water = exists
            ? s.water.map((w) => (w.date === date ? { ...w, ml } : w))
            : [...s.water, { date, ml }]
          return { water }
        }),

      // ------------------------------------------------- cardio
      addRun: (run) => set((s) => ({ runs: [{ ...run, id: uid('run') }, ...s.runs] })),
      deleteRun: (id) => set((s) => ({ runs: s.runs.filter((r) => r.id !== id) })),
      addSkip: (skip) => set((s) => ({ skips: [{ ...skip, id: uid('skip') }, ...s.skips] })),
      deleteSkip: (id) => set((s) => ({ skips: s.skips.filter((k) => k.id !== id) })),

      // ------------------------------------------------- recovery
      addRecovery: (entry) =>
        set((s) => {
          // one entry per date — replace if exists
          const filtered = s.recovery.filter((r) => r.date !== entry.date)
          return { recovery: [{ ...entry, id: uid('rec') }, ...filtered] }
        }),
      deleteRecovery: (id) => set((s) => ({ recovery: s.recovery.filter((r) => r.id !== id) })),

      // ------------------------------------------------- programme
      setCurrentWeek: (week) => set({ currentWeek: Math.min(12, Math.max(1, week)) }),
      toggleProgrammeDay: (week, day, kind) =>
        set((s) => ({
          programme: s.programme.map((w) => {
            if (w.week !== week) return w
            if (kind === 'completed') {
              const val = !w.completedDays[day]
              return {
                ...w,
                completedDays: { ...w.completedDays, [day]: val },
                missedDays: val ? { ...w.missedDays, [day]: false } : w.missedDays,
              }
            } else {
              const val = !w.missedDays[day]
              return {
                ...w,
                missedDays: { ...w.missedDays, [day]: val },
                completedDays: val ? { ...w.completedDays, [day]: false } : w.completedDays,
              }
            }
          }),
        })),
      setProgrammeNotes: (week, notes) =>
        set((s) => ({ programme: s.programme.map((w) => (w.week === week ? { ...w, notes } : w)) })),

      // ------------------------------------------------- milestones
      updateMilestone: (id, patch) =>
        set((s) => ({ milestones: s.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),

      // ------------------------------------------------- academy
      updateAcademyVision: (patch) => set((s) => ({ academyVision: { ...s.academyVision, ...patch } })),
      addAcademyClass: (c) =>
        set((s) => ({ academyClasses: [...s.academyClasses, { ...c, id: uid('cls') }] })),
      updateAcademyClass: (id, patch) =>
        set((s) => ({
          academyClasses: s.academyClasses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        })),
      removeAcademyClass: (id) =>
        set((s) => ({ academyClasses: s.academyClasses.filter((c) => c.id !== id) })),
      toggleEquipment: (id) =>
        set((s) => ({
          academyEquipment: s.academyEquipment.map((e) =>
            e.id === id ? { ...e, acquired: !e.acquired } : e,
          ),
        })),
      updateEquipment: (id, patch) =>
        set((s) => ({
          academyEquipment: s.academyEquipment.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        })),
      addEquipment: (item) =>
        set((s) => ({ academyEquipment: [...s.academyEquipment, { ...item, id: uid('eq') }] })),
      removeEquipment: (id) =>
        set((s) => ({ academyEquipment: s.academyEquipment.filter((e) => e.id !== id) })),
      updateFinancials: (patch) =>
        set((s) => ({ academyFinancials: { ...s.academyFinancials, ...patch } })),

      // ------------------------------------------------- data management
      exportData: () => {
        const s = get()
        const { ...data } = s
        // strip functions implicitly by selecting known keys
        const snapshot = JSON.stringify(
          {
            version: s.version,
            units: s.units,
            onboarded: s.onboarded,
            profile: s.profile,
            plan: s.plan,
            workoutLogs: s.workoutLogs,
            skills: s.skills,
            metrics: s.metrics,
            metricEntries: s.metricEntries,
            nutritionTargets: s.nutritionTargets,
            foods: s.foods,
            meals: s.meals,
            water: s.water,
            runs: s.runs,
            skips: s.skips,
            recovery: s.recovery,
            programme: s.programme,
            currentWeek: s.currentWeek,
            milestones: s.milestones,
            academyVision: s.academyVision,
            academyClasses: s.academyClasses,
            academyEquipment: s.academyEquipment,
            academyFinancials: s.academyFinancials,
          },
          null,
          2,
        )
        void data
        return snapshot
      },
      importData: (json) => {
        try {
          const parsed = JSON.parse(json) as Partial<AppState>
          if (!parsed || typeof parsed !== 'object') return false
          const base = createInitialState()
          set({ ...base, ...parsed, activeSession: null })
          return true
        } catch {
          return false
        }
      },
      resetAll: () => set({ ...createInitialState() }),
    }),
    {
      name: 'calisthenics-athlete-os',
      version: STORE_VERSION,
      storage: createJSONStorage(() => userNamespacedStorage),
      partialize: (s) => {
        // persist everything except the action functions (zustand handles that)
        const { ...rest } = s
        return rest
      },
      merge: (persisted, current) => {
        // deep-ish merge so new default keys appear for existing users
        const p = (persisted ?? {}) as Partial<AppState>
        return { ...current, ...p }
      },
    },
  ),
)