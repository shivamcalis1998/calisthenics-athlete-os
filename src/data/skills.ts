import type { Skill } from '@/store/types'
import { SKILL_LIBRARY } from '@/data/skillLibrary'

// Default skills a new account is seeded with — derived from the shared skill
// library (data/skillLibrary.ts). New users start at 0% on every ladder;
// progress is earned, not seeded. Skills are fully editable and more can be
// added from the library (or custom) in the Skills Lab.
export const DEFAULT_SKILLS: Skill[] = SKILL_LIBRARY.map((s) => ({
  id: s.id,
  name: s.name,
  pct: 0,
  vis: s.vis,
  cur: 0,
  steps: [...s.steps],
  pr: '',
  note: s.note,
  hist: [],
}))
