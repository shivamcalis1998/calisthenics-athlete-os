'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Layout from '@/components/Layout'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/store/useAuth'

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const ready = useAuth((s) => s.ready)
  const user = useAuth((s) => s.user)
  const onboarded = useStore((s) => s.onboarded)

  useEffect(() => {
    if (ready && user && !onboarded) router.replace('/onboarding')
  }, [ready, user, onboarded, router])

  // Providers shows a splash until ready; guard the brief window before redirect.
  if (!ready || !user || !onboarded) return null

  return <Layout>{children}</Layout>
}
