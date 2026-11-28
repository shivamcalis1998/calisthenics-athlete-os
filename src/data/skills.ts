import type { Skill } from '@/store/types'

let c = 0
const pid = () => `p-${++c}`

function skill(
  id: string,
  name: string,
  category: string,
  icon: string,
  description: string,
  progressionNames: string[],
  cautions?: string,
): Skill {
  const progressions = progressionNames.map((n) => ({ id: pid(), name: n }))
  return {
    id,
    name,
    category,
    icon,
    description,
    progressions,
    currentProgressionId: progressions[0].id,
    level: 'Foundation',
    notes: '',
    history: [],
    cautions,
  }
}

export const DEFAULT_SKILLS: Skill[] = [
  skill(
    'planche',
    'Planche',
    'Push',
    'Anchor',
    'Straight-arm horizontal pushing hold. Build connective-tissue strength slowly.',
    [
      'Planche lean',
      'Frog stand',
      'Tuck planche',
      'Advanced tuck',
      'One-leg planche',
      'Straddle planche',
      'Full planche',
      'Planche push-ups',
    ],
    'Protect wrists and biceps tendons. Progress only when the current hold is clean for the target time.',
  ),
  skill(
    'frontlever',
    'Front Lever',
    'Pull',
    'Minus',
    'Straight-arm horizontal pulling hold engaging lats and core.',
    [
      'Tuck',
      'Advanced tuck',
      'One-leg',
      'Straddle',
      'Full front lever',
      'Front lever raises',
    ],
    'Keep arms locked and shoulders depressed to protect elbows.',
  ),
  skill(
    'backlever',
    'Back Lever',
    'Pull',
    'RotateCcw',
    'Inverted straight-arm hold. Shoulders and biceps under long-lever load.',
    [
      'German hang preparation',
      'Tuck',
      'Advanced tuck',
      'One-leg',
      'Straddle',
      'Full back lever',
    ],
    'Go slow on the German hang — biceps tendons are vulnerable at full extension.',
  ),
  skill(
    'handstand',
    'Handstand',
    'Balance',
    'MoveVertical',
    'Freestanding inverted balance. The foundation of all pressing skills.',
    [
      'Wall handstand',
      'Heel pulls',
      'Toe pulls',
      'Freestanding handstand',
      'Handstand walking',
      'Handstand push-up progression',
    ],
  ),
  skill(
    'muscleup',
    'Muscle-up',
    'Pull',
    'ArrowUpCircle',
    'Explosive pull transitioning into a dip above the bar or rings.',
    [
      'Strict pull-ups',
      'Explosive pull-ups',
      'Chest-to-bar',
      'Straight-bar dips',
      'Transition drills',
      'Assisted muscle-up',
      'Strict muscle-up',
    ],
  ),
  skill(
    'humanflag',
    'Human Flag',
    'Core',
    'Flag',
    'Lateral straight-body hold requiring full-body tension and oblique strength.',
    [
      'Side plank',
      'Tuck flag',
      'One-leg flag',
      'Straddle flag',
      'Full human flag',
    ],
    'Warm up shoulders thoroughly; the bottom-arm shoulder takes heavy compression.',
  ),
  skill(
    'oapu',
    'One-Arm Pull-up',
    'Pull',
    'Dumbbell',
    'Single-arm vertical pull — the pinnacle of relative pulling strength.',
    [
      'Archer pull-ups',
      'Assisted one-arm pull-ups',
      'Uneven-grip pull-ups',
      'Controlled negatives',
      'One-arm pull-up',
    ],
    'Elbow tendons take extreme load. Build negatives and assisted volume for months before testing a full rep.',
  ),
]
