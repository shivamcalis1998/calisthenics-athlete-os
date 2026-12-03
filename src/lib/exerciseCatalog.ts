export interface ExerciseLibraryLink {
  id: string
  name: string
  category: string
  relationship_type: string
  direction: 'incoming' | 'outgoing'
  notes?: string | null
}

export interface ExerciseLibrarySkill {
  id: string
  name: string
  relationship_type: string
  confidence?: number
  progression_level?: number | null
  rationale?: string
}

export interface UserExerciseMediaItem {
  id: string
  kind: 'image' | 'gif' | 'video'
  url: string
  path?: string
  created_at?: string
}

export interface ExerciseLibraryMedia {
  image_url?: string | null
  gif_url?: string | null
  video_url?: string | null
  video_poster_url?: string | null
  media_source_url?: string | null
  media_license?: string | null
}

export interface ExerciseLibraryItem {
  id: string
  name: string
  metric: 'reps' | 'hold' | 'duration' | 'distance'
  default_sets: number
  default_reps?: string | null
  default_hold?: string | null
  rest_seconds: number
  notes?: string | null
  skill_tag?: string | null
  skill_tags?: string[] | null
  category: string
  categories: string[]
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Elite'
  equipment: string[]
  primary_muscles: string[]
  secondary_muscles: string[]
  movement_pattern: string
  exercise_type: string
  instructions?: string | null
  instruction_steps?: string[] | null
  technique_cues: string[]
  common_mistakes?: string[] | null
  safety_notes?: string | null
  image_url?: string | null
  gif_url?: string | null
  video_url?: string | null
  video_poster_url?: string | null
  media_source_url?: string | null
  media_license?: string | null
  user_uploaded_media?: boolean
  user_media_items?: UserExerciseMediaItem[]
  library_media?: ExerciseLibraryMedia
  related_exercises: ExerciseLibraryLink[]
  related_skills: ExerciseLibrarySkill[]
}

export function exercisePrimaryVisual(exercise: ExerciseLibraryItem): ExerciseLibraryMedia | ExerciseLibraryItem {
  const library = exercise.library_media
  return library && Boolean(library.image_url || library.gif_url || library.video_url) ? library : exercise
}

