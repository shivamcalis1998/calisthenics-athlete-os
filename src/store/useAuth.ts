'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getSupabaseBrowser, isSupabaseConfigured } from '@/lib/supabase/client'

export interface AuthUser {
  id: string
  name: string
  email?: string
  picture?: string
  provider: 'google' | 'local'
}

interface AuthState {
  user: AuthUser | null
  ready: boolean
  setUser: (u: AuthUser | null) => void
  setReady: (r: boolean) => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      ready: false,
      setUser: (u) => set({ user: u }),
      setReady: (r) => set({ ready: r }),
    }),
    {
      name: 'athlete-os-auth',
      // Persist the user only in local-fallback mode. When Supabase is configured,
      // the session cookie is the source of truth and we never cache a stale user.
      partialize: (s) => (isSupabaseConfigured ? {} : { user: s.user }),
    },
  ),
)

/** Start Google OAuth via Supabase. Requires Supabase to be configured. */
export async function signInWithGoogle() {
  const supabase = getSupabaseBrowser()
  if (!supabase) throw new Error('Supabase is not configured')
  await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/auth/callback` },
  })
}

/** Local profile fallback (used when Supabase env vars are absent). */
export function signInLocal(name: string) {
  const clean = name.trim()
  const id = `local-${clean.toLowerCase().replace(/[^a-z0-9]/g, '') || Math.random().toString(36).slice(2)}`
  useAuth.getState().setUser({ id, name: clean, provider: 'local' })
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = getSupabaseBrowser()
    await supabase?.auth.signOut()
  }
  useAuth.getState().setUser(null)
}
