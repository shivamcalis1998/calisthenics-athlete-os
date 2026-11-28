'use client'

import { useRef, useState } from 'react'
import { Icons } from '@/components/icons'
import { useStore } from '@/store/useStore'
import { useAuth, signOut } from '@/store/useAuth'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { Card, CardHeader, Button, Badge, Input, Textarea, Field, PageHeader, Segmented, Modal } from '@/components/ui'
import { toast } from '@/components/Toast'
import { downloadFile, toCSV, todayISO } from '@/lib/utils'

export default function Settings() {
  const state = useStore()
  const { updateProfile, setUnits, exportData, importData, resetAll } = useStore()
  const authUser = useAuth((s) => s.user)
  const p = state.profile
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [equipText, setEquipText] = useState(p.equipment.join('\n'))

  const doExportJSON = () => {
    downloadFile(`athlete-os-backup-${todayISO()}.json`, exportData())
    toast.success('Backup downloaded')
  }

  const doExportWorkoutsCSV = () => {
    const rows = state.workoutLogs.map((l) => ({
      date: l.date, title: l.title, durationMin: Math.round(l.durationSeconds / 60),
      exercises: l.exercises.length, totalSets: l.totalSets, totalReps: l.totalReps, volumeKg: Math.round(l.totalVolumeKg), prs: l.prs.join('; '),
    }))
    if (!rows.length) return toast.error('No workouts to export')
    downloadFile(`workouts-${todayISO()}.csv`, toCSV(rows), 'text/csv')
    toast.success('Workouts exported')
  }

  const doExportProgressCSV = () => {
    const rows = state.metricEntries.map((e) => {
      const m = state.metrics.find((x) => x.id === e.metricId)
      return { date: e.date, metric: m?.label ?? e.metricId, value: e.value, unit: m?.unit ?? '', note: e.note ?? '' }
    })
    if (!rows.length) return toast.error('No progress data to export')
    downloadFile(`progress-${todayISO()}.csv`, toCSV(rows), 'text/csv')
    toast.success('Progress exported')
  }

  const onImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const ok = importData(String(reader.result))
      if (ok) { toast.success('Backup restored'); setTimeout(() => location.reload(), 600) }
      else toast.error('Invalid backup file')
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const saveEquipment = () => {
    updateProfile({ equipment: equipText.split('\n').map((s) => s.trim()).filter(Boolean) })
    toast.success('Equipment updated')
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader title="Settings" subtitle="Manage your profile, preferences and data." />

      {/* Account */}
      <Card>
        <CardHeader title="Account" icon="User" />
        <div className="flex flex-col gap-3 px-5 pb-5 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-line bg-ink-600 text-sm font-bold text-lime">
              {authUser?.picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={authUser.picture} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                (authUser?.name ?? p.name).slice(0, 1).toUpperCase() || 'A'
              )}
            </span>
            <div>
              <div className="text-sm font-semibold text-white">{authUser?.name ?? p.name}</div>
              <div className="flex items-center gap-2 text-xs text-muted">
                {authUser?.email ?? 'Local profile'}
                <Badge tone={authUser?.provider === 'google' ? 'lime' : 'muted'}>
                  {authUser?.provider === 'google' ? 'Google' : 'Local'}
                </Badge>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={isSupabaseConfigured ? 'lime' : 'amber'}>
              {isSupabaseConfigured ? 'Cloud sync on' : 'Local only'}
            </Badge>
            <Button variant="outline" icon="LogOut" onClick={() => signOut()}>Sign out</Button>
          </div>
        </div>
      </Card>

      {/* Profile */}
      <Card>
        <CardHeader title="Athlete profile" icon="User" />
        <div className="grid grid-cols-1 gap-3 px-5 pb-5 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name"><Input value={p.name} onChange={(e) => updateProfile({ name: e.target.value })} /></Field>
          <Field label="Height (cm)"><Input type="number" value={p.heightCm} onChange={(e) => updateProfile({ heightCm: Number(e.target.value) })} /></Field>
          <Field label="Weight (kg)"><Input type="number" value={p.weightKg} onChange={(e) => updateProfile({ weightKg: Number(e.target.value) })} /></Field>
          <Field label="Training days / week"><Input type="number" min={1} max={7} value={p.trainingDaysPerWeek} onChange={(e) => updateProfile({ trainingDaysPerWeek: Number(e.target.value) })} /></Field>
          <Field label="Session length (min)"><Input type="number" value={p.sessionMinutes} onChange={(e) => updateProfile({ sessionMinutes: Number(e.target.value) })} /></Field>
          <Field label="Rest day"><Input value={p.restDay} onChange={(e) => updateProfile({ restDay: e.target.value })} /></Field>
          <Field label="Programme start date"><Input type="date" value={p.startDate} onChange={(e) => updateProfile({ startDate: e.target.value })} /></Field>
          <Field label="Current injuries"><Input value={p.baselines.injuries} onChange={(e) => updateProfile({ baselines: { ...p.baselines, injuries: e.target.value } })} /></Field>
        </div>
      </Card>

      {/* Baselines */}
      <Card>
        <CardHeader title="Baselines" icon="Flag" subtitle="Your starting numbers (used as fallbacks on the dashboard)" />
        <div className="grid grid-cols-1 gap-3 px-5 pb-5 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Pull-ups"><Input value={p.baselines.pullUps} onChange={(e) => updateProfile({ baselines: { ...p.baselines, pullUps: e.target.value } })} /></Field>
          <Field label="Dips"><Input value={p.baselines.dips} onChange={(e) => updateProfile({ baselines: { ...p.baselines, dips: e.target.value } })} /></Field>
          <Field label="Push-ups"><Input value={p.baselines.pushUps} onChange={(e) => updateProfile({ baselines: { ...p.baselines, pushUps: e.target.value } })} /></Field>
          <Field label="Total push-ups"><Input value={p.baselines.totalPushUps} onChange={(e) => updateProfile({ baselines: { ...p.baselines, totalPushUps: e.target.value } })} /></Field>
          <Field label="L-sit (sec)"><Input type="number" value={p.baselines.lSitSeconds} onChange={(e) => updateProfile({ baselines: { ...p.baselines, lSitSeconds: Number(e.target.value) } })} /></Field>
          <Field label="Wall handstand (sec)"><Input type="number" value={p.baselines.wallHandstandSeconds} onChange={(e) => updateProfile({ baselines: { ...p.baselines, wallHandstandSeconds: Number(e.target.value) } })} /></Field>
          <Field label="Running" className="sm:col-span-2"><Input value={p.baselines.running} onChange={(e) => updateProfile({ baselines: { ...p.baselines, running: e.target.value } })} /></Field>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Equipment + objectives */}
        <Card>
          <CardHeader title="Equipment" icon="Dumbbell" subtitle="One item per line" />
          <div className="px-5 pb-5 pt-4">
            <Textarea value={equipText} onChange={(e) => setEquipText(e.target.value)} className="min-h-[110px]" />
            <Button size="sm" variant="primary" icon="Save" className="mt-2" onClick={saveEquipment}>Save equipment</Button>
          </div>
        </Card>

        <Card>
          <CardHeader title="Objectives" icon="Target" subtitle="Your main goals" />
          <div className="flex flex-wrap gap-1.5 px-5 pb-5 pt-4">
            {p.objectives.map((o) => <Badge key={o} tone="lime">{o}</Badge>)}
          </div>
        </Card>
      </div>

      {/* Preferences */}
      <Card>
        <CardHeader title="Preferences" icon="SlidersHorizontal" />
        <div className="flex items-center justify-between px-5 pb-5 pt-4">
          <div><div className="text-sm font-medium text-white">Units</div><div className="text-xs text-muted">Metric is recommended for calisthenics</div></div>
          <Segmented options={[{ value: 'metric', label: 'Metric (kg/km)' }, { value: 'imperial', label: 'Imperial (lb/mi)' }]} value={state.units} onChange={(u) => setUnits(u as typeof state.units)} />
        </div>
      </Card>

      {/* Data management */}
      <Card>
        <CardHeader title="Data management" icon="Database" subtitle="Everything is stored locally in your browser" />
        <div className="grid grid-cols-1 gap-3 px-5 pb-5 pt-4 sm:grid-cols-2">
          <DataBtn icon="Download" title="Backup (JSON)" desc="Download your full data" onClick={doExportJSON} />
          <DataBtn icon="Upload" title="Restore backup" desc="Import a JSON backup" onClick={() => fileRef.current?.click()} />
          <DataBtn icon="FileSpreadsheet" title="Export workouts (CSV)" desc="Your training history" onClick={doExportWorkoutsCSV} />
          <DataBtn icon="FileSpreadsheet" title="Export progress (CSV)" desc="All tracked metrics" onClick={doExportProgressCSV} />
        </div>
        <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={onImport} />
        <div className="border-t border-line px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-red-300">Reset all data</div>
              <div className="text-xs text-muted">Restores demo/baseline data. This cannot be undone — back up first.</div>
            </div>
            <Button variant="danger" icon="Trash2" onClick={() => setConfirmReset(true)}>Reset</Button>
          </div>
        </div>
      </Card>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-ink-800/40 p-3 text-[11px] text-muted-soft">
        <Icons.ShieldCheck size={14} className="mt-0.5 shrink-0" />
        Your data never leaves your device — it is stored in this browser's local storage. To move to another device or enable cloud sync later, export a backup (and see the README for the Supabase integration path).
      </div>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset all data?"
        size="sm"
        footer={<><Button variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button><Button variant="danger" icon="Trash2" onClick={() => { resetAll(); setConfirmReset(false); toast.success('Data reset to baseline'); setTimeout(() => location.reload(), 500) }}>Reset everything</Button></>}
      >
        <p className="text-sm text-muted">This erases all logged workouts, progress, nutrition, cardio and recovery data and restores the baseline programme. Export a backup first if you want to keep it.</p>
      </Modal>
    </div>
  )
}

function DataBtn({ icon, title, desc, onClick }: { icon: keyof typeof Icons; title: string; desc: string; onClick: () => void }) {
  const Icon = Icons[icon] as React.ElementType
  return (
    <button onClick={onClick} className="flex items-center gap-3 rounded-xl border border-line bg-ink-800/40 p-3.5 text-left transition hover:border-line-strong hover:bg-ink-600 focus-ring">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-500 text-lime"><Icon size={18} /></span>
      <div><div className="text-sm font-medium text-white">{title}</div><div className="text-xs text-muted">{desc}</div></div>
    </button>
  )
}