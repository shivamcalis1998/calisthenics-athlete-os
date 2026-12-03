/** Choose an original in-app pose illustration when no exact licensed demo is
 * available. The key describes the movement family; never substitute photos. */
export function exercisePoseKey(name: string, movementPattern = ''): string {
  const n = name.toLowerCase()
  const p = movementPattern.toLowerCase()
  if (/planche/.test(n)) {
    if (/lean/.test(n)) return 'plancheLean'
    if (/straddle/.test(n)) return 'straddlePlanche'
    if (/tuck|frog/.test(n)) return 'tuckPlanche'
    return 'fullPlanche'
  }
  if (/front lever|ice cream maker|front lever row/.test(n)) return /tuck|one.?leg|single.?leg/.test(n) ? 'tuckFL' : 'frontLever'
  if (/back lever|german hang|skin the cat/.test(n)) return /tuck|one.?leg/.test(n) ? 'tuckBL' : 'backLever'
  if (/human flag|side flag/.test(n)) return /tuck|vertical|assist/.test(n) ? 'tuckFlag' : 'humanFlag'
  if (/handstand|hand stand|hspu/.test(n)) return /wall|box|pike/.test(n) ? 'wallHS' : 'handstand'
  if (/muscle.?up|bar transition/.test(n)) return 'muscleUp'
  if (/l.?sit|v.?sit|manna|compression/.test(n)) return 'lsit'
  if (/dead hang|active hang|flexed arm hang/.test(n)) return 'deadHang'
  if (/hanging leg|toes.to.bar|knee raise/.test(n)) return /straight|toes/.test(n) ? 'ttb' : 'kneeRaise'
  if (/one.arm (pull|chin)|archer pull|typewriter pull/.test(n)) return 'oneArm'
  if (/pull.up|pull up|chin.up|chin up/.test(n)) return 'pullup'
  if (/dip|support hold/.test(n)) return 'dip'
  if (/row/.test(n)) return /ring/.test(n) ? 'ringRows' : 'frontLever'
  if (/push.up|push up|pushup/.test(n)) return /ring/.test(n) ? 'ringPush' : 'psPush'
  if (/pike/.test(n)) return 'wallHS'
  if (/plank|hollow|dead bug|crunch|dragon flag|leg raise/.test(n)) return /side/.test(n) ? 'sidePlank' : /dragon flag/.test(n) ? 'backLever' : 'hollow'
  if (/squat|pistol/.test(n)) return 'squat'
  if (/lunge|split squat/.test(n)) return 'bulg'
  if (/run|jog|sprint|skip/.test(n)) return 'run'
  if (/stretch|mobility|warm.?up|wrist|shoulder circle/.test(n) || p === 'mobility' || p === 'recovery') return 'mobility'
  if (p === 'pull' || p === 'vertical_pull') return 'pullup'
  if (p === 'push' || p === 'horizontal_push') return 'psPush'
  if (p === 'core') return 'hollow'
  if (p === 'locomotion') return 'run'
  return 'mobility'
}

export function isAdvancedSkillExercise(name: string, difficulty?: string, categories: string[] = []): boolean {
  return difficulty === 'Advanced' || difficulty === 'Elite' ||
    /planche|lever|human flag|handstand|muscle.?up|manna|iron cross/i.test(name) ||
    categories.some((category) => /skill|progression/i.test(category))
}
