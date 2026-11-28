'use client'

import { createBrowserClient } from '@supabase/ssr'

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

/** True when Supabase env vars are present — otherwise the app runs local-only. */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

let browserClient: ReturnType<typeof createBrowserClient> | null = null

/** Singleton browser Supabase client. Returns null if env isn't configured. */
export function getSupabaseBrowser() {
  if (!isSupabaseConfigured) return null
  if (!browserClient) {
    browserClient = createBrowserClient(SUPABASE_URL!, SUPABASE_ANON_KEY!)
  }
  return browserClient
}
