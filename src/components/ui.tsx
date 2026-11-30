'use client'

import React from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { Icons } from '@/components/icons'

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------
export function Card({
  className,
  children,
  hover,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div className={cn('card', hover && 'card-hover', className)} {...props}>
      {children}
    </div>
  )
}

export function CardHeader({
  title,
  subtitle,
  icon,
  action,
  className,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  icon?: keyof typeof Icons
  action?: React.ReactNode
  className?: string
}) {
  const Icon = icon ? (Icons[icon] as React.ElementType) : null
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime/10 text-lime">
            <Icon size={16} />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-sm font-semibold leading-tight text-white">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs leading-tight text-muted">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Button
// ---------------------------------------------------------------------------
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  icon,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: keyof typeof Icons
}) {
  const Icon = icon ? (Icons[icon] as React.ElementType) : null
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-gradient-to-b from-lime-300 to-lime-500 text-lime-on font-bold hover:brightness-105 hover:-translate-y-px active:translate-y-0 shadow-go',
    secondary: 'bg-ink-600 text-white hover:brightness-125 border border-line-strong',
    outline: 'bg-transparent text-white border border-line-strong hover:bg-ink-600',
    ghost: 'bg-transparent text-muted hover:text-white hover:bg-ink-600',
    danger: 'bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25',
  }
  const sizes: Record<ButtonSize, string> = {
    sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
    md: 'h-10 px-4 text-sm rounded-xl gap-2',
    lg: 'h-12 px-6 text-base rounded-xl gap-2',
    icon: 'h-9 w-9 rounded-lg justify-center',
  }
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium transition-all focus-ring disabled:opacity-40 disabled:pointer-events-none',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {Icon && <Icon size={size === 'sm' ? 14 : 16} />}
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------
export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('input-base', className)} {...props} />
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('input-base min-h-[80px] resize-y leading-relaxed', className)} {...props} />
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('input-base appearance-none pr-9 cursor-pointer', className)} {...props}>
      {children}
    </select>
  )
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label?: string
  hint?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="label mb-1.5 block">{label}</span>}
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted-soft">{hint}</span>}
    </label>
  )
}

