// ============================================================================
// Browser-side client for the backend API (app/api/**).
// The store / screens call these instead of importing src/data/* or touching
// Supabase directly — so everything flows through the backend endpoints.
// ============================================================================

import { useAuth } from '@/store/useAuth'

type CacheEntry = { expiresAt: number; value: unknown }
const responseCache = new Map<string, CacheEntry>()
const pendingGets = new Map<string, Promise<unknown>>()
const requestVersions = new Map<string, number>()

function requestKey(path: string) {
  return `${useAuth.getState().user?.id ?? 'anonymous'}:${path}`
}

function invalidate(paths: string[]) {
  const match = new Set(paths)
  const keys = new Set([...responseCache.keys(), ...pendingGets.keys()])
  for (const key of keys) {
    const path = key.slice(key.indexOf(':') + 1)
    if (match.has('*') || match.has(path) || match.has(path.split('?')[0])) {
      responseCache.delete(key)
      pendingGets.delete(key)
      requestVersions.set(key, (requestVersions.get(key) ?? 0) + 1)
    }
  }
}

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

const TTL: Record<string, number> = {
  '/api/catalog': 5 * 60_000,
  '/api/dashboard': 8_000,
  '/api/progress': 8_000,
  '/api/usage': 30_000,
  '/api/usage/days': 30_000,
  '/api/sessions': 20_000,
  '/api/skills': 15_000,
}

const get = <T>(p: string): Promise<T> => {
  const key = requestKey(p)
  const cached = responseCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value as T)
  const pending = pendingGets.get(key)
  if (pending) return pending as Promise<T>
  const version = requestVersions.get(key) ?? 0
  const request = req<T>(p).then((value) => {
    if ((requestVersions.get(key) ?? 0) === version) {
      const ttl = TTL[p] ?? (p.startsWith('/api/usage/days?') ? TTL['/api/usage/days'] : 8_000)
      responseCache.set(key, { value, expiresAt: Date.now() + ttl })
    }
    return value
  }).finally(() => { if (pendingGets.get(key) === request) pendingGets.delete(key) })
  pendingGets.set(key, request)
  return request
}
const getWithSkillHistorySync = async <T>(path: string): Promise<T> => {
  let result = await get<any>(path)
  // Each request syncs at most ten older sessions to avoid database statement
  // timeouts; repeat until this user's history has been fully reconciled.
  while (result?.skillSyncPending) {
    invalidate([path])
    result = await get<any>(path)
  }
  return result as T
}
function invalidateForMutation(path: string) {
  const route = path.split('?')[0]
  if (route === '/api/reset' || route === '/api/account/delete') {
    invalidate(['*'])
    return
  }
  invalidate([route, '/api/bootstrap', '/api/dashboard'])
  if (['/api/sessions', '/api/skills', '/api/day-completions', '/api/recovery', '/api/cardio', '/api/metrics', '/api/plan', '/api/programme'].includes(route)) {
    invalidate(['/api/usage', '/api/usage/days'])
  }
  if (route === '/api/sessions') invalidate(['/api/skills'])
  if (route === '/api/skills') invalidate(['/api/catalog'])
  if (['/api/metrics', '/api/plan', '/api/programme', '/api/cardio'].includes(route)) invalidate(['/api/progress'])
}

const put = <T>(p: string, body: unknown) => req<T>(p, { method: 'PUT', body: JSON.stringify(body) }).then((v) => { invalidateForMutation(p); return v })
const post = <T>(p: string, body?: unknown) => req<T>(p, { method: 'POST', body: body ? JSON.stringify(body) : undefined }).then((v) => { invalidateForMutation(p); return v })
const del = <T>(p: string) => req<T>(p, { method: 'DELETE' }).then((v) => { invalidateForMutation(p); return v })

export const api = {
  // cross-user usage dashboard (every user's aggregated stats)
  usage: () => get<{ users: any[] }>('/api/usage'),
  // per-day / per-exercise completion for one user (done vs missed per day)
  usageDays: (id: string) => get<{ days: any[] }>(`/api/usage/days?user=${encodeURIComponent(id)}`),

  // reference data + whole-state bootstrap + onboarding
  catalog: () => get<any>('/api/catalog'),
  refreshCatalog: () => { invalidate(['/api/catalog', '/api/plan']); return get<any>('/api/catalog') },
  dashboard: () => get<any>('/api/dashboard'),
  progress: () => get<any>('/api/progress'),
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
