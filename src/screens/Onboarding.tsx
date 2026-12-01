'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { User, Ruler, Dumbbell, Sparkles, Footprints, CheckCircle2, ChevronRight } from 'lucide-react'
import { useStore, type OnboardingData } from '@/store/useStore'
import { useAuth } from '@/store/useAuth'
import { api } from '@/lib/api/client'
import { cacheClear } from '@/lib/cache'
import { Button, Input, Field } from '@/components/ui'
import { toast } from '@/components/Toast'

type Form = Record<string, string>

const STEPS = [
  { key: 'basics', title: 'Welcome', subtitle: "Let's set up your athlete profile", icon: User },
  { key: 'body', title: 'Body stats', subtitle: 'Height, weight & measurements', icon: Ruler },
  { key: 'strength', title: 'Strength', subtitle: 'What can you do right now?', icon: Dumbbell },
  { key: 'skills', title: 'Static holds', subtitle: 'Your current holds', icon: Sparkles },
  { key: 'endurance', title: 'Endurance', subtitle: 'Running & skipping', icon: Footprints },
  { key: 'review', title: 'All set', subtitle: 'Review and start training', icon: CheckCircle2 },
]

export default function Onboarding() {
  const user = useAuth((s) => s.user)
  const completeOnboarding = useStore((s) => s.completeOnboarding)
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<Form>({ name: user?.name ?? '' })

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const num = (k: string) => (form[k] !== undefined && form[k] !== '' ? Number(form[k]) : undefined)

  const current = STEPS[step]
  const isLast = step === STEPS.length - 1
  const progress = ((step + 1) / STEPS.length) * 100

  const canNext = () => {
    if (current.key === 'basics') return form.name?.trim().length > 0
    if (current.key === 'body') return num('heightCm') && num('weightKg')
    return true
  }

  const finish = async () => {
    if (saving) return
    const runKm = num('runKm')
    const runMin = num('runMin')
    const data: OnboardingData = {
      name: form.name.trim(),
      age: num('age'),
      heightCm: num('heightCm') ?? 181,
      weightKg: num('weightKg') ?? 70,
      waist: num('waist'),
      chest: num('chest'),
      shoulders: num('shoulders'),
      arms: num('arms'),
      thighs: num('thighs'),
      pullUps: num('pullUps'),
      dips: num('dips'),
      pushUps: num('pushUps'),
      squats: num('squats'),
      lSitSeconds: num('lSitSeconds'),
      wallHandstandSeconds: num('wallHandstandSeconds'),
      runKm,
      runMin,
      skipMax: num('skipMax'),
      skipMin: num('skipMin'),
    }
    const skipCount = num('skipMax')
    const skipMinVal = num('skipMin')
    const runningStr = runKm != null && runMin != null ? `${runKm} km in ${runMin} min` : ''
    setSaving(true)
    completeOnboarding(data) // instant in-memory state for the UI
    // Persist to the backend (seed the account, save profile + baselines) BEFORE
    // navigating, so the dashboard loads the real values rather than the seeded
    // defaults (otherwise its own lazy provision+bootstrap races and caches them).
    try {
      await api.provision()
      await api.saveProfile(
        {
          name: data.name, age: data.age, heightCm: data.heightCm, weightKg: data.weightKg,
          baselines: {
            pullUps: data.pullUps != null ? String(data.pullUps) : '',
            dips: data.dips != null ? String(data.dips) : '',
            pushUps: data.pushUps != null ? String(data.pushUps) : '',
            totalPushUps: '',
            lSitSeconds: data.lSitSeconds ?? 0,
            wallHandstandSeconds: data.wallHandstandSeconds ?? 0,
            running: runningStr, injuries: '',
          },
        },
        { onboarded: true },
      )
      const today = new Date().toISOString().slice(0, 10)
      const base: [string, number | undefined][] = [
        ['m-weight', data.weightKg], ['m-waist', data.waist], ['m-chest', data.chest],
        ['m-shoulders', data.shoulders], ['m-arms', data.arms], ['m-thighs', data.thighs],
        ['m-pullups', data.pullUps], ['m-dips', data.dips], ['m-pushups', data.pushUps],
        ['m-squats', data.squats], ['m-lsit', data.lSitSeconds], ['m-wallhs', data.wallHandstandSeconds],
      ]
      await Promise.all([
        ...base.filter(([, v]) => v != null && !Number.isNaN(v)).map(([id, v]) => api.addMetricEntry({ metricId: id, date: today, value: v as number })),
        // Log the baseline run so it appears in Cardio (flexible distance + time).
        ...(runKm != null && runMin != null ? [api.addRun({ date: today, distanceKm: runKm, durationMin: runMin })] : []),
        // Log baseline skipping (count + optional minutes) into the skips table.
        ...((skipCount != null && skipCount > 0) || (skipMinVal != null && skipMinVal > 0)
          ? [api.addSkip({ date: today, skips: skipCount ?? 0, durationMin: skipMinVal ?? 0, rounds: 1, restSeconds: 0 })]
          : []),
      ])
      cacheClear() // force the dashboard & other screens to fetch the fresh data
    } catch {
      /* non-fatal — provisioning also happens lazily on first screen load */
    }
    toast.success('Profile ready — welcome aboard!')
    router.replace('/')
  }

  const StepIcon = current.icon

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="pointer-events-none fixed -right-40 -top-40 h-96 w-96 rounded-full bg-lime/10 blur-3xl" />
      <div className="relative w-full max-w-lg animate-fade-in">
        {/* Progress */}
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-muted">
            <span>Step {step + 1} of {STEPS.length}</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-500">
            <div className="h-full rounded-full bg-lime transition-all duration-300" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="card p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-lime/12 text-lime">
              <StepIcon size={20} />
            </span>
            <div>
              <h1 className="text-lg font-bold text-white">{current.title}</h1>
              <p className="text-xs text-muted">{current.subtitle}</p>
            </div>
          </div>

          <div className="space-y-4">
            {current.key === 'basics' && (
              <>
                <Field label="Name"><Input value={form.name ?? ''} onChange={(e) => set('name', e.target.value)} placeholder="Your name" autoFocus /></Field>
                <Field label="Age (optional)"><Input type="number" value={form.age ?? ''} onChange={(e) => set('age', e.target.value)} placeholder="e.g. 24" /></Field>
                <p className="rounded-xl bg-ink-800/50 p-3 text-xs text-muted">We'll preload the 12-week programme and use your numbers to personalise your dashboard. You can change anything later in Settings.</p>
              </>
            )}

            {current.key === 'body' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Height (cm)"><Input type="number" value={form.heightCm ?? ''} onChange={(e) => set('heightCm', e.target.value)} placeholder="181" autoFocus /></Field>
                  <Field label="Weight (kg)"><Input type="number" step="0.1" value={form.weightKg ?? ''} onChange={(e) => set('weightKg', e.target.value)} placeholder="70" /></Field>
                </div>
                <div className="label pt-1">Measurements (cm · optional)</div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Field label="Waist"><Input type="number" value={form.waist ?? ''} onChange={(e) => set('waist', e.target.value)} /></Field>
                  <Field label="Chest"><Input type="number" value={form.chest ?? ''} onChange={(e) => set('chest', e.target.value)} /></Field>
                  <Field label="Shoulders"><Input type="number" value={form.shoulders ?? ''} onChange={(e) => set('shoulders', e.target.value)} /></Field>
                  <Field label="Arms"><Input type="number" value={form.arms ?? ''} onChange={(e) => set('arms', e.target.value)} /></Field>
                  <Field label="Thighs"><Input type="number" value={form.thighs ?? ''} onChange={(e) => set('thighs', e.target.value)} /></Field>
                </div>
              </>
            )}

            {current.key === 'strength' && (
              <>
                <p className="text-xs text-muted">Enter your current best — leave blank if unsure. These become your baseline on the dashboard and Progress tracker.</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Max pull-ups"><Input type="number" value={form.pullUps ?? ''} onChange={(e) => set('pullUps', e.target.value)} placeholder="reps" autoFocus /></Field>
                  <Field label="Max dips"><Input type="number" value={form.dips ?? ''} onChange={(e) => set('dips', e.target.value)} placeholder="reps" /></Field>
                  <Field label="Push-ups (continuous)"><Input type="number" value={form.pushUps ?? ''} onChange={(e) => set('pushUps', e.target.value)} placeholder="reps" /></Field>
                  <Field label="Max squats"><Input type="number" value={form.squats ?? ''} onChange={(e) => set('squats', e.target.value)} placeholder="reps" /></Field>
                </div>
              </>
            )}

            {current.key === 'skills' && (
              <>
                <p className="text-xs text-muted">How long can you hold these? (seconds · optional)</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="L-sit hold (s)"><Input type="number" value={form.lSitSeconds ?? ''} onChange={(e) => set('lSitSeconds', e.target.value)} placeholder="25" autoFocus /></Field>
                  <Field label="Wall handstand (s)"><Input type="number" value={form.wallHandstandSeconds ?? ''} onChange={(e) => set('wallHandstandSeconds', e.target.value)} placeholder="120" /></Field>
                </div>
              </>
            )}

            {current.key === 'endurance' && (
              <>
                <p className="text-xs text-muted">Your best recent run — any distance and the time it took (optional).</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Run distance (km)"><Input type="number" step="0.1" min={0} value={form.runKm ?? ''} onChange={(e) => set('runKm', e.target.value)} placeholder="e.g. 5" autoFocus /></Field>
                  <Field label="Run time (min)"><Input type="number" step="0.1" min={0} value={form.runMin ?? ''} onChange={(e) => set('runMin', e.target.value)} placeholder="e.g. 28" /></Field>
                  <Field label="Skipping (count)"><Input type="number" min={0} value={form.skipMax ?? ''} onChange={(e) => set('skipMax', e.target.value)} placeholder="e.g. 300" /></Field>
                  <Field label="Skipping time (min)"><Input type="number" step="0.1" min={0} value={form.skipMin ?? ''} onChange={(e) => set('skipMin', e.target.value)} placeholder="e.g. 10" /></Field>
                </div>
              </>
            )}

            {current.key === 'review' && (
              <div className="space-y-2">
                <ReviewRow label="Name" value={form.name} />
                <ReviewRow label="Age" value={form.age} />
                <ReviewRow label="Height / Weight" value={[form.heightCm && `${form.heightCm} cm`, form.weightKg && `${form.weightKg} kg`].filter(Boolean).join(' · ')} />
                <ReviewRow label="Pull-ups / Dips / Push-ups" value={[form.pullUps, form.dips, form.pushUps].filter((x) => x).join(' / ') || '—'} />
                <ReviewRow label="L-sit / Handstand" value={[form.lSitSeconds && `${form.lSitSeconds}s`, form.wallHandstandSeconds && `${form.wallHandstandSeconds}s`].filter(Boolean).join(' · ') || '—'} />
                <ReviewRow label="Running / Skipping" value={[form.runKm && form.runMin && `${form.runKm} km in ${form.runMin} min`, (form.skipMax || form.skipMin) && `${form.skipMax || 0} skips${form.skipMin ? ` / ${form.skipMin} min` : ''}`].filter(Boolean).join(' · ') || '—'} />
                <p className="rounded-xl bg-lime/5 p-3 text-xs text-lime">Looks good! We'll save these as your starting point so every chart begins with real data.</p>
              </div>
            )}
          </div>

          {/* Nav */}
          <div className="mt-6 flex items-center justify-between gap-2">
            <Button variant="ghost" icon="ChevronLeft" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button>
            {isLast ? (
              <Button variant="primary" icon="Check" onClick={() => void finish()} disabled={saving}>
                {saving ? 'Saving…' : 'Start training'}
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setStep((s) => s + 1)} disabled={!canNext()}>
                Continue <ChevronRight size={16} />
              </Button>
            )}
          </div>
        </div>

        {current.key !== 'basics' && current.key !== 'review' && (
          <div className="mt-3 text-center">
            <button onClick={() => setStep((s) => s + 1)} className="text-xs font-semibold text-muted hover:text-white">Skip this step</button>
          </div>
        )}
      </div>
    </div>
  )
}

function ReviewRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-line bg-ink-800/40 px-3.5 py-2.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className="font-medium text-white">{value || '—'}</span>
    </div>
  )
}