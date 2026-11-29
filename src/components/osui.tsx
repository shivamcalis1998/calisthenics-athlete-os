'use client'

// Chart + UI primitives matching the design reference (exact SVG look).
// The chart builders are ported verbatim from the reference engine and rendered
// as SVG markup, so the visuals are identical; data comes from our store.

import { cn } from '@/lib/utils'

const esc = (t: unknown) =>
  String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

// ---------------------------------------------------------------------------
// Ring (full circle progress)
// ---------------------------------------------------------------------------
export function Ring({ pct, size = 60, sw = 5, inner, className }: { pct: number; size?: number; sw?: number; inner?: React.ReactNode; className?: string }) {
  const r = (size - sw) / 2
  const c = 2 * Math.PI * r
  return (
    <span className={cn('rgx relative inline-grid place-items-center', className)} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} className="trk" style={{ strokeWidth: sw }} />
        <circle cx={size / 2} cy={size / 2} r={r} className="val" style={{ strokeWidth: sw, strokeDasharray: c.toFixed(1), strokeDashoffset: (c * (1 - pct / 100)).toFixed(1) }} />
      </svg>
      <b className="relative text-[12.5px] font-semibold">{inner}</b>
    </span>
  )
}

// ---------------------------------------------------------------------------
// Semicircle gauge
// ---------------------------------------------------------------------------
export function Gauge({ pct, label, big }: { pct: number; label: string; big: React.ReactNode }) {
  const r = 70, c = Math.PI * r, off = c * (1 - Math.min(Math.max(pct, 0), 100) / 100)
  return (
    <svg className="gauge" viewBox="0 0 180 104">
      <path d="M20 92A70 70 0 0 1 160 92" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth={13} strokeLinecap="round" />
      <path d="M20 92A70 70 0 0 1 160 92" fill="none" stroke="var(--lime)" strokeWidth={13} strokeLinecap="round" strokeDasharray={c.toFixed(1)} strokeDashoffset={off.toFixed(1)} />
      <text x="90" y="82" textAnchor="middle" className="g1">{big}</text>
      <text x="90" y="98" textAnchor="middle" className="g2">{label}</text>
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Line chart (smooth, dashed for demo) — ported SVG string
// ---------------------------------------------------------------------------
export interface LinePt { l: string; v: number }
function smooth(pts: number[][]) {
  if (!pts.length) return ''
  return pts
    .map((p, j) => {
      if (!j) return 'M' + p[0].toFixed(1) + ' ' + p[1].toFixed(1)
      const p0 = pts[j - 2] || pts[j - 1], p1 = pts[j - 1], p2 = p, p3 = pts[j + 1] || p
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
      return 'C' + c1[0].toFixed(1) + ' ' + c1[1].toFixed(1) + ' ' + c2[0].toFixed(1) + ' ' + c2[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1)
    })
    .join(' ')
}
let cid = 0
function lineChartSVG(o: { pts: LinePt[]; unit?: string; h?: number; w?: number; demo?: boolean; color?: string; label?: string; min?: number; max?: number }) {
  const W = o.w || 600, H = o.h || 220, L = 44, R = W - 14, T = 14, B = H - 30, id = 'lc' + ++cid
  const vs = o.pts.map((p) => p.v)
  if (!vs.length) return '<div class="empty">No data yet. Log a record to see the chart.</div>'
  let lo = o.min != null ? o.min : Math.min(...vs), hi = o.max != null ? o.max : Math.max(...vs)
  if (o.min == null) { const pad = (hi - lo) * 0.25 || Math.max(1, hi * 0.1); lo = Math.max(0, lo - pad); hi = hi + pad }
  const step = (hi - lo) / 4
  const X = (i: number) => (o.pts.length === 1 ? (L + R) / 2 : L + (R - L) * (i / (o.pts.length - 1)))
  const Y = (v: number) => B - (B - T) * ((v - lo) / (hi - lo || 1))
  const color = o.color || '#80F02A'
  let s = `<svg class="lc" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'chart')}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".32"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`
  for (let g = 0; g <= 4; g++) { const gv = lo + step * g, gy = Y(gv); s += `<line x1="${L}" x2="${R}" y1="${gy}" y2="${gy}" stroke="rgba(255,255,255,.07)"/><text x="${L - 8}" y="${gy + 3.5}" text-anchor="end">${Math.abs(gv) >= 100 ? Math.round(gv) : Math.round(gv * 10) / 10}</text>` }
  const pts = o.pts.map((p, i) => [X(i), Y(p.v)])
  if (pts.length > 1) {
    s += `<path d="${smooth(pts)} L${R} ${B} L${L} ${B}Z" fill="url(#${id})"/>`
    s += `<path d="${smooth(pts)}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"${o.demo ? ' stroke-dasharray="6 5"' : ''}/>`
  }
  o.pts.forEach((p, i) => {
    s += `<g class="pt"><circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="4" fill="#0e1011" stroke="${color}" stroke-width="2"/><title>${esc(p.l)}: ${p.v}${o.unit ? ' ' + o.unit : ''}</title></g>`
    if (o.pts.length <= 14 || i % Math.ceil(o.pts.length / 10) === 0) s += `<text x="${pts[i][0]}" y="${H - 8}" text-anchor="middle">${esc(p.l)}</text>`
  })
  return s + '</svg>'
}
export function LineChart(props: { pts: LinePt[]; unit?: string; h?: number; w?: number; demo?: boolean; color?: string; label?: string; min?: number; max?: number; className?: string }) {
  return <div className={cn('chart-host', props.className)} dangerouslySetInnerHTML={{ __html: lineChartSVG(props) }} />
}

// ---------------------------------------------------------------------------
// Bar chart — ported SVG string
// ---------------------------------------------------------------------------
function barChartSVG(o: { vals: number[]; labels: string[]; unit?: string; color?: string; max?: number; hi?: number; h?: number; w?: number; label?: string }) {
  const W = o.w || 600, H = o.h || 200, L = 8, B = H - 26, T = 16, n = o.vals.length, mx = o.max || Math.max(...o.vals.concat([1])) * 1.15
  const bw = (W - L * 2) / n
  let s = `<svg class="lc" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'bar chart')}">`
  o.vals.forEach((v, i) => {
    const h = (B - T) * (v / mx), x = L + i * bw + bw * 0.2, w = bw * 0.6
    s += `<rect x="${x}" y="${T}" width="${w}" height="${B - T}" rx="4" fill="rgba(255,255,255,.04)"/><rect class="bar-r" x="${x}" y="${B - h}" width="${w}" height="${h}" rx="4" fill="${o.hi === i ? '#A1FF42' : o.color || '#80F02A'}" opacity="${o.hi == null || o.hi === i ? 1 : 0.75}"><title>${esc(o.labels[i])}: ${v}${o.unit ? ' ' + o.unit : ''}</title></rect>`
    s += `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${esc(o.labels[i])}</text>`
    if (o.vals.length <= 12) s += `<text class="bv" x="${x + w / 2}" y="${B - h - 6}" text-anchor="middle">${v}</text>`
  })
  return s + '</svg>'
}
export function BarChart(props: { vals: number[]; labels: string[]; unit?: string; color?: string; max?: number; hi?: number; h?: number; w?: number; label?: string; className?: string }) {
  return <div className={cn('chart-host', props.className)} dangerouslySetInnerHTML={{ __html: barChartSVG(props) }} />
}

// ---------------------------------------------------------------------------
// Chip + PageHead (reference styling)
// ---------------------------------------------------------------------------
export function Chip({ children, tone, className }: { children: React.ReactNode; tone?: 'lime' | 'ok' | 'warn'; className?: string }) {
  return <span className={cn('chip', tone, className)}>{children}</span>
}

export function PageHead({ title, sub, right }: { title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <header className="ph-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {right && <div className="ph-r">{right}</div>}
    </header>
  )
}
