const joints = {
  elbow: [11, 13, 15], knee: [23, 25, 27], hip: [11, 23, 25],
  shoulder: [13, 11, 23], ankle: [25, 27, 31], wrist: [13, 15, 19],
} as const

type Joint = keyof typeof joints
type Point = { x: number; y: number; visibility: number }
export type Alignment = { joint: Joint; side: 'left' | 'right'; min: number; max: number }

export function parseAlignment(value: unknown): Alignment | null {
  if (!value || typeof value !== 'object') return null
  const { joint, side, min, max } = value as Partial<Alignment>
  if (!joint || !Object.hasOwn(joints, joint) || (side !== 'left' && side !== 'right')) return null
  if (typeof min !== 'number' || typeof max !== 'number' || !Number.isFinite(min) || !Number.isFinite(max)
    || min < 0 || max > 180 || max - min < 10) return null
  return { joint, side, min, max }
}

export function observeAlignment(rule: Alignment, points: Point[], aspect: number) {
  const [a, b, c] = joints[rule.joint].map(id => points[id + Number(rule.side === 'right')])
  if (![a, b, c].every(p => p && p.visibility >= 0.6 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) return null
  const ax = (a.x - b.x) * aspect, ay = a.y - b.y
  const cx = (c.x - b.x) * aspect, cy = c.y - b.y
  const scale = Math.hypot(ax, ay) * Math.hypot(cx, cy)
  if (scale < 0.001) return null
  const angle = Math.acos(Math.max(-1, Math.min(1, (ax * cx + ay * cy) / scale))) * 180 / Math.PI
  return { angle, deviation: Math.max(rule.min - angle, 0, angle - rule.max) }
}
