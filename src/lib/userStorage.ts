// Per-user namespacing for the Zustand persisted store.
// Each signed-in account (Google sub id, or a local profile id) gets its own
// localStorage bucket so workouts / progression never bleed between users.

let activeUserId = 'guest'

export function setActiveUserId(id: string) {
  activeUserId = id || 'guest'
}

export function getActiveUserId() {
  return activeUserId
}

/** Storage that routes reads/writes to `${name}::${activeUserId}`. */
export const userNamespacedStorage = {
  getItem: (name: string): string | null => {
    try {
      return localStorage.getItem(`${name}::${activeUserId}`)
    } catch {
      return null
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      localStorage.setItem(`${name}::${activeUserId}`, value)
    } catch {
      /* storage full / blocked */
    }
  },
  removeItem: (name: string): void => {
    try {
      localStorage.removeItem(`${name}::${activeUserId}`)
    } catch {
      /* ignore */
    }
  },
}