export function exerciseHowToSteps(exercise: ExerciseLibraryItem): string[] {
  if (exercise.instruction_steps?.length) return exercise.instruction_steps
  const name = exercise.name.toLowerCase()
  const pattern = exercise.movement_pattern.toLowerCase()
  const is = (...terms: string[]) => terms.some((term) => name.includes(term))

  if (name.includes('ring dip')) return [
    'Start in support: Begin only from a stable ring support, with elbows straight, shoulders controlled, and rings close to your sides.',
    'Lower with control: Brace your trunk and bend your elbows slowly, keeping the rings near your body and using a comfortable depth.',
    'Press back up: Press the rings down to return to support without kicking or swinging.',
    'Choose the right level: If you cannot hold the top position steady, train ring support holds or use assisted and parallel-bar dips first.',
  ]
  if (name.includes('support hold') && name.includes('ring')) return [
    'Grip the rings: Stand between the rings, grip them firmly, and use a box or light foot support to mount if needed.',
    'Press to support: Press the rings down beside your hips until your elbows are straight; keep the rings close to your body.',
    'Turn out only if prescribed: For RTO/turned-out holds, rotate the rings outward only while shoulders and wrists stay comfortable.',
    'Hold your shape: Push your shoulders down, keep your ribs stacked over your hips, and hold the rings steady without swinging.',
    'Scale and exit: Start with short, clean holds. Step down safely; build a steady support hold before attempting ring dips.',
  ]
  if (name.includes('support hold')) return [
    'Grip the bars: Take a secure grip on stable parallel bars and use a step or foot support to mount if needed.',
    'Press to support: Straighten your elbows comfortably and hold the bars beside your hips.',
    'Brace and hold: Push shoulders down, keep ribs stacked over hips, and stay still without swinging.',
    'Exit safely: Step down before releasing; build a steady support hold before progressing to dips or L-sits.',
  ]
  if (is('pike push-up')) return [
    'Set your base: Place hands about shoulder width apart and raise your hips into an inverted V; keep your feet planted.',
    'Brace and lower: Tighten your trunk and bend your elbows so your head travels toward the space just in front of your hands.',
    'Press to the start: Push the floor away to return to the inverted V without letting your lower back sag.',
    'Scale the range: Elevate your hands or shorten the descent if you cannot keep the position controlled.',
  ]
  if (is('one-arm push-up', 'archer push-up')) return [
    'Set your base: Place your feet wider than a standard push-up and brace your body in a straight line.',
    'Shift to the working side: Move your chest over the working hand; keep the other arm extended or lightly assisting as the variation allows.',
    'Lower with control: Bend the working elbow through a comfortable range without letting your hips rotate.',
    'Press and scale: Push back up evenly; use an archer or incline variation if you lose alignment.',
  ]
  if (is('explosive', 'plyometric', 'clap push-up', 'aztec', '180-degree')) return [
    'Prepare your space: Set a firm push-up position with hands planted and enough clear room for the variation.',
    'Load the movement: Lower under control, then drive forcefully through both hands to leave the floor.',
    'Complete the variation: Perform only the clap or turn your current level allows, then land softly with elbows slightly bent.',
    'Reset safely: Reposition between repetitions; use standard push-ups if you cannot land quietly and stay aligned.',
  ]
  if (is('push-up', 'push up')) return [
    'Set your hand position: Place palms flat slightly wider than shoulder width, spread your fingers, and stack shoulders over wrists.',
    'Get into a plank: Step your feet back onto your toes and align head, hips, and heels; kneel for the knee variation.',
    'Brace your body: Tighten your core and glutes, keep your neck neutral, and prevent your hips from sagging or piking.',
    'Lower with control: Bend your elbows at a comfortable angle (about 30–45 degrees) and lower your chest toward the floor.',
    'Press back up and breathe: Push the floor away to return to the plank; inhale down and exhale as you press.',
  ]
  if (is('muscle-up')) return [
    'Use a secure bar or rings and begin from the appropriate grip; assisted and low transitions should use stable support.',
    'Pull strongly toward the upper chest while keeping your trunk braced and the movement controlled.',
    'Bring your chest over the bar or turn your wrists through the rings, then press to a stable top support.',
    'Lower with control. Build strict high pulls and transition practice before attempting an unassisted repetition.',
  ]
  if (is('row')) return [
    'Set the rings or bar securely and lean back with a straight body; bend your knees or raise the bar to make it easier.',
    'Start with arms long and shoulders controlled, then pull your chest toward your hands.',
    'Pause briefly with your shoulder blades moving toward each other; do not shrug or swing your hips.',
    'Lower slowly until your arms are long again. Change body angle before adding momentum.',
  ]
  if (is('hang')) return [
    'Check that the bar or rings are secure, then take a grip you can maintain safely.',
    'Let your body hang with feet clear; for an active hang, gently draw your shoulders away from your ears.',
    'Keep breathing and hold only while your grip and shoulder position remain comfortable.',
    'Return your feet to the floor or a step before releasing; use foot support to reduce the load.',
  ]
  if (is('pull-up', 'pull up', 'chin-up', 'chin up')) return [
    'Take the grip named by the variation and begin from a controlled hang with your body still.',
    'Draw your shoulders down, brace your trunk, and pull your chest toward the bar without kicking.',
    'Reach the target height your current variation allows, then lower slowly to the starting hang.',
    'Use a band, foot assistance, or a negative-only version if you cannot keep the pull strict.',
  ]
  if (is('front lever')) return [
    'Grip the bar or rings securely and begin from a dead or active hang with straight elbows.',
    'Brace into a hollow body, depress your shoulders, and raise your chosen tuck or leg shape in front of you.',
    'Keep your hips level with your shoulders and hold only while your back and shoulder position stay controlled.',
    'Lower slowly to the hang. Shorten the lever or use assistance before form breaks.',
  ]
  if (is('back lever', 'german hang', 'skin the cat')) return [
    'Use a secure bar or rings and a grip you can keep; warm your shoulders before starting.',
    'Move into the hang or rotation slowly, keeping elbows straight and using a tuck to shorten the lever.',
    'Pause only in a comfortable shoulder range; do not force the German hang or lever position.',
    'Reverse the movement with control or step down. Stop immediately for shoulder or biceps pain.',
  ]
  if (is('handstand push-up', 'handstand push up', 'hspu')) return [
    'Set up against a clear wall or use the support specified by the variation; place hands shoulder width apart.',
    'Brace your trunk and lower your head between your hands in a controlled line.',
    'Press evenly through both hands until your elbows straighten without losing your body position.',
    'Use pike push-ups or a reduced range if you cannot control the descent and press.',
  ]
  if (is('handstand')) return [
    'Clear the space, warm your wrists and shoulders, and choose a wall-supported entry or a safe kick-up.',
    'Press tall through straight arms; stack shoulders over hands and keep ribs drawn in.',
    'Use small fingertip pressure changes to balance, or keep your heels lightly on the wall while learning.',
    'Exit with a practiced step-down or cartwheel bail. Stop before fatigue makes the balance unsafe.',
  ]
  if (is('human flag', 'vertical flag', 'side hang')) return [
    'Use a fixed pole or vertical bars and confirm the grip points are secure before loading them.',
    'Grip high with the pulling hand and lower with the pushing hand; brace your side body.',
    'Start with a vertical or tucked shape, pushing and pulling against the pole without twisting.',
    'Lower under control. Keep the tuck or use side-plank work until you can hold the position steadily.',
  ]
  if (is('l-sit', 'v-sit', 'manna', 'compression', 'leg lift')) return [
    'Sit or support yourself on the floor, bars, or parallettes named by the variation; keep the surface stable.',
    'Press your shoulders down and brace your trunk before lifting your feet or legs.',
    'Hold the tuck or extend your legs only as far as you can without leaning back or losing shoulder support.',
    'Lower your feet slowly. Use bent knees or one-leg holds to build compression before harder shapes.',
  ]
  if (is('dragon flag')) return [
    'Lie on a secure bench or floor and grip a stable anchor behind your head.',
    'Brace your trunk, lift your hips, and keep your body in the tuck or straight shape used by the variation.',
    'Lower your body as one controlled unit; stop the descent before your lower back arches.',
    'Return to the top without kicking. Shorten the lever or practice hollow holds if you cannot control it.',
  ]
  if (pattern === 'squat_hinge_jump' || is('squat', 'lunge', 'nordic', 'calf raise', 'glute bridge', 'hip thrust')) return [
    'Set your feet and support so you can balance through the full movement; use a box, wall, or hand support for assisted versions.',
    'Brace your trunk and lower or hinge slowly, keeping your foot planted and knee tracking comfortably.',
    'Push through the floor or return from the hinge without bouncing; land softly if the variation includes a jump.',
    'Use less depth, assistance, or a two-leg version if you cannot keep your balance and control.',
  ]
  if (pattern === 'locomotion' || is('running', 'run', 'jog', 'walking', 'skipping', 'jump rope', 'sprinting')) return [
    'Choose a clear route or space, secure your footwear or rope, and begin with an easy warm-up.',
    'Start at a pace and duration that let you keep relaxed, repeatable movement.',
    'For intervals, follow the planned work and rest periods; for rope work, keep jumps low and rhythm steady.',
    'Slow down to cool down, build time or distance gradually, and stop if you feel unwell or get sharp pain.',
  ]
  if (pattern === 'mobility' || pattern === 'recovery' || is('stretch', 'mobility', 'foam rolling', 'breathing', 'circles', 'warm-up')) return [
    'Settle into a stable position and breathe normally before starting the movement.',
    'Move the named joint or muscle slowly through a comfortable range without bouncing.',
    'Pause gently where you feel light tension; avoid forcing a stretch or pressing through pain.',
    'Return to a relaxed position and repeat only while the movement remains comfortable.',
  ]
  if (pattern === 'core' || is('plank', 'crunch', 'sit-up', 'hollow', 'dead bug', 'windshield wiper', 'mountain climber')) return [
    'Lie down or set your forearms and hands as the variation requires; brace your trunk before moving.',
    'Keep your lower back and pelvis controlled while you perform the named hold or repetition.',
    'Breathe steadily and shorten the range if your hips sag, back arches, or neck strains.',
    'Finish by lowering to the floor under control; stop the set when you lose a steady trunk position.',
  ]
  if (pattern === 'dynamic_skill' || pattern === 'skill') return [
    'Practice in a clear area with secure equipment and warm up the joints used by this movement.',
    'Rehearse the entry or first position at low speed, using assistance if the skill allows it.',
    'Perform one controlled repetition or short hold, keeping the movement within your current progression.',
    'Finish with a planned, controlled exit or landing; do not attempt the next variation until this one is repeatable.',
  ]
  return [
    `Set up: Arrange your body and equipment for ${exercise.name}; use a stable support or assistance if needed.`,
    'Brace: Tighten the muscles that keep your trunk and joints steady before starting the movement.',
    'Perform: Move through a comfortable range at a speed you can control, following the exercise variation.',
    'Finish safely: Breathe steadily, return to the start under control, and stop if form breaks or pain occurs.',
  ]
}

