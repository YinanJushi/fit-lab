// What a typed number can be at all. Outside these the figure is a slip (wrong unit, a digit missing, the
// wrong thing measured), so the rider is asked again instead of getting a sum based on it.
// Rare but possible values are only questioned. Reasons and grades: RESEARCH.md, "Limits on typed numbers".
import { BODY_RATIO, type BodyKey } from './proportions'

export type Limit = readonly [number, number]
export const within = (n: number, [lo, hi]: Limit) => n >= lo && n <= hi

/** Parts on the bike, mm (stem angle in °): a little wider than what is sold for drop-bar bikes. S */
export const PART_LIMITS = {
  stemLength: [30, 150], stemAngle: [-45, 45], spacers: [0, 80], crankLength: [140, 190], barReach: [50, 120],
  saddleBack: [-60, 200], ball: [-30, 40],
} as const satisfies Record<string, Limit>

/** Frame geometry: the limits the bike database is checked with. */
export const FRAME_LIMITS = { stack: [400, 800], reach: [300, 520], hta: [65, 78], sta: [68, 80] } as const satisfies Record<string, Limit>

/** Stature the app works for, mm (checkHeight uses the same). */
export const HEIGHT_LIMIT: Limit = [1300, 2150]

/** Body measurements: 10 % beyond the range that holds 99 % of 6,068 people (BODY_RATIO, A). The 10 % is S. */
export function bodyLimit(k: BodyKey, height: number): Limit {
  const [lo, hi] = BODY_RATIO[k]
  return [lo * 0.9 * height, hi * 1.1 * height]
}

/**
 * Saddle heights a rider can pedal at, as a share of the calculated height. With thigh and shank at 0.245 and
 * 0.246 of stature, 1.04 is a straight leg at the bottom of the stroke and 1.08 also needs a pointed foot;
 * at 0.75 the knee is still bent about 80° there. Geometry; the margins are S.
 */
export const SADDLE_SHARE: Limit = [0.75, 1.08]
/** Further than this from the range: either number may be wrong, so both are to be measured again first (mm). S */
export const SADDLE_FAR = 30

/** The same figure read in centimetres, inches or tenths of a millimetre, when that would make sense. */
export function unitFix(n: number, limit: Limit): number | null {
  const mm = [n * 10, n * 25.4, n / 10].find((v) => within(v, limit))
  return mm === undefined ? null : Math.round(mm)
}

export type SaddleDoubt =
  /** only makes sense in another unit */
  | { kind: 'unit'; mm: number }
  /** nobody of this build can ride it */
  | { kind: 'no' }
  /** possible, but far off: `off` mm from the nearest end of the range (+ = too high) */
  | { kind: 'far'; off: number }

export function saddleDoubt(now: number, target: number, band: Limit): SaddleDoubt | null {
  const can: Limit = [SADDLE_SHARE[0] * target, SADDLE_SHARE[1] * target]
  if (!within(now, can)) {
    const mm = unitFix(now, can)
    return mm === null ? { kind: 'no' } : { kind: 'unit', mm }
  }
  const off = Math.round(now < band[0] ? now - band[0] : now > band[1] ? now - band[1] : 0)
  return Math.abs(off) > SADDLE_FAR ? { kind: 'far', off } : null
}

/** Difference between the legs, mm: it only opens a note, so the limit just catches slips. S */
export const LEG_DIFF_LIMIT: Limit = [0, 80]
