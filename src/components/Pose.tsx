'use client'

import { useId } from 'react'

// ---------------------------------------------------------------------------
// Pose illustration engine — ported from the reference site's js/pose.js.
// Consistent mannequin diagrams for movements without a matching photograph.
// Each pose lists joints in a 320x200 box. Limb arrays: [width, x1,y1, x2,y2,…].
// ---------------------------------------------------------------------------

type Limb = number[]
interface PoseDef {
  props: string
  s: number[]
  h: number[]
  hd: number[]
  far: Limb[]
  near: Limb[]
  guide: number[] | null
  trail?: boolean
}

const P: Record<string, any> = {
  _floor: '<rect x="0" y="176" width="320" height="24" fill="#0e1011"/><path d="M0 176h320" stroke="rgba(255,255,255,.12)"/>',
  _bar: (y: number, x1 = 70, x2 = 270) =>
    `<path d="M${x1} ${y}H${x2}" stroke="#8a8f92" stroke-width="5" stroke-linecap="round"/><path d="M${x1} ${y}V200M${x2} ${y}V200" stroke="#2b2f31" stroke-width="6"/>`,
  _barTop: (y: number) =>
    `<path d="M70 ${y}H270" stroke="#8a8f92" stroke-width="5" stroke-linecap="round"/><path d="M70 ${y}V200M270 ${y}V200" stroke="#2b2f31" stroke-width="6"/>`,
  _rings: (x: number, y1: number) =>
    `<path d="M${x - 14} 0V${y1}M${x + 14} 0V${y1}" stroke="#555a5d" stroke-width="3"/><circle cx="${x - 14}" cy="${y1 + 8}" r="8" fill="none" stroke="#9a9fa2" stroke-width="3"/><circle cx="${x + 14}" cy="${y1 + 8}" r="8" fill="none" stroke="#9a9fa2" stroke-width="3"/>`,
  _para: (x: number) =>
    `<path d="M${x - 22} 168h44M${x - 16} 168v8M${x + 16} 168v8" stroke="#8a8f92" stroke-width="5" stroke-linecap="round"/>`,
  _dipBars: () => '<path d="M138 82v96M182 82v96M110 82h100" stroke="#8a8f92" stroke-width="5" stroke-linecap="round"/>',
  _wall: (x: number) =>
    `<rect x="${x}" y="0" width="${320 - x}" height="176" fill="#15181a"/><path d="M${x} 0V176" stroke="rgba(255,255,255,.14)"/>`,
  _pole: (x: number) => `<rect x="${x - 3}" y="8" width="6" height="168" rx="3" fill="#8a8f92"/>`,
  _bench: (x: number, y: number) =>
    `<rect x="${x - 22}" y="${y}" width="44" height="${176 - y}" rx="3" fill="#25292b"/><rect x="${x - 22}" y="${y}" width="44" height="6" rx="3" fill="#3a3f42"/>`,
}

