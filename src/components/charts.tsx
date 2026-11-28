'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { EmptyState } from './ui'

const AXIS = { stroke: 'rgba(255,255,255,0.25)', fontSize: 11 }
const GRID = 'rgba(255,255,255,0.06)'
const LIME = '#80F02A'
const SKY = '#3B8CF5'

function ChartTooltip({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line-strong bg-ink-800/95 px-3 py-2 shadow-card backdrop-blur">
      <div className="mb-1 text-[11px] font-semibold text-muted">{label}</div>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-white">
            {p.name}: <span className="font-mono font-semibold">{p.value}</span>
            {unit ? ` ${unit}` : ''}
          </span>
        </div>
      ))}
    </div>
  )
}

export function AreaTrend({
  data,
  dataKey = 'value',
  xKey = 'label',
  unit,
  color = LIME,
  height = 220,
}: {
  data: any[]
  dataKey?: string
  xKey?: string
  unit?: string
  color?: string
  height?: number
}) {
  if (!data.length)
    return <EmptyState icon="LineChart" title="No data yet" description="Log entries to see this chart populate." />
  const gid = `grad-${color.replace(/[^a-z0-9]/gi, '')}`
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={40} />
        <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ stroke: 'rgba(255,255,255,0.15)' }} />
        <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2.4} fill={`url(#${gid})`} dot={false} activeDot={{ r: 4, fill: color }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function MultiLine({
  data,
  series,
  xKey = 'label',
  height = 240,
}: {
  data: any[]
  series: { key: string; name: string; color?: string }[]
  xKey?: string
  height?: number
}) {
  if (!data.length)
    return <EmptyState icon="Activity" title="No data yet" description="Add entries to populate this chart." />
  const palette = [LIME, SKY, '#A35CF2', '#FF8A1D']
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={40} />
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.15)' }} />
        {series.map((s, i) => (
          <Line
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={s.color ?? palette[i % palette.length]}
            strokeWidth={2.2}
            dot={false}
            activeDot={{ r: 4 }}
            connectNulls
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

export function BarSeries({
  data,
  dataKey = 'value',
  xKey = 'label',
  unit,
  color = LIME,
  height = 220,
}: {
  data: any[]
  dataKey?: string
  xKey?: string
  unit?: string
  color?: string
  height?: number
}) {
  if (!data.length)
    return <EmptyState icon="BarChart3" title="No data yet" description="Entries will appear here as bars." />
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={false} minTickGap={8} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={40} />
        <Tooltip content={<ChartTooltip unit={unit} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Bar dataKey={dataKey} fill={color} radius={[5, 5, 0, 0]} maxBarSize={40} />
      </BarChart>
    </ResponsiveContainer>
  )
}