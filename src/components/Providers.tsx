'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Activity } from 'lucide-react'
import { useAuth, type AuthUser } from '@/store/useAuth'
import { useStore } from '@/store/useStore'
import { getSupabaseBrowser, isSupabaseConfigured } from '@/lib/supabase/client'
import { TEST_MODE } from '@/lib/flags'
import type { Session, User } from '@supabase/supabase-js'

const TEST_USER: AuthUser = { id: 'local-test', name: 'Test Athlete', provider: 'local' }

function mapUser(u: User): AuthUser {
  const meta = u.user_metadata ?? {}
  return {
    id: u.id,
    name: (meta.full_name as string) || (meta.name as string) || u.email || 'Athlete',
    email: u.email ?? undefined,
    picture: (meta.avatar_url as string) || (meta.picture as string) || undefined,
    provider: 'google',
  }
}

const PUBLIC = ['/login', '/auth', '/privacy', '/terms']

export default function Providers({ children }: { children: React.ReactNode }) {
  const user = useAuth((s) => s.user)
  const ready = useAuth((s) => s.ready)
  const setUser = useAuth((s) => s.setUser)
  const setReady = useAuth((s) => s.setReady)
  const [sessionChecked, setSessionChecked] = useState(!isSupabaseConfigured)
  const router = useRouter()
  const pathname = usePathname() ?? '/'

  // 1) Resolve Supabase session (configured mode) and subscribe to changes.
  useEffect(() => {
    if (TEST_MODE) {
      if (!useAuth.getState().user) setUser(TEST_USER)
      setSessionChecked(true)
      return
    }
    const supabase = getSupabaseBrowser()
    if (!supabase) { setSessionChecked(true); return }
    let active = true
    supabase.auth.getUser().then(({ data }: { data: { user: User | null } }) => {
      if (!active) return
      setUser(data.user ? mapUser(data.user) : null)
      setSessionChecked(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event: string, session: Session | null) => {
      setUser(session?.user ? mapUser(session.user) : null)
      setSessionChecked(true)
    })
    return () => { active = false; sub.subscription.unsubscribe() }
  }, [setUser])

  // 2) When the user is known, hydrate the few UI fields (onboarded, name,
  //    current week) from the normalized backend. All feature data lives in
  //    /api/* and is fetched per screen — no localStorage, no JSONB blob.
  useEffect(() => {
    if (!sessionChecked) return
    const uid = user?.id ?? null
    if (!uid) { setReady(true); return }

    let cancelled = false
    setReady(false)
    ;(async () => {
      if (TEST_MODE) {
        useStore.setState({ onboarded: true })
        if (!cancelled) setReady(true)
        return
      }
      try {
        const res = await fetch('/api/profile', { cache: 'no-store' })
        if (res.ok && !cancelled) {
          const { profile, settings } = await res.json()
          const cur = useStore.getState()
          useStore.setState({
            onboarded: settings?.onboarded ?? false,
            currentWeek: settings?.current_week ?? cur.currentWeek,
            units: settings?.units ?? cur.units,
            profile: { ...cur.profile, name: profile?.name ?? cur.profile.name },
          })
        }
      } catch { /* leave in-memory defaults */ }
      if (!cancelled) setReady(true)
    })()

    return () => { cancelled = true }
  }, [user?.id, sessionChecked, setReady])

  // 3) Light client-side gating (middleware also guards when Supabase is on).
  useEffect(() => {
    if (!ready) return
    const isPublic = PUBLIC.some((p) => pathname.startsWith(p))
    if (!user && !isPublic) router.replace('/login')
    if (user && pathname === '/login') router.replace('/')
  }, [ready, user, pathname, router])

  if (!sessionChecked || (user && !ready)) return <Splash />

  return <>{children}</>
}

function Splash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <span className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-lime text-ink-900">
        <Activity size={26} strokeWidth={2.6} />
      </span>
      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Loading your OS…</div>
    </div>
  )
}
