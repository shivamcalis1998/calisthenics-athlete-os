'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api/client'
import { cacheGet, cacheSet } from '@/lib/cache'
import { useNavigate } from '@/components/router'
import { Icons } from '@/components/icons'
import { Button, PageSkeleton, EmptyState } from '@/components/ui'
import { UserDetailView, type UsageUser } from './UsageDashboard'

export default function UsageUserDetail({ id }: { id: string }) {
  const fromCache = (cacheGet<UsageUser[]>('usage') ?? []).find((x) => x.id === id) ?? null
  const [user, setUser] = useState<UsageUser | null>(fromCache)
  const [loading, setLoading] = useState(!fromCache)
  const [err, setErr] = useState<string | null>(null)
  const nav = useNavigate()

  useEffect(() => {
    if (user) return
    let alive = true
    api.usage()
      .then((res) => {
        if (!alive) return
        const list = (res.users ?? []) as UsageUser[]
        cacheSet('usage', list)
        const found = list.find((x) => x.id === id) ?? null
        setUser(found)
        if (!found) setErr('This user could not be found.')
      })
      .catch((e) => { if (alive) setErr(e instanceof Error ? e.message : 'Failed to load user.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [id, user])

  const back = (
    <button
      onClick={() => nav('/usage')}
      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted transition-all hover:bg-ink-600 hover:text-white focus-ring"
    >
      <Icons.ChevronLeft size={16} /> All users
    </button>
  )

  if (loading && !user) {
    return (
      <div className="animate-fade-in">
        <div className="mb-4">{back}</div>
        <PageSkeleton cards={5} columns={1} />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="animate-fade-in">
        <div className="mb-4">{back}</div>
        <EmptyState
          icon="Users"
          title="User not found"
          description={err ?? 'Return to the usage dashboard and try again.'}
          action={<Button variant="secondary" icon="ChevronLeft" onClick={() => nav('/usage')}>Back to users</Button>}
        />
      </div>
    )
  }

  return (
    <div className="animate-fade-in">
      <div className="mb-4">{back}</div>
      <UserDetailView u={user} />
    </div>
  )
}
