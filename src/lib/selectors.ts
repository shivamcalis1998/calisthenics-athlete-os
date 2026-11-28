import type { AppState, WeekdayKey } from '@/store/types'
import { WEEKDAY_ORDER } from '@/data/programme'
import { todayISO } from './utils'

export function todayKey(): WeekdayKey {
  const js = new Date().getDay() // 0 Sun .. 6 Sat
  const map: WeekdayKey[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  return map[js]
}

export function getDayPlan(state: Pick<AppState, 'plan'>, key: WeekdayKey) {
  return state.plan.find((d) => d.key === key)
}

/** Current streak = consecutive days (ending today or yesterday) with a logged workout. */
export function computeStreak(logs: { date: string }[]): number {
  if (!logs.length) return 0
  const dates = new Set(logs.map((l) => l.date))
  let streak = 0
  const cursor = new Date()
  // allow today or yesterday as the anchor
  const todayStr = todayISO()
  if (!dates.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1)
    const y = cursor.toISOString().slice(0, 10)
    if (!dates.has(y)) return 0
  }
  for (;;) {
    const d = cursor.toISOString().slice(0, 10)
    if (dates.has(d)) {
      streak++
      cursor.setDate(cursor.getDate() - 1)
    } else {
      break
    }
  }
  return streak
}

/** Weekly completion % for the current programme week. */
export function weeklyCompletion(state: Pick<AppState, 'programme' | 'currentWeek' | 'plan'>): number {
  const week = state.programme.find((w) => w.week === state.currentWeek)
  if (!week) return 0
  const trainingDays = state.plan.filter((d) => !d.isRest).length
  const completed = WEEKDAY_ORDER.filter((k) => week.completedDays[k]).length
  return trainingDays ? Math.round((completed / trainingDays) * 100) : 0
}

export function sessionsThisWeekFromLogs(logs: { date: string }[]): number {
  const now = new Date()
  const day = (now.getDay() + 6) % 7 // Monday = 0
  const monday = new Date(now)
  monday.setDate(now.getDate() - day)
  monday.setHours(0, 0, 0, 0)
  return logs.filter((l) => new Date(l.date + 'T00:00:00') >= monday).length
}

/** Latest value for a metric id. */
export function latestMetric(state: Pick<AppState, 'metricEntries'>, metricId: string) {
  const entries = state.metricEntries
    .filter((e) => e.metricId === metricId)
    .sort((a, b) => a.date.localeCompare(b.date))
  return entries.length ? entries[entries.length - 1] : null
}

export function bestMetric(
  state: Pick<AppState, 'metricEntries' | 'metrics'>,
  metricId: string,
): number | null {
  const def = state.metrics.find((m) => m.id === metricId)
  const vals = state.metricEntries.filter((e) => e.metricId === metricId).map((e) => e.value)
  if (!vals.length) return null
  if (def && !def.higherIsBetter) return Math.min(...vals)
  return Math.max(...vals)
}

export function nutritionForDate(state: Pick<AppState, 'meals'>, date: string) {
  const meals = state.meals.filter((m) => m.date === date)
  return meals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: acc.proteinG + m.proteinG,
      carbsG: acc.carbsG + m.carbsG,
      fatG: acc.fatG + m.fatG,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  )
}

export function waterForDate(state: Pick<AppState, 'water'>, date: string) {
  return state.water.find((w) => w.date === date)?.ml ?? 0
}
