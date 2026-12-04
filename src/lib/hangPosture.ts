type Point = { x: number; y: number; visibility: number }

// Measures the visible arm alignment in the image plane, not suspension or grip.
export function hangPosture(name: string, points: Point[], aspect: number) {
  if (!/dead[ -]?hang|scapular hang|scap(?:ular)? pulls?\b/i.test(name) || /flexed|bent.arm|one.arm/i.test(name)) return null
  const seen = (p?: Point) => p && p.visibility >= 0.6 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
  const scores: number[] = []
  let lowestReach = 1
  let lowestExtension = 1
  for (const side of [0, 1]) {
    const shoulder = points[11 + side], elbow = points[13 + side], wrist = points[15 + side]
    if (!seen(shoulder) || !seen(elbow)) continue
    const dx = (elbow.x - shoulder.x) * aspect, dy = elbow.y - shoulder.y
    const length = Math.hypot(dx, dy)
    if (length < 0.035) continue
    const reach = Math.max(0, Math.min(1, -dy / length))
    lowestReach = Math.min(lowestReach, reach)
    let alignment = reach
    if (seen(wrist)) {
      const fx = (wrist.x - elbow.x) * aspect, fy = wrist.y - elbow.y
      const forearm = Math.hypot(fx, fy)
      if (forearm >= 0.035) {
        const extension = Math.max(0, Math.min(1, (dx * fx + dy * fy) / (length * forearm)))
        lowestExtension = Math.min(lowestExtension, extension)
        alignment *= extension
      }
    }
    scores.push(alignment)
  }
  if (!scores.length) return null
  const score = Math.round(100 * scores.reduce((sum, value) => sum + value, 0) / scores.length)
  const cue = lowestReach < 0.75 ? 'Reach overhead for the hang.'
    : lowestExtension < 0.85 ? 'Keep your elbows long as you hang.' : 'Your visible upper-arm position is overhead.'
  return { score, cue }
}
