import type { Skill } from '@/store/types'

// Skills Lab content ported from the design reference (js/data.js).
// New users start at 0% on every ladder — progress is earned, not seeded.
export const DEFAULT_SKILLS: Skill[] = [
  { id: 'planche', name: 'Planche', pct: 0, vis: 'img:planche', cur: 0, steps: ['Planche lean', 'Frog stand', 'Tuck planche', 'Advanced tuck', 'Straddle planche', 'Full planche'], pr: '', note: 'Static strength skill. Lean until the wrists load, protract and keep the hips level.', hist: [] },
  { id: 'frontlever', name: 'Front Lever', pct: 0, vis: 'frontLever', cur: 0, steps: ['Dead hang', 'Tuck front lever', 'Advanced tuck', 'One-leg', 'Straddle', 'Full front lever'], pr: '', note: 'Depress the scapula, hollow the body, pull the bar toward the hips.', hist: [] },
  { id: 'backlever', name: 'Back Lever', pct: 0, vis: 'backLever', cur: 0, steps: ['Skin the cat', 'Tuck back lever', 'Advanced tuck', 'Straddle', 'Full back lever'], pr: '', note: 'Shoulder extension skill. Go slowly through skin-the-cat before holding.', hist: [] },
  { id: 'handstand', name: 'Handstand', pct: 0, vis: 'handstand', cur: 0, steps: ['Wall plank', 'Chest-to-wall', 'Kick-up to wall', 'Freestanding', 'Handstand walk'], pr: '', note: 'Stack wrists, shoulders, hips. Spread fingers, push the floor away.', hist: [] },
  { id: 'muscleup', name: 'Muscle-up', pct: 0, vis: 'img:muscleUp', cur: 0, steps: ['Explosive pull-up', 'Chest-to-bar', 'Low-bar transition', 'Bar muscle-up', 'Strict muscle-up'], pr: '', note: 'Next milestone: first muscle-up.', hist: [] },
  { id: 'humanflag', name: 'Human Flag', pct: 0, vis: 'humanFlag', cur: 0, steps: ['Vertical flag', 'Tuck flag', 'Straddle flag', 'Full flag'], pr: '', note: 'Push with the bottom arm, pull with the top; lateral core is the limiter.', hist: [] },
  { id: 'lsit', name: 'L-Sit', pct: 0, vis: 'lsit', cur: 0, steps: ['Tuck L-sit', 'One-leg L-sit', 'Full L-sit', 'V-sit'], pr: '', note: 'Depress shoulders, lock knees, point toes.', hist: [] },
  { id: 'onearm', name: 'One-Arm Pull-up', pct: 0, vis: 'oneArm', cur: 0, steps: ['Weighted pull-up', 'Archer pull-up', 'Assisted one-arm', 'Eccentric one-arm', 'One-arm pull-up'], pr: '', note: 'Long-term goal. Build weighted pulling and archer volume first.', hist: [] },
]
