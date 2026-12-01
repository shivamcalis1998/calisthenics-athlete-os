// ============================================================================
// Skill library — the recommended calisthenics skills + progression ladders.
// Single source of truth for:
//   • DEFAULT_SKILLS (data/skills.ts) — what a new account is seeded with
//   • the "Add skill" picker in the Skills Lab (add any you don't have yet)
//   • seed/02_skills.sql (kept in sync for the DB catalog)
//
// Progressions are grounded in standard calisthenics coaching sources
// (front/back lever, planche, handstand, HSPU, muscle-up, 90° push-up, etc.).
// Ladders are a sensible default — every one is fully editable per user.
// ============================================================================

export interface SkillTemplate {
  id: string
  name: string
  /** Pose key or "img:<key>" photo — see src/components/Pose.tsx */
  vis: string
  /** One-line "what this is / key cue" shown on the skill. */
  note: string
  /** Progression ladder, easiest → hardest. */
  steps: string[]
  /** Category chip for grouping in the picker. */
  group: 'Push' | 'Pull' | 'Static hold' | 'Legs' | 'Core'
}

export const SKILL_LIBRARY: SkillTemplate[] = [
  // ---- Straight-arm pushing / statics ------------------------------------
  {
    id: 'planche',
    name: 'Planche',
    vis: 'img:planche',
    group: 'Static hold',
    note: 'Straight-arm pushing hold. Protract hard, lean until the wrists load, keep the hips level.',
    steps: ['Planche lean', 'Frog stand', 'Tuck planche', 'Advanced tuck planche', 'Straddle planche', 'Full planche'],
  },
  {
    id: 'pseudoplanche',
    name: 'Pseudo-Planche Push-up',
    vis: 'psPush',
    group: 'Push',
    note: 'Hands low by the hips, scapula fully protracted, lean forward — the protraction is what keeps collapsing. Build the protracted hold until it stops breaking down, then add the lean.',
    steps: ['Protracted plank hold', 'Pseudo-planche hold', 'Pseudo-planche push-up (slight lean)', 'Deep pseudo-planche push-up', 'Feet-elevated pseudo-planche push-up', 'Full-lean pseudo-planche push-up'],
  },
  {
    id: 'ninety',
    name: '90° Push-up',
    vis: 'plancheLean',
    group: 'Push',
    note: 'Bent-arm planche push-up — torso stays horizontal while the arms bend to 90°. Build a strong pseudo-planche push-up and planche lean first.',
    steps: ['Pseudo-planche push-up', 'Deep pseudo-planche push-up', 'Planche-lean push-up', 'Tuck 90° hold', 'Straddle 90° push-up', 'Full 90° push-up'],
  },
  {
    id: 'hspu',
    name: 'Handstand Push-up',
    vis: 'wallHS',
    group: 'Push',
    note: 'Vertical pressing power. Build pike strength, add range against the wall, then go freestanding.',
    steps: ['Pike push-up', 'Feet-elevated pike push-up', 'Wall HSPU negative', 'Wall HSPU (full range)', 'Deficit wall HSPU', 'Freestanding HSPU'],
  },
  {
    id: 'ringdips',
    name: 'Ring Dips',
    vis: 'ringPush',
    group: 'Push',
    note: 'The rings fight you for balance — own the support hold first, turn the rings out, then add depth and load. Elbows in, rings close to the body.',
    steps: ['Parallel-bar dips', 'Ring support hold', 'Ring support turned out (RTO)', 'Ring dip negatives', 'Ring dips', 'Ring dips turned out', 'Weighted ring dips'],
  },

  // ---- Pulling / levers ---------------------------------------------------
  {
    id: 'muscleup',
    name: 'Muscle-up',
    vis: 'img:muscleUp',
    group: 'Pull',
    note: 'Bar pull-to-dip transition. Explosive chest-to-bar pulling + a confident false grip unlock the turnover.',
    steps: ['Explosive pull-up', 'Chest-to-bar pull-up', 'False-grip hang & pull', 'Transition negative', 'Low-bar / jumping muscle-up', 'Bar muscle-up'],
  },
  {
    id: 'ringmuscleup',
    name: 'Ring Muscle-up',
    vis: 'muscleUp',
    group: 'Pull',
    note: 'The hardest muscle-up — the rings add instability on top of the false grip. Own ring dips and a false-grip pull-up before chasing it.',
    steps: ['Ring support hold (RTO)', 'False-grip ring row', 'False-grip ring pull-up', 'Ring dips', 'Ring transition negative', 'Banded / jumping ring muscle-up', 'Strict ring muscle-up'],
  },
  {
    id: 'frontlever',
    name: 'Front Lever',
    vis: 'frontLever',
    group: 'Static hold',
    note: 'Depress and retract the scapula, hollow the body, drive the bar toward the hips. Hips dropping is the first fault.',
    steps: ['Tuck front lever', 'Advanced tuck front lever', 'One-leg front lever', 'Straddle front lever', 'Half-lay front lever', 'Full front lever'],
  },
  {
    id: 'backlever',
    name: 'Back Lever',
    vis: 'backLever',
    group: 'Static hold',
    note: 'Shoulder-extension hold. Earn the German hang before holding — go slow, it loads the biceps and shoulders hard.',
    steps: ['Skin the cat', 'German hang', 'Tuck back lever', 'Advanced tuck back lever', 'One-leg back lever', 'Straddle back lever', 'Full back lever'],
  },
  {
    id: 'onearm',
    name: 'One-Arm Pull-up',
    vis: 'oneArm',
    group: 'Pull',
    note: 'Long-term pulling goal. Bank weighted pull-up and archer volume before chasing the one-arm.',
    steps: ['Weighted pull-up', 'Archer pull-up', 'Typewriter pull-up', 'Assisted one-arm (band)', 'One-arm negative', 'One-arm pull-up'],
  },

  // ---- Balance ------------------------------------------------------------
  {
    id: 'handstand',
    name: 'Handstand',
    vis: 'handstand',
    group: 'Static hold',
    note: 'Stack wrists, shoulders and hips. Spread the fingers and push the floor away; balance comes from the hands.',
    steps: ['Wrist prep & wall plank', 'Chest-to-wall hold', 'Kick-up to wall', 'Heel-pull balance', 'Freestanding handstand', 'Handstand walk'],
  },
  {
    id: 'humanflag',
    name: 'Human Flag',
    vis: 'humanFlag',
    group: 'Static hold',
    note: 'Push with the bottom arm, pull with the top — lateral core and shoulders are the limiter.',
    steps: ['Support press hold', 'Vertical flag', 'Chamber hold', 'Tuck flag', 'Straddle flag', 'Full flag'],
  },

  // ---- Core / legs --------------------------------------------------------
  {
    id: 'lsit',
    name: 'L-Sit',
    vis: 'lsit',
    group: 'Core',
    note: 'Depress the shoulders, lock the knees, point the toes. Compression and hip flexor strength set the ceiling.',
    steps: ['Foot-supported L-sit', 'Tuck L-sit', 'One-leg L-sit', 'Full L-sit', 'L-sit to V-sit raise', 'V-sit'],
  },
  {
    id: 'dragonflag',
    name: 'Dragon Flag',
    vis: 'hollow',
    group: 'Core',
    note: 'Full-body anterior core. Keep the body rigid and lower under control — no piking at the hips.',
    steps: ['Hollow body hold', 'Tuck dragon flag negative', 'Tuck dragon flag', 'Straddle dragon flag', 'Single-leg dragon flag', 'Full dragon flag'],
  },
  {
    id: 'pistol',
    name: 'Pistol Squat',
    vis: 'squat',
    group: 'Legs',
    note: 'Single-leg squat. Ankle mobility and a controlled deep squat come before loading one leg.',
    steps: ['Box squat (assisted)', 'Deep squat hold', 'Elevated pistol', 'Rolling pistol', 'Band / TRX-assisted pistol', 'Full pistol squat'],
  },
]

