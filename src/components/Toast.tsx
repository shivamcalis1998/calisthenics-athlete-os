'use client'

import { create } from 'zustand'
import { useEffect } from 'react'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

type ToastTone = 'success' | 'error' | 'info'
interface Toast {
  id: string
  message: string
  tone: ToastTone
}
interface ToastStore {
  toasts: Toast[]
  push: (message: string, tone?: ToastTone) => void
  dismiss: (id: string) => void
}

const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (message, tone = 'success') => {
    const id = Math.random().toString(36).slice(2)
    set((s) => ({ toasts: [...s.toasts, { id, message, tone }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3200)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const toast = {
  success: (m: string) => useToastStore.getState().push(m, 'success'),
  error: (m: string) => useToastStore.getState().push(m, 'error'),
  info: (m: string) => useToastStore.getState().push(m, 'info'),
}

export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 sm:left-auto sm:right-4 sm:translate-x-0">
      {toasts.map((t) => {
        const Icon = t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? AlertTriangle : Info
        const tone =
          t.tone === 'success'
            ? 'text-lime border-lime/30'
            : t.tone === 'error'
              ? 'text-red-300 border-red-500/30'
              : 'text-sky-300 border-sky-500/30'
        return (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto flex items-center gap-3 rounded-xl border bg-ink-600/95 px-4 py-3 shadow-card backdrop-blur animate-fade-in',
              tone,
            )}
          >
            <Icon size={18} />
            <span className="flex-1 text-sm text-white">{t.message}</span>
            <button onClick={() => dismiss(t.id)} className="text-muted hover:text-white">
              <X size={15} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

// convenience hook (no-op placeholder to satisfy fast-refresh boundaries if needed)
export function useToastInit() {
  useEffect(() => {}, [])
}