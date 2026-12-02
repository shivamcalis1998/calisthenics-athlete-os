// ============================================================================
// Browser-side client for the backend API (app/api/**).
// The store / screens call these instead of importing src/data/* or touching
// Supabase directly — so everything flows through the backend endpoints.
// ============================================================================

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store',
  })
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      if (body?.error) msg = body.error
    } catch {
      /* ignore */
    }
    throw new Error(msg)
  }
  return (await res.json()) as T
}

const get = <T>(p: string) => req<T>(p)
const getWithSkillHistorySync = async <T>(path: string): Promise<T> => {
  let result = await get<any>(path)
  // Each request syncs at most ten older sessions to avoid database statement
  // timeouts; repeat until this user's history has been fully reconciled.
  while (result?.skillSyncPending) result = await get<any>(path)
  return result as T
}
const put = <T>(p: string, body: unknown) => req<T>(p, { method: 'PUT', body: JSON.stringify(body) })
const post = <T>(p: string, body?: unknown) => req<T>(p, { method: 'POST', body: body ? JSON.stringify(body) : undefined })
const del = <T>(p: string) => req<T>(p, { method: 'DELETE' })

export const api = {
  // cross-user usage dashboard (every user's aggregated stats)
  usage: () => get<{ users: any[] }>('/api/usage'),
  // per-day / per-exercise completion for one user (done vs missed per day)
  usageDays: (id: string) => get<{ days: any[] }>(`/api/usage/days?user=${encodeURIComponent(id)}`),

  // reference data + whole-state bootstrap + onboarding
  catalog: () => get<any>('/api/catalog'),
  bootstrap: () => getWithSkillHistorySync<any>('/api/bootstrap'),
  provision: () => post<{ ok: true }>('/api/bootstrap'),
  // Wipe all progress and restore fresh defaults (keeps the account/profile).
  resetAll: () => post<{ ok: true }>('/api/reset'),
  // Permanently delete the account + all data (cannot be undone).
  deleteAccount: () => post<{ ok: true }>('/api/account/delete'),

  // profile + settings
  getProfile: () => get<any>('/api/profile'),
  saveProfile: (profile?: unknown, settings?: unknown) => put('/api/profile', { profile, settings }),

  // plan (day → sections → exercises)
  getPlan: () => get<any>('/api/plan'),
  savePlan: (plan: unknown) => put('/api/plan', { plan }),

  // exercise images (Supabase Storage)
  uploadExerciseImage: async (file: File): Promise<{ url: string; path: string }> => {
    const body = new FormData()
    body.append('file', file)
    const res = await fetch('/api/plan/image', { method: 'POST', body })
    if (!res.ok) {
      let msg = `${res.status} ${res.statusText}`
      try { const b = await res.json(); if (b?.error) msg = b.error } catch { /* ignore */ }
      throw new Error(msg)
    }
    return res.json()
  },
  deleteExerciseImage: (url: string) => del(`/api/plan/image?url=${encodeURIComponent(url)}`),

  // sessions
  getSessions: () => get<any>('/api/sessions'),
  saveSession: (log: unknown) => post<{ id: string; skillAdvances: string[]; skillSyncError?: string }>('/api/sessions', { log }),
  deleteSession: (id: string) => del(`/api/sessions?id=${encodeURIComponent(id)}`),
  getActiveSession: () => get<any>('/api/sessions/active'),
  saveActiveSession: (session: unknown) => put('/api/sessions/active', { session }),
  clearActiveSession: () => del('/api/sessions/active'),

  // day completions
  getDayCompletions: () => get<any>('/api/day-completions'),
  toggleDayCompletion: (date: string, exerciseId: string, done: boolean) =>
    post('/api/day-completions', { date, exerciseId, done }),
  setDayCompletions: (date: string, exerciseIds: string[]) =>
    put('/api/day-completions', { date, exerciseIds }),

  // skills / metrics
  getSkills: () => getWithSkillHistorySync<any>('/api/skills'),
  saveSkills: (skills: unknown) => put('/api/skills', { skills }),
  getMetrics: () => get<any>('/api/metrics'),
  ensureMetricDef: (def: { id: string; label: string; unit?: string; category?: string; higherIsBetter?: boolean }) =>
    put('/api/metrics', { def }),
  addMetricEntry: (entry: unknown) => post<{ id: string }>('/api/metrics', entry),
  deleteMetricEntry: (id: string) => del(`/api/metrics?id=${encodeURIComponent(id)}`),

  // nutrition
  getNutrition: () => get<any>('/api/nutrition'),
  saveTargets: (targets: unknown) => put('/api/nutrition', { targets }),
  saveWater: (water: { date?: string; ml: number }) => put('/api/nutrition', { water }),
  addFood: (food: unknown) => post<{ id: string }>('/api/nutrition', { food }),
  addMeal: (meal: unknown) => post<{ id: string }>('/api/nutrition', { meal }),
  deleteMeal: (id: string) => del(`/api/nutrition?meal=${encodeURIComponent(id)}`),
  deleteFood: (id: string) => del(`/api/nutrition?food=${encodeURIComponent(id)}`),

  // cardio
  getCardio: () => get<any>('/api/cardio'),
  addRun: (run: unknown) => post<{ id: string }>('/api/cardio', { kind: 'run', ...(run as object) }),
  addSkip: (skip: unknown) => post<{ id: string }>('/api/cardio', { kind: 'skip', ...(skip as object) }),
  deleteCardio: (kind: 'run' | 'skip', id: string) =>
    del(`/api/cardio?kind=${kind}&id=${encodeURIComponent(id)}`),

  // recovery / programme / roadmap / academy
  getRecovery: () => get<any>('/api/recovery'),
  saveRecovery: (entry: unknown) => put('/api/recovery', entry),
  getProgramme: () => get<any>('/api/programme'),
  saveProgramme: (programme: unknown, currentWeek?: number) => put('/api/programme', { programme, currentWeek }),
  markProgrammeDay: (week: number, dayKey: string, status: 'completed' | 'missed' = 'completed') =>
    post('/api/programme', { week, dayKey, status }),
  getRoadmap: () => get<any>('/api/roadmap'),
  saveRoadmap: (milestones?: unknown, roadmapSel?: number) => put('/api/roadmap', { milestones, roadmapSel }),
  getAcademy: () => get<any>('/api/academy'),
  saveAcademy: (acad: unknown) => put('/api/academy', { acad }),
}

export type Api = typeof api