export function exerciseCommonMistakes(exercise: ExerciseLibraryItem): string[] {
  if (exercise.common_mistakes?.length) return exercise.common_mistakes
  const name = exercise.name.toLowerCase()
  const pattern = exercise.movement_pattern.toLowerCase()
  if (name.includes('support hold') || name.includes('ring dip')) return [
    'Letting the rings drift away from the body or wobble uncontrollably.',
    'Shrugging the shoulders, bending the elbows during a support hold, or swinging to finish a dip.',
    'Attempting ring dips before a stable ring support hold is repeatable.',
    'Forcing depth or continuing when the shoulders or elbows feel sharp pain.',
  ]
  if (name.includes('push-up') || name.includes('push up')) return [
    'Letting the hips sag or pike instead of maintaining a braced body line.',
    'Flaring the elbows straight out or shrugging the shoulders toward the ears.',
    'Dropping quickly, bouncing at the bottom, or cutting the range short without a planned progression.',
    'Holding your breath through the whole set.',
  ]
  if (pattern === 'pull' || name.includes('pull-up') || name.includes('row')) return [
    'Using a kip or leg swing to finish repetitions that are meant to be controlled.',
    'Shrugging the shoulders or losing grip and shoulder control at the start.',
    'Dropping quickly instead of controlling the return.',
    'Continuing after grip or joint discomfort changes your form.',
  ]
  if (pattern === 'squat_hinge_jump') return [
    'Letting the foot collapse or knee twist inward as you lower.',
    'Dropping into depth without control or shifting balance onto the toes.',
    'Using a range or single-leg variation you cannot stand up from smoothly.',
    'Landing stiffly on jump variations.',
  ]
  if (pattern === 'locomotion') return [
    'Starting too fast and losing relaxed, repeatable form.',
    'Increasing distance, speed, or rope volume too quickly.',
    'Skipping the warm-up or cool-down for hard intervals.',
    'Ignoring pain, dizziness, or unusual shortness of breath.',
  ]
  if (pattern === 'mobility' || pattern === 'recovery') return [
    'Forcing a stretch or bouncing into an end position.',
    'Holding your breath or tensing the rest of your body.',
    'Treating sharp pain or tingling as normal stretching sensation.',
  ]
  return [
    'Moving faster or through more range than you can control.',
    'Holding your breath and losing trunk position.',
    'Choosing a progression that is too difficult to repeat with steady form.',
    'Ignoring sharp pain, numbness, or unusual discomfort.',
  ]
}

export const EXERCISE_RELATION_LABELS: Record<string, string> = {
  progression: 'Progression',
  regression: 'Regression',
  easier_variation: 'Easier variation',
  harder_variation: 'Harder variation',
  alternative: 'Alternative',
  supporting: 'Supporting exercise',
  prerequisite: 'Prerequisite',
  equipment_variation: 'Equipment variation',
  related_movement_pattern: 'Related movement',
}

export function relatedExerciseLabel(link: ExerciseLibraryLink) {
  if (link.relationship_type === 'progression') {
    return link.direction === 'incoming' ? 'Previous progression' : 'Next progression'
  }
  if (link.relationship_type === 'prerequisite') {
    return link.direction === 'incoming' ? 'Prerequisite' : 'Prerequisite for'
  }
  if (link.relationship_type === 'supporting') {
    return link.direction === 'incoming' ? 'Supports this exercise' : 'Supporting exercise'
  }
  if (link.relationship_type === 'easier_variation' && link.direction === 'incoming') return 'Harder variation'
  if (link.relationship_type === 'harder_variation' && link.direction === 'incoming') return 'Easier variation'
  return EXERCISE_RELATION_LABELS[link.relationship_type] ?? 'Related exercise'
}
