'use client'

import { useState } from 'react'
import { Activity, ArrowRight, ShieldCheck, Info } from 'lucide-react'
import { signInWithGoogle, signInLocal } from '@/store/useAuth'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { Button, Input, Field } from '@/components/ui'
import { toast } from '@/components/Toast'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.4 29.3 35 24 35c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 2.5 29.3.5 24 .5 11.8.5 2 10.3 2 22.5S11.8 44.5 24 44.5c11 0 21-8 21-22 0-1.3-.1-2.7-.4-4z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 5.5 29.3 3.5 24 3.5 16.3 3.5 9.6 8 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44.5c5.2 0 9.8-2 13.3-5.2l-6.1-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.3 0-9.7-3.5-11.3-8.4l-6.5 5C9.5 39.8 16.2 44.5 24 44.5z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.2-4.2 5.6l6.1 5.2c-.4.4 6.8-5 6.8-14.3 0-1.3-.1-2.7-.4-4z" />
    </svg>
  )
}

export default function Login() {
  const [name, setName] = useState('')
  const [showLocal, setShowLocal] = useState(!isSupabaseConfigured)
  const [loading, setLoading] = useState(false)

  const google = async () => {
    try {
      setLoading(true)
      await signInWithGoogle()
      // browser redirects to Google; nothing else to do here
    } catch {
      setLoading(false)
      toast.error('Could not start Google sign-in')
    }
  }

  const continueLocal = () => {
    if (!name.trim()) return
    signInLocal(name)
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="pointer-events-none fixed -right-40 -top-40 h-96 w-96 rounded-full bg-lime/10 blur-3xl" />
      <div className="pointer-events-none fixed -bottom-40 -left-40 h-96 w-96 rounded-full bg-grn/5 blur-3xl" />

      <div className="relative w-full max-w-md animate-fade-in">
        <div className="mb-8 text-center">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-lime text-ink-900">
            <Activity size={26} strokeWidth={2.6} />
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">CALISTHENICS ATHLETE OS</h1>
          <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-lime">
            Build strength · Master control · Become an athlete
          </p>
        </div>

        <div className="card p-6">
          <h2 className="text-center text-sm font-semibold text-white">Sign in to your training OS</h2>
          <p className="mt-1 text-center text-xs text-muted">Your workouts and progression sync to your account.</p>

          <div className="mt-5 flex flex-col items-center gap-3">
            {isSupabaseConfigured ? (
              <button
                onClick={google}
                disabled={loading}
                className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-line-strong bg-white text-sm font-semibold text-ink-900 transition hover:brightness-95 focus-ring disabled:opacity-60"
              >
                <GoogleIcon /> {loading ? 'Redirecting…' : 'Continue with Google'}
              </button>
            ) : (
              <div className="w-full rounded-xl border border-dashed border-line bg-ink-800/50 p-3 text-center text-[11px] text-muted">
                <Info size={14} className="mx-auto mb-1" />
                Google sign-in needs Supabase env vars (<span className="font-mono text-lime">NEXT_PUBLIC_SUPABASE_URL</span> + anon key). See the README. You can use a local profile below meanwhile.
              </div>
            )}
          </div>

          <div className="my-5 flex items-center gap-3 text-[11px] text-muted-soft">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>

          {!showLocal ? (
            <Button variant="outline" className="w-full" icon="User" onClick={() => setShowLocal(true)}>
              Continue with a local profile
            </Button>
          ) : (
            <div className="space-y-3 animate-fade-in">
              <Field label="Your name">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Shivam"
                  autoFocus
                  onKeyDown={(e) => e.key === 'Enter' && continueLocal()}
                />
              </Field>
              <Button variant="primary" className="w-full" onClick={continueLocal} disabled={!name.trim()}>
                Continue <ArrowRight size={16} />
              </Button>
              {isSupabaseConfigured && (
                <p className="text-center text-[11px] text-muted-soft">A local profile stays on this device only.</p>
              )}
            </div>
          )}

          <div className="mt-5 flex items-start gap-2 text-[11px] text-muted-soft">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-lime" />
            {isSupabaseConfigured
              ? 'Signed-in data syncs securely to your private Supabase row (row-level security).'
              : 'Local data is stored in this browser, separated per profile.'}
          </div>
        </div>
      </div>
    </div>
  )
}