const D: Record<string, PoseDef> = {
  plancheLean: { props: 'F+para(150)', s: [178, 112], h: [100, 132], hd: [200, 104], far: [[10, 172, 112, 146, 168], [13, 100, 132, 22, 146]], near: [[10, 178, 112, 150, 168], [13, 100, 132, 24, 150]], guide: [24, 150, 200, 104] },
  fullPlanche: { props: 'F', s: [94, 126], h: [174, 126], hd: [76, 130], far: [[10, 94, 126, 24, 154], [13, 174, 126, 246, 112]], near: [[10, 94, 126, 24, 160], [13, 174, 126, 250, 138]], guide: [24, 157, 94, 126, 174, 126, 250, 125] },
  straddlePlanche: { props: 'F', s: [94, 126], h: [174, 126], hd: [76, 130], far: [[10, 94, 126, 24, 154], [13, 174, 126, 238, 92]], near: [[10, 94, 126, 24, 160], [13, 174, 126, 238, 160]], guide: [24, 157, 94, 126, 174, 126] },
  tuckPlanche: { props: 'F+para(176)', s: [192, 106], h: [150, 108], hd: [214, 98], far: [[10, 186, 106, 172, 168]], near: [[10, 192, 106, 178, 168], [13, 150, 108, 180, 124, 142, 130]], guide: [110, 106, 216, 106] },
  frog: { props: 'F+para(170)', s: [178, 118], h: [132, 96], hd: [198, 106], far: [], near: [[10, 178, 118, 192, 146, 170, 168], [13, 132, 96, 186, 138, 140, 114]], guide: null },
  psPush: { props: 'F', s: [182, 126], h: [100, 142], hd: [204, 120], far: [[10, 176, 126, 168, 152, 146, 168]], near: [[10, 182, 126, 176, 152, 150, 168], [13, 100, 142, 26, 156]], guide: [26, 156, 204, 120] },
  feetElev: { props: 'F+bench(50,92)', s: [190, 116], h: [120, 106], hd: [212, 110], far: [[10, 184, 116, 184, 168]], near: [[10, 190, 116, 190, 168], [13, 120, 106, 50, 90]], guide: [50, 90, 212, 110] },
  ringPush: { props: 'F+rings(160,132)', s: [196, 120], h: [118, 138], hd: [216, 114], far: [[10, 190, 120, 172, 148]], near: [[10, 196, 120, 176, 148], [13, 118, 138, 30, 156]], guide: null },
  hollow: { props: 'F', s: [96, 148], h: [160, 164], hd: [80, 140], far: [], near: [[10, 96, 148, 52, 130], [13, 160, 164, 252, 134]], guide: null },
  pullup: { props: 'bar(44)', s: [160, 76], h: [158, 126], hd: [168, 38], far: [[10, 160, 76, 152, 58, 176, 46]], near: [[10, 160, 76, 148, 62, 170, 46], [13, 158, 126, 162, 150, 150, 176]], guide: null },
  c2b: { props: 'bar(44)', s: [160, 58], h: [156, 108], hd: [172, 30], far: [[10, 160, 58, 150, 46, 176, 46]], near: [[10, 160, 58, 146, 50, 170, 46], [13, 156, 108, 164, 134, 152, 160]], guide: null },
  deadHang: { props: 'bar(36)', s: [160, 76], h: [160, 126], hd: [164, 58], far: [[10, 160, 76, 166, 36]], near: [[10, 160, 76, 160, 36], [13, 160, 126, 160, 176]], guide: null },
  hangLeg: { props: 'bar(36)', s: [160, 76], h: [156, 124], hd: [164, 58], far: [], near: [[10, 160, 76, 160, 36], [13, 156, 124, 232, 120]], guide: [156, 124, 232, 120] },
  kneeRaise: { props: 'bar(36)', s: [160, 76], h: [156, 124], hd: [164, 58], far: [], near: [[10, 160, 76, 160, 36], [13, 156, 124, 196, 112, 178, 146]], guide: null },
  ttb: { props: 'bar(36)', s: [152, 80], h: [158, 124], hd: [146, 62], far: [], near: [[10, 152, 80, 160, 36], [13, 158, 124, 200, 70, 164, 40]], guide: null },
  muscleUp: { props: 'bar(100)', s: [162, 74], h: [140, 114], hd: [180, 56], far: [], near: [[10, 162, 74, 150, 92, 152, 100], [13, 140, 114, 132, 146, 128, 176]], guide: null },
  barSwing: { props: 'bar(40)', s: [170, 80], h: [212, 106], hd: [176, 62], far: [], near: [[10, 170, 80, 162, 56, 160, 40], [13, 212, 106, 254, 130]], guide: null, trail: true },
  ringRows: { props: 'F+rings(136,66)', s: [142, 94], h: [198, 132], hd: [126, 102], far: [], near: [[10, 142, 94, 136, 82, 136, 68], [13, 198, 132, 262, 170]], guide: [262, 170, 126, 102] },
  wallHS: { props: 'F+wall(246)', s: [160, 120], h: [200, 70], hd: [154, 134], far: [[10, 154, 172, 154, 120]], near: [[10, 164, 172, 164, 120], [13, 200, 70, 238, 24]], guide: [164, 172, 238, 24] },
  handstand: { props: 'F', s: [160, 120], h: [160, 70], hd: [160, 136], far: [[10, 156, 172, 156, 120]], near: [[10, 164, 172, 164, 120], [13, 160, 70, 160, 18]], guide: [160, 172, 160, 14] },
  kickup: { props: 'F', s: [158, 122], h: [180, 72], hd: [150, 138], far: [[10, 154, 172, 154, 122]], near: [[10, 164, 172, 164, 122], [13, 180, 72, 218, 36], [13, 180, 72, 238, 98]], guide: null },
  weightShift: { props: 'F', s: [150, 122], h: [176, 72], hd: [142, 138], far: [[10, 146, 172, 146, 122]], near: [[10, 156, 172, 156, 122], [13, 176, 72, 204, 22]], guide: null },
  bulg: { props: 'F+bench(240,130)', s: [148, 84], h: [148, 128], hd: [152, 66], far: [], near: [[10, 148, 84, 164, 106, 180, 118], [13, 148, 128, 182, 138, 176, 176], [13, 148, 128, 206, 148, 238, 126]], guide: null },
  squat: { props: 'F', s: [138, 82], h: [112, 132], hd: [148, 64], far: [], near: [[10, 138, 82, 180, 92, 198, 90], [13, 112, 132, 176, 126, 168, 176]], guide: null },
  calf: { props: 'F', s: [160, 70], h: [160, 120], hd: [160, 52], far: [], near: [[10, 160, 70, 168, 100, 168, 124], [13, 160, 120, 160, 162, 174, 174]], guide: null },
  lsit: { props: 'F+para(150)', s: [150, 88], h: [150, 128], hd: [152, 68], far: [], near: [[10, 150, 88, 150, 160], [13, 150, 128, 266, 128]], guide: [150, 88, 150, 128, 266, 128] },
  run: { props: 'F', s: [152, 80], h: [146, 124], hd: [164, 62], far: [[10, 152, 80, 130, 98, 118, 112], [13, 146, 124, 120, 142, 98, 162]], near: [[10, 152, 80, 176, 100, 194, 86], [13, 146, 124, 176, 140, 150, 172]], guide: null },
  sidePlank: { props: 'F', s: [106, 124], h: [172, 140], hd: [94, 106], far: [], near: [[10, 106, 124, 100, 170], [13, 172, 140, 254, 160], [10, 106, 124, 112, 84]], guide: [100, 124, 254, 160] },
  tuckFL: { props: 'bar(36)', s: [214, 68], h: [160, 72], hd: [234, 68], far: [], near: [[10, 214, 68, 220, 36], [13, 160, 72, 186, 94, 150, 102]], guide: null },
  frontLever: { props: 'bar(36)', s: [224, 68], h: [140, 70], hd: [244, 70], far: [], near: [[10, 224, 68, 224, 36], [13, 140, 70, 44, 72]], guide: [44, 70, 246, 70] },
  backLever: { props: 'bar(36)', s: [206, 82], h: [132, 74], hd: [216, 98], far: [], near: [[10, 206, 82, 216, 58, 224, 36], [13, 132, 74, 44, 70]], guide: [44, 70, 216, 90] },
  tuckBL: { props: 'bar(36)', s: [206, 82], h: [142, 76], hd: [216, 98], far: [], near: [[10, 206, 82, 216, 58, 224, 36], [13, 142, 76, 164, 100, 146, 112]], guide: null },
  tuckFlag: { props: 'pole(110)', s: [122, 90], h: [190, 88], hd: [124, 70], far: [[10, 122, 90, 110, 66]], near: [[10, 122, 90, 110, 114], [13, 190, 88, 228, 108, 250, 126]], guide: null },
  dip: { props: 'F+dipBars', s: [160, 76], h: [160, 126], hd: [164, 58], far: [[10, 160, 76, 138, 96, 138, 132]], near: [[10, 160, 76, 182, 96, 182, 132], [13, 160, 126, 160, 154, 146, 174]], guide: null },
  humanFlag: { props: 'pole(110)', s: [122, 90], h: [190, 88], hd: [124, 70], far: [[10, 122, 90, 110, 66]], near: [[10, 122, 90, 110, 114], [13, 190, 88, 272, 86]], guide: [122, 90, 272, 86] },
  oneArm: { props: 'bar(36)', s: [172, 76], h: [172, 124], hd: [168, 52], far: [[10, 172, 76, 190, 104, 196, 126]], near: [[10, 172, 76, 190, 56, 170, 36], [13, 172, 124, 172, 176]], guide: null },
  skipping: { props: 'F+rope', s: [160, 76], h: [160, 124], hd: [160, 58], far: [], near: [[10, 160, 76, 186, 98, 200, 108], [13, 160, 124, 158, 150, 160, 168]], guide: null },
  mobility: { props: 'F', s: [188, 124], h: [130, 152], hd: [206, 122], far: [], near: [[10, 188, 124, 228, 142, 250, 158], [13, 130, 152, 252, 162]], guide: null },
  reverseCrunch: { props: 'F', s: [90, 150], h: [150, 162], hd: [74, 144], far: [], near: [[10, 90, 150, 60, 164], [13, 150, 162, 190, 120, 214, 146]], guide: null },
}

