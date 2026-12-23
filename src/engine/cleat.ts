// Where the pedal meets the shoe, for riders who clip in. Shoe size only says how far the joint of the big toe
// should sit ahead of the pedal's axle; the rider still has to feel for that joint, since feet of one size differ.
// Sources and grades: RESEARCH.md, "Cleats".
import type { FitInput } from './types'

type Range = [number, number]
/** EU sizes from – to, and mm the joint sits ahead of the axle. B (Hogg 2014, one experienced fitter: a starting point for road riders). */
export const CLEAT_TABLE: { sizes: Range; ahead: Range }[] = [
  { sizes: [36, 38], ahead: [7, 9] },
  { sizes: [39, 41], ahead: [8, 10] },
  { sizes: [42, 43], ahead: [9, 11] },
  { sizes: [44, 45], ahead: [10, 12] },
  { sizes: [46, 47], ahead: [11, 14] },
  { sizes: [48, 50], ahead: [12, 16] },
]
export const CLEAT_SOURCE = 'https://bicyclingaustralia.com.au/news/sitting-pretty-diy-bike-fit-part-3-cleat-position/'

/** The table's row for a shoe. Size not known: from its smallest figure to its largest. */
export const cleatBand = (shoe?: number): Range =>
  CLEAT_TABLE.find(({ sizes: [lo, hi] }) => shoe !== undefined && shoe >= lo && shoe <= hi)?.ahead
  ?? [CLEAT_TABLE[0].ahead[0], CLEAT_TABLE[CLEAT_TABLE.length - 1].ahead[1]]

export interface CleatCheck { now?: number; band: Range; keep: boolean; /** mm the cleat goes back on the shoe (minus = forward) */ by: number }

/** Null: rides without cleats, or has not been asked. */
export function cleatCheck(input: FitInput): CleatCheck | null {
  const c = input.current
  if (!c?.clip) return null
  const band = cleatBand(c.shoe), now = c.ball
  // a cleat further back puts the foot, and the joint with it, further ahead of the axle
  const by = now === undefined ? 0 : Math.round(now < band[0] ? band[0] - now : now > band[1] ? band[1] - now : 0)
  return { now, band, keep: now !== undefined && by === 0, by }
}

/**
 * How much lower the saddle goes for each mm the cleat goes back, to leave the leg as straight as it was. At the
 * bottom of the stroke the foot moves along its own sole, partly in the direction of the leg: 0.28 with the foot
 * level, 0.59 with the toe 20° down (seat angle 73.5°). Geometry; taking the middle is S.
 */
export const SADDLE_PER_CLEAT = 0.44
/** A smaller change than this is not worth a step of its own, mm. S */
export const SADDLE_WORTH = 3
