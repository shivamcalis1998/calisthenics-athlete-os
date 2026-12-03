'use client'

import { AIProviderSettings } from '@/components/AIProviderSettings'
import { useState } from 'react'
import { useStore } from '@/store/useStore'
import { useAuth, signOut } from '@/store/useAuth'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { api } from '@/lib/api/client'
import { cacheClear } from '@/lib/cache'
import { Icons } from '@/components/icons'
import { Card, Button, Input, Field, Badge, PageHeader, Modal } from '@/components/ui'
import { Stagger } from '@/components/motion'
import { toast } from '@/components/Toast'
import { downloadFile, todayISO } from '@/lib/utils'

function SectionTitle({ icon, title, sub }: { icon: keyof typeof Icons; title: string; sub?: string }) {
  const Icon = Icons[icon] as React.ElementType
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime/10 text-lime"><Icon size={16} /></span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        {sub && <p className="truncate text-xs text-muted">{sub}</p>}
      </div>
    </div>
  )
}

export default function Settings() {
  const profile = useStore((s) => s.profile)
  const updateProfile = useStore((s) => s.updateProfile)
  const authUser = useAuth((s) => s.user)
  const name = authUser?.name ?? profile.name

  const doExport = async () => {
    try { const b = await api.bootstrap(); downloadFile(`athlete-os-${todayISO()}.json`, JSON.stringify(b, null, 2)); toast.success('Data exported') }
    catch { toast.error('Export failed') }
  }
  const doRefresh = () => { cacheClear(); toast.success('Refreshing data…'); setTimeout(() => location.reload(), 300) }
  const saveName = () => { void api.saveProfile({ name: profile.name || 'Athlete' }).catch(() => toast.error('Could not save name')) }

  const [delOpen, setDelOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const doDelete = async () => {
    setDeleting(true)
    try {
      await api.deleteAccount()
      cacheClear()
      await signOut()
      toast.success('Account deleted')
      setTimeout(() => { window.location.href = '/login' }, 400)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Account deletion failed')
      setDeleting(false)
      setDelOpen(false)
    }
  }

  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)
  const doReset = async () => {
    setResetting(true)
    try {
      await api.resetAll()
      cacheClear()
      toast.success('All data has been reset')
      setTimeout(() => location.reload(), 500)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Reset failed')
      setResetting(false)
      setResetOpen(false)
    }
  }

  return (
    <Stagger className="pb-16">
      <PageHeader title="Settings" subtitle="Your account, profile and data." />
      <AIProviderSettings />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Account */}
        <Card className="p-5">
          <SectionTitle icon="User" title="Account" />
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-ink-600 text-base font-bold text-lime">
                {authUser?.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={authUser.picture} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                ) : name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-white">{name}</div>
                <div className="truncate text-xs text-muted">{authUser?.email ?? 'Local profile'}</div>
              </div>
            </div>
            <Button variant="outline" size="sm" icon="LogOut" onClick={() => signOut()} className="w-full shrink-0 sm:w-auto">Sign out</Button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-3">
            <Badge tone={isSupabaseConfigured ? 'lime' : 'muted'}><Icons.Database size={11} /> {isSupabaseConfigured ? 'Cloud sync on' : 'Local only'}</Badge>
            <span className="text-xs text-muted-soft">{isSupabaseConfigured ? 'Private to your account (RLS).' : 'Stored in this browser.'}</span>
          </div>
        </Card>

        {/* Athlete */}
        <Card className="p-5">
          <SectionTitle icon="Sparkles" title="Athlete profile" />
          <div className="mt-4">
            <Field label="Display name" hint="Shown across your dashboard and workouts.">
              <Input value={profile.name} onChange={(e) => updateProfile({ name: e.target.value })} onBlur={saveName} placeholder="Your name" />
            </Field>
          </div>
        </Card>

        {/* Data */}
        <Card className="p-5">
          <SectionTitle icon="Database" title="Data" sub="Export a backup or refresh from the cloud." />
          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <Button variant="secondary" icon="Download" onClick={() => void doExport()} className="w-full sm:flex-1">Export data (JSON)</Button>
            <Button variant="outline" icon="RotateCcw" onClick={doRefresh} className="w-full sm:flex-1">Refresh data</Button>
          </div>
        </Card>

        {/* About */}
        <Card className="p-5">
          <SectionTitle icon="Info" title="About" />
          <p className="mt-3 text-sm leading-relaxed text-muted">
            <span className="font-semibold text-white">Calisthenics Athlete OS</span> — your personal training command centre.
            The 12-week programme, exercises and progressions are your editable curriculum; everything you log
            (workouts, diet, progress, cardio, recovery, academy plans) is saved privately to your account.
          </p>
        </Card>

        {/* Danger zone */}
        <Card className="border-red-500/25 p-5 lg:col-span-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-300"><Icons.AlertTriangle size={16} /></span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">Reset all data</h3>
              <p className="truncate text-xs text-muted">Permanently wipe every workout, recovery, nutrition, cardio, skill and progress entry.</p>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            This clears all your logged progress and restores a fresh 12-week programme, skill ladders at 0%
            and default plan. Your account and display name are kept. <span className="font-semibold text-red-300">This cannot be undone.</span>
          </p>
          <div className="mt-4">
            <Button variant="danger" icon="Trash2" onClick={() => setResetOpen(true)} className="w-full sm:w-auto">Reset all data</Button>
          </div>
        </Card>

        {/* Delete account */}
        <Card className="border-red-500/25 p-5 lg:col-span-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-300"><Icons.Trash2 size={16} /></span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white">Delete account</h3>
              <p className="truncate text-xs text-muted">Permanently delete your account and every piece of data.</p>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            This removes your login and all data — workouts, plan, skills, progress, nutrition, cardio,
            recovery, academy plans and uploaded images. You will be signed out and cannot sign back into
            this account. <span className="font-semibold text-red-300">This cannot be undone.</span>
          </p>
          <div className="mt-4">
            <Button variant="danger" icon="Trash2" onClick={() => { setConfirmText(''); setDelOpen(true) }} className="w-full sm:w-auto">Delete my account</Button>
          </div>
        </Card>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => !resetting && setResetOpen(false)}
        title="Reset all data?"
        size="sm"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setResetOpen(false)} disabled={resetting} className="w-full sm:w-auto">Cancel</Button>
            <Button variant="danger" icon="Trash2" onClick={() => void doReset()} disabled={resetting} className="w-full sm:w-auto">
              {resetting ? 'Resetting…' : 'Yes, reset everything'}
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Every workout log, recovery check-in, nutrition entry, cardio session, skill progress and personal
          best will be permanently deleted and your plan reset to its defaults. Your account stays signed in.
          <br /><br />
          <span className="font-semibold text-red-300">This action cannot be undone.</span>
        </p>
      </Modal>

      <Modal
        open={delOpen}
        onClose={() => !deleting && setDelOpen(false)}
        title="Delete your account?"
        size="sm"
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setDelOpen(false)} disabled={deleting} className="w-full sm:w-auto">Cancel</Button>
            <Button
              variant="danger"
              icon="Trash2"
              onClick={() => void doDelete()}
              disabled={deleting || confirmText.trim().toUpperCase() !== 'DELETE'}
              className="w-full sm:w-auto"
            >
              {deleting ? 'Deleting…' : 'Delete account'}
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Your account and <span className="font-semibold text-white">all</span> of your data will be permanently
          deleted and you will be signed out. <span className="font-semibold text-red-300">This cannot be undone.</span>
        </p>
        <div className="mt-4">
          <Field label="Type DELETE to confirm">
            <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="DELETE" autoFocus disabled={deleting} />
          </Field>
        </div>
      </Modal>
    </Stagger>
  )
}