const ALIAS: Record<string, string> = {
  leanPush: 'psPush', ringTri: 'psPush', ringCurls: 'ringRows', facePull: 'ringRows', strict: 'pullup',
  ringChin: 'pullup', flRows: 'frontLever', flProg: 'tuckFL', heelPull: 'wallHS', freeHS: 'handstand',
  dismount: 'muscleUp', barTrans: 'barSwing', ringTrans: 'barSwing', combos: 'barSwing', walking: 'run',
  revCrunch: 'reverseCrunch', sleep: 'hollow', stretch: 'mobility', lean: 'plancheLean', tuckPl: 'tuckPlanche',
}

function propsFor(str: string): string {
  if (!str) return ''
  let out = ''
  str.split('+').forEach((t) => {
    t = t.trim()
    if (t === 'F') out += P._floor
    else if (t === 'rope') out += '<path d="M200 108C230 40 90 40 160 168" fill="none" stroke="#80F02A" stroke-opacity=".6" stroke-width="2"/>'
    else {
      const m = /^(\w+)\(([^)]*)\)$/.exec(t)
      if (m) {
        const a = m[2].split(',').map(Number)
        const fn = P['_' + m[1]]
        if (typeof fn === 'function') out += fn(...a)
      }
    }
  })
  return out
}