// ---------------------------------------------------------------------------
// Badge / Chip
// ---------------------------------------------------------------------------
export function Badge({
  children,
  tone = 'default',
  className,
}: {
  children: React.ReactNode
  tone?: 'default' | 'lime' | 'blue' | 'amber' | 'red' | 'muted'
  className?: string
}) {
  const tones = {
    default: 'bg-ink-500 text-muted border-line',
    lime: 'bg-lime/12 text-lime border-lime/25',
    blue: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
    amber: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
    red: 'bg-red-500/12 text-red-300 border-red-500/25',
    muted: 'bg-ink-600 text-muted-soft border-line',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Progress bar
// ---------------------------------------------------------------------------
export function ProgressBar({
  value,
  max = 100,
  className,
  tone = 'lime',
}: {
  value: number
  max?: number
  className?: string
  tone?: 'lime' | 'blue' | 'amber' | 'red'
}) {
  const pct = Math.min(100, Math.max(0, (value / (max || 1)) * 100))
  const tones = {
    lime: 'bg-lime',
    blue: 'bg-sky-400',
    amber: 'bg-amber-400',
    red: 'bg-red-400',
  }
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-ink-500', className)}>
      <div
        className={cn('h-full rounded-full transition-all duration-500', tones[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Ring progress (SVG)
// ---------------------------------------------------------------------------
export function RingProgress({
  value,
  max = 100,
  size = 120,
  stroke = 10,
  label,
  sublabel,
  color = '#80F02A',
}: {
  value: number
  max?: number
  size?: number
  stroke?: number
  label?: React.ReactNode
  sublabel?: React.ReactNode
  color?: string
}) {
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const pct = Math.min(1, Math.max(0, value / (max || 1)))
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {label && <span className="stat-value text-xl text-white">{label}</span>}
        {sublabel && <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{sublabel}</span>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stat card
// ---------------------------------------------------------------------------
export function StatCard({
  label,
  value,
  unit,
  icon,
  delta,
  hint,
}: {
  label: string
  value: React.ReactNode
  unit?: string
  icon?: keyof typeof Icons
  delta?: { value: string; positive?: boolean }
  hint?: string
}) {
  const Icon = icon ? (Icons[icon] as React.ElementType) : null
  return (
    <Card hover className="p-4">
      <div className="flex items-center justify-between">
        <span className="label">{label}</span>
        {Icon && <Icon size={16} className="text-muted-soft" />}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="stat-value text-2xl text-white">{value}</span>
        {unit && <span className="text-xs font-medium text-muted">{unit}</span>}
      </div>
      {delta && (
        <div
          className={cn(
            'mt-1 inline-flex items-center gap-1 text-[11px] font-semibold',
            delta.positive ? 'text-lime' : 'text-muted',
          )}
        >
          {delta.value}
        </div>
      )}
      {hint && <div className="mt-1 text-[11px] text-muted-soft">{hint}</div>}
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------
export function EmptyState({
  icon = 'Inbox',
  title,
  description,
  action,
  className,
}: {
  icon?: keyof typeof Icons
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  const Icon = Icons[icon] as React.ElementType
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-500 text-muted">
        <Icon size={22} />
      </span>
      <h4 className="text-sm font-semibold text-white">{title}</h4>
      {description && <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Skeleton loaders
// ---------------------------------------------------------------------------
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-ink-600/60', className)} />
}

/** A generic screen skeleton: title + optional chip row + a grid of cards. */
export function PageSkeleton({
  chips = 0,
  cards = 4,
  columns = 2,
}: {
  chips?: number
  cards?: number
  columns?: 1 | 2 | 3
}) {
  const colCls = columns === 3 ? 'lg:grid-cols-3' : columns === 1 ? '' : 'lg:grid-cols-2'
  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="mt-2.5 h-4 w-72" />
      </div>
      {chips > 0 && (
        <div className="mb-5 flex gap-2 overflow-hidden">
          {Array.from({ length: chips }).map((_, i) => <Skeleton key={i} className="h-16 w-24 shrink-0" />)}
        </div>
      )}
      <div className={cn('grid gap-4', colCls)}>
        {Array.from({ length: cards }).map((_, i) => <Skeleton key={i} className="h-40" />)}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
  size?: 'sm' | 'md' | 'lg'
}) {
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])

  React.useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open || !mounted) return null
  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto overscroll-contain p-4 sm:p-6">
      <motion.div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        style={{ maxHeight: '90dvh' }}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className={cn(
          'relative z-10 my-auto flex w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-700/85 shadow-card backdrop-blur-2xl',
          widths[size],
        )}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4">
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-ink-500 hover:text-white focus-ring">
            <Icons.X size={18} />
          </button>
        </div>
        <div className="scroll-area min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </motion.div>
    </div>,
    document.body,
  )
}

// ---------------------------------------------------------------------------
// Page header
// ---------------------------------------------------------------------------
export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 gap-2">{action}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Segmented control
// ---------------------------------------------------------------------------
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div className={cn('inline-flex rounded-xl border border-line bg-ink-800 p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all focus-ring',
            value === o.value ? 'bg-lime text-ink-900' : 'text-muted hover:text-white',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Skill level pill
// ---------------------------------------------------------------------------
export function LevelPill({ level }: { level: string }) {
  const map: Record<string, string> = {
    Foundation: 'bg-ink-500 text-muted border-line',
    Beginner: 'bg-sky-500/12 text-sky-300 border-sky-500/25',
    Intermediate: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
    Advanced: 'bg-violet-500/14 text-violet-300 border-violet-500/25',
    Mastered: 'bg-lime/14 text-lime border-lime/30',
  }
  return (
    <span className={cn('inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', map[level] ?? map.Foundation)}>
      {level}
    </span>
  )
}