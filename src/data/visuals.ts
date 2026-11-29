// Maps our skill ids to the reference site's visual keys (photo or pose).
export const SKILL_VISUALS: Record<string, string> = {
  planche: 'img:planche',
  frontlever: 'frontLever',
  backlever: 'backLever',
  handstand: 'handstand',
  muscleup: 'img:muscleUp',
  humanflag: 'humanFlag',
  oapu: 'oneArm',
}

export function skillVisual(id: string): string {
  return SKILL_VISUALS[id] ?? 'mobility'
}
