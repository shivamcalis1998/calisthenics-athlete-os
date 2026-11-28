'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Onboarding from '@/screens/Onboarding'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/store/useAuth'

export default function OnboardingRoute() {
  const router = useRouter()
  const ready = useAuth((s) => s.ready)
  const user = useAuth((s) => s.user)
  const onboarded = useStore((s) => s.onboarded)

  useEffect(() => {
    if (ready && user && onboarded) router.replace('/')
  }, [ready, user, onboarded, router])

  if (!ready || !user || onboarded) return null
  return <Onboarding />
}
