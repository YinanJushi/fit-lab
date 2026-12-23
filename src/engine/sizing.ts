// The rider a frame size is picked and judged for: the body as it is, with what is hard to measure or cheap to
// make up for on the bike counted less. One place, so the size table and the fit never contradict each other.
import { estimateBody } from './proportions'
import type { FitInput } from './types'

/**
 * Between "touches the ankles" and "touches the toes". How low the bars go is set with stem and spacers; counted
 * in the size, the flexibility question alone moved the same rider by up to three sizes. S (backtest.test.ts)
 */
const AVERAGE_FLEX = 1.5
/** Torso and arm count half, the other half is the average for this height and leg length: a slip of the tape
 *  between two bony points is as big as the step between two sizes. S (backtest.test.ts) */
const OWN_SHARE = 0.5

/** Comfort sits on the endurance rider's frame; the parts bring the bars up. */
export function sizedRider<T extends Omit<FitInput, 'frame'>>(rider: T): T {
  // hands copied from a bike that fits need no body
  if (rider.handsTarget) return rider
  const b = rider.body, own = (k: 'torso' | 'arm') => estimateBody(k, b.height, b.inseam) * (1 - OWN_SHARE) + b[k] * OWN_SHARE
  return { ...rider, goal: rider.goal === 'comfort' ? 'endurance' : rider.goal, body: { ...b, flexibility: AVERAGE_FLEX, torso: own('torso'), arm: own('arm') } }
}

/**
 * How much longer or shorter an everyday stem is for this rider than for one of 175 cm. Makers fit longer
 * stems to bigger sizes: 80 mm at 162 cm to 120 mm at 190 cm on Giant's Defy and TCR charts, 1.4 mm per cm.
 * One length for everyone sent short riders to frames too small and tall ones too large. B, slope read off the charts
 */
export const stemForHeight = (height: number) => Math.max(-25, Math.min(25, 0.14 * (height - 1750)))
