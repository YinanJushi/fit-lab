// What the 3D workshop shows behind each screen: where the camera goes and how the parts stand.
import { saddleHeight } from '../engine/saddle'
import { num, type Form } from './form'
import { hoodNow, tiltNow, type TuneItem } from './tune'

/** the parts that can move: lengths in mm, angles in degrees (tilt: nose down, hood: turned in) */
export interface Rig { saddle: number; stem: number; angle: number; spacers: number; tilt: number; hood: number }
export type ShopView = 'hero' | 'whole' | 'side' | 'drop' | 'frame' | 'height' | 'seat' | 'tilt' | 'stem' | 'angle' | 'spacers' | 'hoods'
export interface ShopLook { view: ShopView; from: Rig; to: Rig }

/** What the pictured bike can show; its frame is one fixed size, the rider's is not. */
const RANGE: Record<keyof Rig, [number, number]> = { saddle: [660, 815], stem: [70, 140], angle: [-17, 17], spacers: [0, 40], tilt: [-12, 12], hood: [-15, 15] }
const KEYS = Object.keys(RANGE) as (keyof Rig)[]

/** Moves a pair of values into the range together, so the change between them keeps its true size. */
function intoRange(from: number, to: number, [lo, hi]: [number, number]): [number, number] {
  const d = Math.max(lo - Math.min(from, to), 0) + Math.min(hi - Math.max(from, to), 0)
  const fit = (x: number) => Math.min(hi, Math.max(lo, x + d))
  return [fit(from), fit(to)]
}
function lookAt(view: ShopView, a: Rig, b: Rig = a): ShopLook {
  const from = { ...a }, to = { ...b }
  for (const k of KEYS) [from[k], to[k]] = intoRange(a[k], b[k], RANGE[k])
  return { view, from, to }
}

const now = (f: Form, saddle: number): Rig => ({
  saddle: num(f.cur.saddleHeight) ?? saddle, stem: num(f.cur.stemLength) ?? 100, angle: num(f.cur.stemAngle) ?? -6, spacers: num(f.cur.spacers) ?? 10,
  tilt: tiltNow(f) ?? 0, hood: hoodNow(f) ?? 0,
})

/** `item` is the change on screen; null when there is none (riding first, or all done). */
export function shopLook(f: Form, saddle: number, item: TuneItem | null, view: ShopView): ShopLook {
  const from = now(f, saddle)
  const to: Rig = { ...from }
  if (item?.key === 'saddle') { view = item.now === undefined ? 'height' : 'seat'; to.saddle = item.to }
  if (item?.key === 'tilt') { view = 'tilt'; to.tilt = item.to }
  if (item?.key === 'hoods') { view = 'hoods'; to.hood = item.to }
  if (item?.key === 'cockpit') {
    to.stem = item.to.stemLength
    to.angle = item.to.stemAngle
    to.spacers = item.to.spacers
    view = to.stem === from.stem && to.angle === from.angle ? 'spacers' : 'stem'
  }
  return lookAt(view, from, to)
}

/** How each position looks, for the picture only: the figures come later, from the engine. */
const POSE: Record<NonNullable<Form['goal']>, Pick<Rig, 'stem' | 'angle' | 'spacers'>> = {
  comfort: { stem: 80, angle: 6, spacers: 30 }, endurance: { stem: 90, angle: -6, spacers: 20 }, race: { stem: 110, angle: -6, spacers: 5 }, aero: { stem: 120, angle: -17, spacers: 0 },
}

/** The picture behind a question: the part it is about, set the way the answers so far say. */
export function askLook(step: 'home' | 'body' | 'ride' | 'bike' | 'now' | 'size', f: Form, focus: string): ShopLook {
  const inseam = num(f.v.inseam) ?? 0
  const saddle = inseam > 600 && inseam < 1100 ? saddleHeight(inseam) : 735
  if (step === 'now') {
    const view = ({ stemLength: 'stem', stemAngle: 'angle', spacers: 'spacers', saddleTilt: 'tilt', hoodTurn: 'hoods' } as Record<string, ShopView>)[focus] ?? 'height'
    return lookAt(view, now(f, saddle))
  }
  const rig: Rig = { saddle, tilt: 0, hood: 0, ...(f.goal ? POSE[f.goal] : { stem: 100, angle: -6, spacers: 10 }) }
  if (step === 'ride' && f.goal && f.flex !== null) rig.spacers += (2 - f.flex) * 5
  return lookAt(step === 'home' ? 'hero' : step === 'body' ? (focus === 'inseam' ? 'height' : 'side') : step === 'ride' ? 'drop' : step === 'bike' ? 'frame' : 'whole', rig)
}
