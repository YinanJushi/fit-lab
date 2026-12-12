import { HAMLEY_FACTOR, LEMOND_FACTOR, RAIL_RANGE, REFERENCE_CRANK, SEATPOST_SETBACKS } from './constants'
import { kneeFor, type Leg } from './body'
import type { Point } from './types'

const rad = (deg: number) => (deg * Math.PI) / 180

/** LeMond height with 1 mm per 1 mm crank correction (shorter crank -> higher saddle). */
export function saddleHeight(inseam: number, crankLength: number = REFERENCE_CRANK): number {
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

/**
 * KOPS (knee over pedal spindle): with the crank forward and level, find the effective
 * seat-tube angle that puts the knee straight above the pedal spindle. The hip joint is taken
 * at the saddle contact point. A starting reference only (no study validates KOPS).
 */
export function kopsSta(height: number, crank: number, leg: Leg): number {
  const pedal = { x: crank, y: 0 }
  let lo = 60
  let hi = 85
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    const knee = kneeFor(saddlePoint(height, mid), pedal, leg)
    // steeper angle -> hip forward -> knee forward
    if (knee.x > pedal.x) hi = mid
    else lo = mid
  }
  return Math.round(((lo + hi) / 2) * 10) / 10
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
  const out = Math.abs(rail) > RAIL_RANGE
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
