import type { MetricDef } from '@/store/types'

export const DEFAULT_METRICS: MetricDef[] = [
  // Strength
  { id: 'm-pullups', label: 'Pull-ups (max)', unit: 'reps', category: 'strength', higherIsBetter: true },
  { id: 'm-dips', label: 'Dips (max)', unit: 'reps', category: 'strength', higherIsBetter: true },
  { id: 'm-pushups', label: 'Push-ups (continuous)', unit: 'reps', category: 'strength', higherIsBetter: true },
  { id: 'm-wpullups', label: 'Weighted pull-up', unit: 'kg added', category: 'strength', higherIsBetter: true },
  { id: 'm-wdips', label: 'Weighted dip', unit: 'kg added', category: 'strength', higherIsBetter: true },
  { id: 'm-squats', label: 'Squats (max)', unit: 'reps', category: 'strength', higherIsBetter: true },
  { id: 'm-bss', label: 'Bulgarian split squat', unit: 'reps/leg', category: 'strength', higherIsBetter: true },

  // Static skills
  { id: 'm-planche', label: 'Planche hold', unit: 'sec', category: 'static', higherIsBetter: true },
  { id: 'm-frontlever', label: 'Front lever hold', unit: 'sec', category: 'static', higherIsBetter: true },
  { id: 'm-backlever', label: 'Back lever hold', unit: 'sec', category: 'static', higherIsBetter: true },
  { id: 'm-lsit', label: 'L-sit', unit: 'sec', category: 'static', higherIsBetter: true },
  { id: 'm-vsit', label: 'V-sit', unit: 'sec', category: 'static', higherIsBetter: true },
  { id: 'm-flag', label: 'Human flag hold', unit: 'sec', category: 'static', higherIsBetter: true },

  // Balance
  { id: 'm-wallhs', label: 'Wall handstand', unit: 'sec', category: 'balance', higherIsBetter: true },
  { id: 'm-freehs', label: 'Freestanding handstand', unit: 'sec', category: 'balance', higherIsBetter: true },
  { id: 'm-hswalk', label: 'Handstand walk', unit: 'steps', category: 'balance', higherIsBetter: true },

  // Endurance
  { id: 'm-run1k', label: '1 km run', unit: 'min', category: 'endurance', higherIsBetter: false },
  { id: 'm-run5k', label: '5 km run', unit: 'min', category: 'endurance', higherIsBetter: false },
  { id: 'm-run10k', label: '10 km run', unit: 'min', category: 'endurance', higherIsBetter: false },
  { id: 'm-skip', label: 'Skipping (unbroken)', unit: 'skips', category: 'endurance', higherIsBetter: true },

  // Body
  { id: 'm-weight', label: 'Bodyweight', unit: 'kg', category: 'body', higherIsBetter: true },
  { id: 'm-waist', label: 'Waist', unit: 'cm', category: 'body', higherIsBetter: false },
  { id: 'm-chest', label: 'Chest', unit: 'cm', category: 'body', higherIsBetter: true },
  { id: 'm-shoulders', label: 'Shoulders', unit: 'cm', category: 'body', higherIsBetter: true },
  { id: 'm-arms', label: 'Arms', unit: 'cm', category: 'body', higherIsBetter: true },
  { id: 'm-thighs', label: 'Thighs', unit: 'cm', category: 'body', higherIsBetter: true },
  { id: 'm-bodyfat', label: 'Body fat (est.)', unit: '%', category: 'body', higherIsBetter: false },
]

export const METRIC_CATEGORY_LABELS: Record<string, string> = {
  strength: 'Strength',
  static: 'Static Skills',
  balance: 'Balance',
  endurance: 'Endurance',
  body: 'Body Measurements',
}
