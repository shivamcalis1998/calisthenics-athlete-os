'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Activity } from 'lucide-react'
import { useAuth, type AuthUser } from '@/store/useAuth'
import { useStore, snapshotState, applyState } from '@/store/useStore'
import { getSupabaseBrowser, isSupabaseConfigured } from '@/lib/supabase/client'
import { setActiveUserId } from '@/lib/userStorage'
import { loadCloudState, saveCloudState } from '@/lib/sync'
import type { Session, User } from '@supabase/supabase-js'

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

const PUBLIC = ['/login', '/auth']

export default function Providers({ children }: { children: React.ReactNode }) {
  const user = useAuth((s) => s.user)
  const ready = useAuth((s) => s.ready)
  const setUser = useAuth((s) => s.setUser)
  const setReady = useAuth((s) => s.setReady)
  const [sessionChecked, setSessionChecked] = useState(!isSupabaseConfigured)
  const router = useRouter()
  const pathname = usePathname() ?? '/'
  const syncedId = useRef<string | null>(null)

  // 1) Resolve Supabase session (configured mode) and subscribe to changes.
  useEffect(() => {
    const supabase = getSupabaseBrowser()
    if (!supabase) {
      setSessionChecked(true)
      return
    }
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
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [setUser])

  // 2) When the user changes, load their data (local cache + cloud) and sync back.
  useEffect(() => {
    if (!sessionChecked) return
    const uid = user?.id ?? null

    if (!uid) {
      setReady(true)
      return
    }

    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    setReady(false)
    setActiveUserId(uid)
    syncedId.current = uid

    ;(async () => {
      // instant paint from per-user local cache
      try {
        await useStore.persist.rehydrate()
      } catch {
        /* no cache */
      }
      const supabase = getSupabaseBrowser()
      if (supabase) {
        const cloud = await loadCloudState(supabase, uid)
        if (cancelled) return
        if (cloud) {
          applyState(cloud)
        } else {
          await saveCloudState(supabase, uid, snapshotState(useStore.getState()))
        }
      }
      if (!cancelled) setReady(true)
    })()

    // debounced cloud save on any store change
    const unsub = useStore.subscribe((state) => {
      const supabase = getSupabaseBrowser()
      if (!supabase || syncedId.current !== uid) return
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => saveCloudState(supabase, uid, snapshotState(state)), 1500)
    })

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      unsub()
    }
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
