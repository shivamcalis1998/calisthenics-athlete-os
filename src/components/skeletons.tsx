// ============================================================================
// Per-page loading skeletons — each mirrors its screen's real layout so the
// loading state feels like that page, not a generic placeholder. Every block
// is a frosted-glass panel with a shimmer sweep.
// ============================================================================
import { cn } from '@/lib/utils'

/** A single frosted-glass shimmer block. */
function Sk({ className }: { className?: string }) {
  return (
    <div className={cn('relative overflow-hidden rounded-lg border border-white/10 bg-white/[0.04]', className)}>
      <span className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/[0.09] to-transparent" />
    </div>
  )
}

function Head({ action }: { action?: boolean }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <Sk className="h-7 w-44 sm:w-56" />
        <Sk className="mt-2.5 h-4 w-52 sm:w-72" />
      </div>
      {action && <Sk className="h-10 w-28 shrink-0 rounded-xl sm:w-36" />}
    </div>
  )
}

function Chips({ n, w = 'w-24', h = 'h-16' }: { n: number; w?: string; h?: string }) {
  return (
    <div className="mb-5 flex gap-2 overflow-hidden">
      {Array.from({ length: n }).map((_, i) => <Sk key={i} className={cn('shrink-0 rounded-xl', w, h)} />)}
    </div>
  )
}

function SectionCard() {
  return (
    <div className="card overflow-hidden p-0">
      <div className="border-b border-white/10 p-4"><Sk className="h-5 w-40" /></div>
      <div className="space-y-3 p-4">
        {Array.from({ length: 3 }).map((_, j) => (
          <div key={j} className="flex items-center gap-3">
            <Sk className="h-11 w-11 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1"><Sk className="h-4 w-1/2" /><Sk className="mt-2 h-3 w-1/3" /></div>
            <Sk className="h-7 w-7 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

const grid = (n: number, cls: string, h = 'h-48') => (
  <div className={cls}>{Array.from({ length: n }).map((_, i) => <Sk key={i} className={cn('rounded-2xl', h)} />)}</div>
)

export function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <Sk className="h-40 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
        {Array.from({ length: 8 }).map((_, i) => <Sk key={i} className="h-28 rounded-xl" />)}
      </div>
      {grid(3, 'grid gap-3.5 lg:grid-cols-[1.4fr_1fr_1.4fr]', 'h-64')}
      {grid(3, 'grid gap-3.5 lg:grid-cols-[1.3fr_1fr_1fr]', 'h-56')}
    </div>
  )
}

export function ProgressSkeleton() {
  return (
    <div>
      <Head />
      <Chips n={7} />
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]"><Sk className="h-72 rounded-2xl" /><Sk className="h-72 rounded-2xl" /></div>
      <Sk className="mt-6 h-6 w-32" />
      {grid(4, 'mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4', 'h-40')}
      {grid(3, 'mt-4 grid gap-4 lg:grid-cols-3', 'h-44')}
    </div>
  )
}

export function PlanSkeleton() {
  return (
    <div>
      <Head action />
      <Chips n={7} w="w-14" h="h-10" />
      <Sk className="h-24 w-full rounded-2xl" />
      <div className="mt-4 space-y-4">{Array.from({ length: 3 }).map((_, i) => <SectionCard key={i} />)}</div>
    </div>
  )
}

export function TodaySkeleton() {
  return (
    <div>
      <Head action />
      <Chips n={7} w="w-14" h="h-14" />
      <Sk className="h-36 w-full rounded-2xl" />
      <div className="mt-4 space-y-4">{Array.from({ length: 2 }).map((_, i) => <SectionCard key={i} />)}</div>
    </div>
  )
}

export function NutritionSkeleton() {
  return (
    <div>
      <Head action />
      {grid(3, 'grid gap-4 lg:grid-cols-3', 'h-52')}
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.15fr_1fr]"><Sk className="h-72 rounded-2xl" /><Sk className="h-72 rounded-2xl" /></div>
    </div>
  )
}

export function ProgrammeSkeleton() {
  return (
    <div>
      <Head />
      <Sk className="h-36 w-full rounded-2xl" />
      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
        {Array.from({ length: 12 }).map((_, i) => <Sk key={i} className="h-20 rounded-xl" />)}
      </div>
      {grid(4, 'mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-4', 'h-48')}
    </div>
  )
}

export function RecoverySkeleton() {
  return (
    <div>
      <Head action />
      {grid(3, 'grid gap-4 lg:grid-cols-3', 'h-60')}
      <Sk className="mt-4 h-52 w-full rounded-2xl" />
    </div>
  )
}

export function CardioSkeleton() {
  return (
    <div>
      <Head action />
      <Chips n={4} w="w-32" h="h-20" />
      {grid(2, 'grid gap-4 lg:grid-cols-2', 'h-56')}
      <Sk className="mt-4 h-48 w-full rounded-2xl" />
    </div>
  )
}

export function RoadmapSkeleton() {
  return (
    <div>
      <Head />
      <Chips n={5} w="w-28" h="h-12" />
      {grid(4, 'grid gap-4 lg:grid-cols-2', 'h-44')}
    </div>
  )
}

export function AcademySkeleton() {
  return (
    <div>
      <Head action />
      {grid(4, 'grid grid-cols-2 gap-3 lg:grid-cols-4', 'h-24')}
      {grid(4, 'mt-4 grid gap-4 lg:grid-cols-2', 'h-52')}
    </div>
  )
}

export function SkillsSkeleton() {
  return (
    <div>
      <Head />
      {grid(6, 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3', 'h-44')}
    </div>
  )
}

export function SkillDetailSkeleton() {
  return (
    <div>
      <Head action />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]"><Sk className="h-64 rounded-2xl" /><Sk className="h-64 rounded-2xl" /></div>
      <Sk className="mt-4 h-48 w-full rounded-2xl" />
    </div>
  )
}

export function HistorySkeleton() {
  return (
    <div>
      <Head />
      {grid(4, 'grid grid-cols-2 gap-3 sm:grid-cols-4', 'h-16')}
      <div className="mt-4 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Sk key={i} className="h-24 w-full rounded-2xl" />)}</div>
    </div>
  )
}
