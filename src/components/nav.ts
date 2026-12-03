import type { IconName } from './icons'

export interface NavItem {
  to: string
  label: string
  icon: IconName
  group: 'main' | 'train' | 'track' | 'plan'
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: 'LayoutDashboard', group: 'main' },
  { to: '/today', label: "Today's Workout", icon: 'Flame', group: 'train' },
  { to: '/form-review', label: 'Form Coach', icon: 'Activity', group: 'train' },
  { to: '/plan', label: 'Training Plan', icon: 'ClipboardList', group: 'train' },
  { to: '/skills', label: 'Skills Lab', icon: 'Sparkles', group: 'train' },
  { to: '/exercises', label: 'Exercise Library', icon: 'Dumbbell', group: 'train' },
  { to: '/progress', label: 'Progress Tracker', icon: 'TrendingUp', group: 'track' },
  { to: '/history', label: 'History', icon: 'History', group: 'track' },
  { to: '/nutrition', label: 'Nutrition', icon: 'Apple', group: 'track' },
  { to: '/cardio', label: 'Cardio & Endurance', icon: 'Footprints', group: 'track' },
  { to: '/recovery', label: 'Recovery', icon: 'HeartPulse', group: 'track' },
  { to: '/programme', label: '12-Week Programme', icon: 'CalendarRange', group: 'plan' },
  { to: '/roadmap', label: 'Long-Term Roadmap', icon: 'Map', group: 'plan' },
  { to: '/academy', label: 'Academy Planner', icon: 'Building2', group: 'plan' },
  { to: '/usage', label: 'User Usage', icon: 'Users', group: 'plan' },
  { to: '/settings', label: 'Settings', icon: 'Settings', group: 'plan' },
]

export const GROUP_LABELS: Record<NavItem['group'], string> = {
  main: 'Overview',
  train: 'Train',
  track: 'Track',
  plan: 'Plan',
}
