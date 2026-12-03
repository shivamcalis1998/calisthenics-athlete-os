export interface FormTotals { ms: number; weighted: number; observed: number; good: number }

export function combineForm(rows: (FormTotals | undefined | null)[]) {
  const sum = { ms: 0, weighted: 0, observed: 0, good: 0 }
  for (const r of rows) {
    if (!r || ![r.ms,r.weighted,r.observed,r.good].every(v => Number.isFinite(v) && v >= 0)) continue
    if (!r.ms || r.weighted > r.ms * 100 + 0.001 || r.good > r.observed) continue
    sum.ms += r.ms
    sum.weighted += r.weighted
    sum.observed += r.observed
    sum.good += r.good
  }
  return sum.ms ? sum : undefined
}
export function formLabel(f?: FormTotals | null) {
  if (!f?.ms) return 'No scored practice yet'
  return Math.round(f.weighted/f.ms) + '% average form · ' + Math.round(f.ms/1000) + 's scored' + (f.observed ? ' · ' + f.good + '/' + f.observed + ' tracked reps met 80% form' : '')
}
