// ============================================================================
// Tiny in-memory client cache for screen data (stale-while-revalidate).
// Lives for the SPA session (cleared on a full page reload). Lets revisited
// pages render instantly from cache while they refresh in the background.
// ============================================================================
const store = new Map<string, unknown>()

export const cacheGet = <T>(key: string): T | undefined => store.get(key) as T | undefined
export const cacheSet = (key: string, value: unknown): void => { store.set(key, value) }
export const cacheHas = (key: string): boolean => store.has(key)
export const cacheClear = (): void => { store.clear() }
