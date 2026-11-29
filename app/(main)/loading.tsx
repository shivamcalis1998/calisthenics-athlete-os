// Instant navigation fallback — shown the moment you switch pages, while the
// target route's code + data load. Pure server markup (no client JS) so it
// paints immediately; each screen then shows its own cached data or skeleton.
export default function Loading() {
  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <div className="h-7 w-48 animate-pulse rounded-lg bg-ink-600/60" />
        <div className="mt-2.5 h-4 w-72 animate-pulse rounded-lg bg-ink-600/60" />
      </div>
      <div className="mb-5 flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-16 w-24 shrink-0 animate-pulse rounded-lg bg-ink-600/60" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-lg bg-ink-600/60" />
        ))}
      </div>
    </div>
  )
}