// Curated pose/photo options for the visual picker (keys from Pose.tsx).
export const VIS_OPTIONS: { value: string; label: string }[] = [
  { value: 'img:planche', label: 'Planche (photo)' },
  { value: 'img:muscleUp', label: 'Muscle-up (photo)' },
  { value: 'plancheLean', label: 'Planche lean' },
  { value: 'tuckPlanche', label: 'Tuck planche' },
  { value: 'psPush', label: 'Pseudo-planche push-up' },
  { value: 'ringPush', label: 'Ring push-up' },
  { value: 'feetElev', label: 'Feet-elevated push-up' },
  { value: 'wallHS', label: 'Wall handstand' },
  { value: 'handstand', label: 'Handstand' },
  { value: 'kickup', label: 'Handstand kick-up' },
  { value: 'pullup', label: 'Pull-up' },
  { value: 'c2b', label: 'Chest-to-bar pull-up' },
  { value: 'muscleUp', label: 'Muscle-up' },
  { value: 'deadHang', label: 'Dead hang' },
  { value: 'oneArm', label: 'One-arm pull-up' },
  { value: 'frontLever', label: 'Front lever' },
  { value: 'tuckFL', label: 'Tuck front lever' },
  { value: 'backLever', label: 'Back lever' },
  { value: 'humanFlag', label: 'Human flag' },
  { value: 'lsit', label: 'L-sit' },
  { value: 'hollow', label: 'Hollow body / dragon flag' },
  { value: 'squat', label: 'Squat / pistol' },
  { value: 'bulg', label: 'Split squat' },
  { value: 'sidePlank', label: 'Side plank' },
  { value: 'reverseCrunch', label: 'Reverse crunch' },
]
