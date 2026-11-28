import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(url && anon)

/** Server-side Supabase client bound to the request cookies. Null if unconfigured. */
export function getSupabaseServer() {
  if (!isSupabaseConfigured) return null
  const cookieStore = cookies()
  return createServerClient(url!, anon!, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Called from a Server Component — ignored; middleware refreshes the session.
        }
      },
    },
  })
}