function limb(arr: Limb, color: string, op?: number): string {
  const w = arr[0]
  const pts: string[] = []
  for (let i = 1; i < arr.length; i += 2) pts.push(arr[i] + ' ' + arr[i + 1])
  const edge = `<polyline points="${pts.join(' ')}" fill="none" stroke="#0b0c0d" stroke-opacity=".7" stroke-width="${w + 3.5}" stroke-linecap="round" stroke-linejoin="round"/>`
  return edge + `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-opacity="${op ?? 1}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
}

function figure(p: PoseDef, body: string, ox = 0, oy = 0, op = 1): string {
  let g = `<g transform="translate(${ox} ${oy})" opacity="${op}">`
  p.far.forEach((l) => (g += limb(l, '#5d6366')))
  g += limb([24, p.s[0], p.s[1], p.h[0], p.h[1]], body)
  p.near.forEach((l) => (g += limb(l, body)))
  g += `<circle cx="${p.hd[0]}" cy="${p.hd[1]}" r="10.5" fill="${body}"/>`
  return g + '</g>'
}

function poseSVG(key: string, idp: string, label: string, fit: boolean): string {
  const p = D[ALIAS[key] || key] || D.mobility
  const body = `url(#${idp}-body)`
  let g = ''
  if (p.trail) g += figure(p, body, -34, 10, 0.16) + figure(p, body, -17, 5, 0.3)
  g += figure(p, body, 0, 0, 1)
  if (p.guide && p.guide.length >= 4) {
    const pts: string[] = []
    for (let i = 0; i < p.guide.length; i += 2) pts.push(p.guide[i] + ' ' + p.guide[i + 1])
    g += `<polyline points="${pts.join(' ')}" fill="none" stroke="#80F02A" stroke-width="1.6" stroke-dasharray="5 4" stroke-linecap="round" opacity=".85"/>`
  }
  const defs = `<defs><linearGradient id="${idp}-body" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="200"><stop offset="0" stop-color="#eceeef"/><stop offset="1" stop-color="#9ea3a6"/></linearGradient><radialGradient id="${idp}-bg" cx=".62" cy=".42" r=".75"><stop offset="0" stop-color="#2a2f30"/><stop offset="1" stop-color="#0b0c0d"/></radialGradient></defs>`
  return `<svg class="pose" viewBox="0 0 320 200" preserveAspectRatio="${fit ? 'xMaxYMid meet' : 'xMidYMid slice'}" width="100%" height="100%" role="img" aria-label="${label || key} illustration" style="display:block">${defs}<rect width="320" height="200" fill="url(#${idp}-bg)"/>${propsFor(p.props)}<ellipse cx="${Math.min(Math.max(p.h[0], 60), 260)}" cy="176" rx="70" ry="5" fill="#000" opacity=".4"/>${g}</svg>`
}

export function hasPose(key: string): boolean {
  return !!D[ALIAS[key] || key]
}

/** Render a pose illustration by key. */
export function Pose({ name, label, fit, className }: { name: string; label?: string; fit?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '')
  const markup = poseSVG(name, id, label ?? name, !!fit)
  return <div className={className} style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: markup }} />
}

