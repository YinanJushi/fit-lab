import { BALL_TO_HEEL, HAMLEY_FACTOR, LEMOND_FACTOR, NOSE_SETBACK, NOSE_SETBACK_SD, RAIL_RANGE, REFERENCE_CRANK, SADDLE_LENGTHS, SEATPOST_SETBACKS, SETBACK_MODEL } from './constants'
import type { BodyData, Point } from './types'

const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

/**
 * Saddle height to start from: the lower of the two formulas. They cross at an inseam of about 83 cm and
 * agree around it; below it Hamley, which allows for the crank, suits short legs better, above it the
 * 0.88 × inseam method suits long ones (Millour et al. 2021, 26 riders in three inseam groups). A
 */
export function saddleHeight(inseam: number, crankLength: number = REFERENCE_CRANK): number {
  return Math.min(saddleHeightLemond(inseam, crankLength), saddleHeightHamley(inseam, crankLength))
}

/** LeMond height with 1 mm per 1 mm crank correction (shorter crank -> higher saddle). */
export function saddleHeightLemond(inseam: number, crankLength: number = REFERENCE_CRANK): number {
  return LEMOND_FACTOR * inseam + (REFERENCE_CRANK - crankLength)
}

/** Hamley 109 %, converted from pedal spindle to BB centre by subtracting the crank. */
export function saddleHeightHamley(inseam: number, crankLength: number = REFERENCE_CRANK): number {
  return HAMLEY_FACTOR * inseam - crankLength
}

/** Saddle point at height H along an angle `sta` from the BB. */
export function saddlePoint(height: number, staDeg: number): Point {
  return { x: -height * Math.cos(rad(staDeg)), y: height * Math.sin(rad(staDeg)) }
}

/** How far behind the BB the saddle centre sits (mm) in each of the two groups of riders measured on the position they chose. */
export function measuredSetbacks(body: Pick<BodyData, 'height' | 'inseam'>, height: number, crank: number): [number, number] {
  const m = SETBACK_MODEL
  const toPedal = 10 * m.constant + m.height * body.height + m.saddle * (height + crank) + m.inseam * body.inseam + m.foot * BALL_TO_HEEL * body.height
  return [toPedal - crank, NOSE_SETBACK * height + SADDLE_LENGTHS.regular / 2]
}

/**
 * Effective seat angle to start from: halfway between the two measured groups. Knee over
 * pedal spindle (KOPS) was used before: no study validates it, and it sent riders with long legs up to
 * 10 cm too far forward. A for both figures, S for taking the middle.
 */
export function startSta(body: Pick<BodyData, 'height' | 'inseam'>, height: number, crank: number): number {
  const [a, b] = measuredSetbacks(body, height, crank)
  return Math.round(10 * deg(Math.acos((a + b) / 2 / height))) / 10
}

/**
 * The same angle, moved to the end of the rails when it lies just past them. Riders of one build differ by
 * 2.3 % of saddle height (1 SD) in where they sit, so a place that close is as good and needs no new post. S
 */
export function reachableSta(height: number, sta: number, frameSta: number, ownPost?: number): number {
  const { railOffset, setback } = saddlePosition(height, sta, frameSta, ownPost)
  const past = Math.abs(railOffset) - RAIL_RANGE
  if (past <= 0 || past > NOSE_SETBACK_SD * height) return sta
  const x = saddlePoint(height, frameSta).x - (setback - Math.sign(railOffset) * past)
  return deg(Math.acos(-x / height))
}

export interface SaddlePosition {
  point: Point // target saddle point
  /** rearward shift needed vs. the frame's seat-tube line (negative = forward) */
  setback: number
  seatpostSetback: number
  railOffset: number
  railOutOfRange: boolean
  seatpostOwn: boolean
  seatpostSuggested: number | null
  /** rail figure once the suggested post is fitted (null when none is suggested) */
  railWithSuggested: number | null
}

/**
 * Where the saddle goes on its rails. With the rider's own post the rail figure is for that post
 * (setback = post + rail); without it, the post that leaves the least rail adjustment is picked.
 */
export function saddlePosition(height: number, targetSta: number, frameSta: number, ownPost?: number): SaddlePosition {
  const target = saddlePoint(height, targetSta)
  const onFrame = saddlePoint(height, frameSta)
  const setback = onFrame.x - target.x // moving back = more negative x
  // choose the post whose remainder leaves the smallest rail adjustment
  let best = SEATPOST_SETBACKS[0]
  for (const post of SEATPOST_SETBACKS) {
    if (Math.abs(setback - post) < Math.abs(setback - best)) best = post
  }
  const post = ownPost ?? best
  const rail = setback - post
  const out = Math.abs(rail) > RAIL_RANGE + 1e-6
  // suggest another post only when it actually brings the rail within range
  const swap = ownPost !== undefined && out && best !== ownPost && Math.abs(setback - best) <= RAIL_RANGE ? best : null
  return {
    point: target,
    setback,
    seatpostSetback: post,
    railOffset: rail,
    railOutOfRange: out,
    seatpostOwn: ownPost !== undefined,
    seatpostSuggested: swap,
    railWithSuggested: swap === null ? null : setback - swap,
  }
}
