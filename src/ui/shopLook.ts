// What the 3D workshop shows behind each screen: where the camera goes and how the parts stand.
import { cleatBand } from '../engine/cleat'
import { PROFILES } from '../engine/profiles'
import { saddleHeight } from '../engine/saddle'
import { TAPE_MEAN } from '../engine/constants'
import { estimateBody, type EstimatedKey } from '../engine/proportions'
import { num, type Form } from './form'
import { riderBody, type RiderBody } from './riderPose'
import { hoodNow, tiltNow, type TuneItem } from './tune'

/** the parts that can move: lengths in mm, angles in degrees (tilt: nose down, hood: turned in; fore: mm back along the rails; ball: mm the big toe's joint is ahead of the pedal's axle) */
export interface Rig { saddle: number; stem: number; angle: number; spacers: number; tilt: number; hood: number; fore: number; ball: number }
export type ShopView = 'ride' | 'hero' | 'whole' | 'side' | 'drop' | 'frame' | 'height' | 'seat' | 'tilt' | 'stem' | 'angle' | 'spacers' | 'hoods' | 'fore' | 'nose' | 'cleat'
/** the part whose bolt the key undoes */
export type ShopTool = Exclude<TuneItem['key'], 'care' | 'cleat'>
export interface ShopLook {
  /** the shoe's cleat is to be seen */
  cleat?: boolean
  view: ShopView; from: Rig; to: Rig
  /** someone is riding: their bones, sized for the pictured bike */
  rider?: RiderBody
  /** show how the change is made: key, bolt, part */
  tool?: ShopTool
}

/** What the pictured bike can show; its frame is one fixed size, the rider's is not. */
const RANGE: Record<keyof Rig, [number, number]> = { saddle: [660, 815], stem: [70, 140], angle: [-17, 17], spacers: [0, 40], tilt: [-12, 12], hood: [-15, 15], fore: [-15, 15], ball: [-30, 40] }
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

/** The rider's bones for the picture; figures not given yet are an average body's. `d`: how far the picture's saddle is moved into range. */
function riderOf(f: Form, saddle: number, d: number): RiderBody {
  const ok = (x: number | null, lo: number, hi: number, or: number) => (x !== null && x >= lo && x <= hi ? x : or)
  const height = ok(num(f.v.height), 1400, 2100, 1750)
  const inseam = ok(num(f.v.inseam), 600, 1100, Math.round(TAPE_MEAN.inseam * height))
  const part = (k: EstimatedKey, lo: number, hi: number) => ok(num(f.v[k]), lo, hi, estimateBody(k, height, inseam))
  return riderBody({ height, inseam, torso: part('torso', 350, 800), arm: part('arm', 450, 950), shoulderWidth: 400, flexibility: 1 }, saddle + d)
}
/** The same look with the rider on the bike, pedalling. `saddle`: the height calculated for them. */
export function ridden(look: ShopLook, f: Form, saddle: number, real: number): ShopLook {
  return { view: 'ride', from: look.from, to: look.to, rider: riderOf(f, saddle, look.to.saddle - real) }
}

const now = (f: Form, saddle: number): Rig => ({
  saddle: num(f.cur.saddleHeight) ?? saddle, stem: num(f.cur.stemLength) ?? 100, angle: num(f.cur.stemAngle) ?? -6, spacers: num(f.cur.spacers) ?? 10,
  tilt: tiltNow(f) ?? 0, hood: hoodNow(f) ?? 0, fore: 0, ball: 0,
})

/** `item` is the change on screen; null when there is none (riding first, or all done). */
export function shopLook(f: Form, saddle: number, item: TuneItem | null, view: ShopView, riding = false): ShopLook {
  const from = now(f, saddle)
  const to: Rig = { ...from }
  if (item?.key === 'saddle') { view = item.now === undefined ? 'height' : 'seat'; to.saddle = item.to }
  // the pictured saddle starts in the middle of its rails: only how far it moves is the rider's
  if (item?.key === 'fore') { view = item.by ? 'fore' : 'nose'; to.fore = item.by }
  if (item?.key === 'cleat') { view = 'cleat'; from.ball = item.now ?? 0; to.ball = item.to ?? (item.band[0] + item.band[1]) / 2 }
  if (item?.key === 'tilt') { view = 'tilt'; to.tilt = item.to }
  if (item?.key === 'hoods') { view = 'hoods'; to.hood = item.to }
  if (item?.key === 'cockpit') {
    to.stem = item.to.stemLength
    to.angle = item.to.stemAngle
    to.spacers = item.to.spacers
    view = to.stem === from.stem && to.angle === from.angle ? 'spacers' : 'stem'
  }
  const look = lookAt(view, from, to)
  if (item?.key === 'cleat') return { ...look, cleat: true, rider: riderOf(f, saddle, look.to.saddle - to.saddle) }
  if (riding) return ridden(look, f, saddle, to.saddle)
  return item && item.key !== 'care' && KEYS.some((k) => from[k] !== to[k]) ? { ...look, tool: item.key } : look
}

/** How each position looks, for the picture only: the figures come later, from the engine. */
const POSE: Record<NonNullable<Form['goal']>, Pick<Rig, 'stem' | 'angle' | 'spacers'>> = {
  comfort: { stem: 80, angle: 6, spacers: 30 }, endurance: { stem: 90, angle: -6, spacers: 20 }, race: { stem: 110, angle: -6, spacers: 5 }, aero: { stem: 120, angle: -17, spacers: 0 },
}

/** The picture behind a question: the part it is about, set the way the answers so far say. */
export function askLook(step: 'home' | 'ache' | 'feet' | 'body' | 'ride' | 'bike' | 'now' | 'size', f: Form, focus: string): ShopLook {
  const inseam = num(f.v.inseam) ?? 0
  const saddle = inseam > 600 && inseam < 1100 ? saddleHeight(inseam) : 735
  if (step === 'now') {
    const view = ({ stemLength: 'stem', stemAngle: 'angle', spacers: 'spacers', saddleTilt: 'tilt', hoodTurn: 'hoods', saddleBack: 'nose' } as Record<string, ShopView>)[focus] ?? 'height'
    return lookAt(view, now(f, saddle))
  }
  const rig: Rig = { saddle, tilt: 0, hood: 0, fore: 0, ball: 0, ...(f.goal ? POSE[f.goal] : { stem: 100, angle: -6, spacers: 10 }) }
  if (step === 'feet') {
    // the shoe slides to where it is now, or to where its size wants it
    const now = num(f.cur.ball ?? ''), band = f.clip && f.shoe !== undefined ? cleatBand(num(f.shoe) ?? undefined) : null
    rig.ball = f.clip && now !== null ? now : band ? (band[0] + band[1]) / 2 : 0
    const look = lookAt('cleat', rig)
    return { ...look, cleat: f.clip === true, rider: riderOf(f, saddle, look.to.saddle - saddle) }
  }
  if (step === 'ride' && f.goal && f.flex !== null) rig.spacers += (2 - f.flex) * 5
  if (step === 'ride' || step === 'ache') {
    const look = ridden(lookAt('ride', rig), f, saddle, saddle)
    if (f.goal) { const [lo, hi] = PROFILES[f.goal].torsoAngle; look.rider!.lean = (lo + hi) / 2 }
    return look
  }
  return lookAt(step === 'home' ? 'hero' : step === 'body' ? (focus === 'inseam' ? 'height' : 'side') : step === 'bike' ? 'frame' : 'whole', rig)
}
