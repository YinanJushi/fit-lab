// Rank every size of a bike (and many bikes) against one rider. The rider's target hand
// position does not depend on the frame, so it is computed once and only the cockpit
// solver runs per size.
import { DEFAULT_BAR_REACH, MISMATCH_ERROR, PREFERRED_MAX_ANGLE } from './constants'
import { classifyMismatch, cockpitPenalty, solveCockpit } from './cockpit'
import { computeFit } from './fit'
import { PROFILES } from './profiles'
import type { FitInput, FrameGeometry, FrameMismatch, Point } from './types'

export type SizeVerdict = 'best' | 'good' | 'stretch' | 'too_small' | 'too_large'

export interface SizeRow {
  label: string
  stack: number
  reach: number
  error: number
  /** distance from an everyday cockpit (see cockpitPenalty) */
  penalty: number
  /** how unusual the needed cockpit is (stem full, spacers ¼, angle ½ per ° beyond 6); ranks the sizes */
  offCentre: number
  stemLength: number
  stemAngle: number
  spacers: number
  verdict: SizeVerdict
  mismatch: FrameMismatch
}

export type LabelledFrame = FrameGeometry & { label: string }
export type RiderInput = Omit<FitInput, 'frame'>

/** Hands the rider wants, from the same maths computeFit uses. */
export function targetHands(rider: RiderInput, anyFrame: FrameGeometry): Point {
  return computeFit({ ...rider, frame: anyFrame }).geometry.targetHands
}

function rate(target: Point, f: LabelledFrame, rider: RiderInput): SizeRow {
  const barReach = rider.current?.barReach ?? DEFAULT_BAR_REACH
  const sol = solveCockpit(target, f, barReach, undefined, PROFILES[rider.goal])
  const mismatch = classifyMismatch(sol)
  const penalty = cockpitPenalty(sol, PROFILES[rider.goal])
  let verdict: SizeVerdict
  if (sol.error > MISMATCH_ERROR) verdict = mismatch === 'too_small' ? 'too_small' : 'too_large'
  else verdict = mismatch === null && penalty <= GOOD_PENALTY ? 'good' : 'stretch'
  return {
    label: f.label, stack: f.stack, reach: f.reach, error: Math.round(sol.error * 10) / 10,
    penalty, offCentre: offCentre(sol, PROFILES[rider.goal]), stemLength: sol.stemLength, stemAngle: sol.stemAngle, spacers: sol.spacers, verdict, mismatch,
  }
}

/** Above this many mm-equivalents of unusual cockpit a size is only a "stretch". S */
const GOOD_PENALTY = 20
/** Solver misses below this are grid noise (10 mm stem steps, 5 mm spacers), not a worse fit. */
const ERROR_NOISE = 5

/**
 * How unusual the cockpit this size needs is, measured from the middle of the goal's everyday
 * range, in mm-equivalents. Fitters size the frame by reach (the stem) and set the bar height with
 * spacers and stem angle, which are cheap to change, so stem length counts fully, spacers a quarter
 * and stem angle half a point per degree beyond ±6°. Neighbouring sizes differ by ~5 mm of reach but
 * ~15–20 mm of stack, so scoring stack like reach (as before) let bar height alone pick the size. S
 */
function offCentre(p: { stemLength: number; stemAngle: number; spacers: number }, prefs: (typeof PROFILES)[keyof typeof PROFILES]): number {
  const mid = (r: [number, number]) => (r[0] + r[1]) / 2
  return Math.abs(p.stemLength - mid(prefs.preferredStem))
    + 0.25 * Math.abs(p.spacers - mid(prefs.preferredSpacers))
    + 0.5 * Math.max(0, Math.abs(p.stemAngle) - PREFERRED_MAX_ANGLE)
}

/**
 * Lower is better. Every usable size already puts the hands where they belong, so the solver's
 * residual only counts beyond grid noise; what decides is how close the frame is to one that needs
 * an everyday cockpit. A long frame with a 60 mm stem used to win on a 1 mm smaller residual.
 */
const score = (r: SizeRow) => 2 * Math.max(0, r.error - ERROR_NOISE) + r.offCentre + (r.verdict === 'stretch' ? 10 : 0)
/** Within half a stem step (stems come in 10 mm steps) the sizes are equal. */
const TIE = 2
/** Near-equal sizes go to the smaller frame: bars can be raised with spacers, a long frame cannot be shortened. */
const better = (a: SizeRow, b: SizeRow) => {
  const d = score(a) - score(b)
  return Math.abs(d) < TIE ? a.stack < b.stack : d < 0
}
const usable = (r: SizeRow) => r.verdict === 'good' || r.verdict === 'stretch'

/** Rate each size; the lowest-score usable one is marked `best`. Order follows the input. */
export function evaluateSizes(frames: LabelledFrame[], rider: RiderInput): SizeRow[] {
  if (frames.length === 0) return []
  const target = targetHands(rider, frames[0])
  const rows = frames.map((f) => rate(target, f, rider))
  const ok = rows.filter(usable)
  if (ok.length > 0) {
    const best = ok.reduce((a, b) => (better(b, a) ? b : a))
    best.verdict = 'best'
  }
  return rows
}

export interface BikeMatch<B> {
  bike: B
  size: SizeRow
}

/** Best size of each bike for this rider; bikes with no usable size are dropped. Best first. */
export function matchBikes<B extends { sizes: LabelledFrame[] }>(
  bikes: B[],
  rider: RiderInput,
  limit = 30,
): BikeMatch<B>[] {
  if (bikes.length === 0) return []
  const target = targetHands(rider, bikes[0].sizes[0])
  const out: BikeMatch<B>[] = []
  for (const bike of bikes) {
    let best: SizeRow | null = null
    for (const f of bike.sizes) {
      const row = rate(target, f, rider)
      if (usable(row) && (best === null || better(row, best))) best = row
    }
    if (best) {
      best.verdict = 'best'
      out.push({ bike, size: best })
    }
  }
  return out.sort((a, b) => score(a.size) - score(b.size)).slice(0, limit)
}