// ---------------------------------------------------------------------------
// Photo map + Visual component (photo when available, else pose illustration)
// ---------------------------------------------------------------------------
export const IMG: Record<string, string> = {
  planche: '/athlete/hero-planche.jpg',
  plancheBars: '/athlete/planche-bars.jpg',
  rings: '/athlete/rings-man.jpg',
  pike: '/athlete/pike.jpg',
  muscleUp: '/athlete/milestone-muscleup.jpg',
  plancheSide: '/athlete/sidebar-planche.jpg',
}
const POS: Record<string, string> = {
  planche: '60% 40%', plancheBars: '50% 45%', rings: '50% 30%', pike: '50% 55%', muscleUp: '50% 35%', plancheSide: '60% 45%',
}

export function isPhoto(vis: string): boolean {
  return vis.startsWith('img:')
}

/** vis is either "img:<key>" (photo) or a pose key. Fills its container. */
export function Visual({ vis, alt, className, pos, fit }: { vis: string; alt: string; className?: string; pos?: string; fit?: boolean }) {
  if (isPhoto(vis)) {
    const key = vis.slice(4)
    const src = IMG[key]
    if (!src) return <Pose name={key} label={alt} fit={fit} className={className} />
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        className={['pho', className].filter(Boolean).join(' ')}
        loading="lazy"
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos ?? POS[key] ?? '50% 40%', filter: 'grayscale(1) contrast(1.05)' }}
      />
    )
  }
  return <Pose name={vis} label={alt} fit={fit} className={className} />
}
