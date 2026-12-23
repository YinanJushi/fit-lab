// Rank every size of a bike (and many bikes) against one rider. The rider's target hand
// position does not depend on the frame, so it is computed once and only the cockpit
// solver runs per size.
import { DEFAULT_BAR_REACH, MISMATCH_ERROR, PREFERRED_MAX_ANGLE } from './constants'
import { classifyMismatch, cockpitPenalty, handPosition, solveCockpit } from './cockpit'
import { computeFit } from './fit'
import { PROFILES } from './profiles'
import type { CockpitParams, FitInput, FrameGeometry, FrameMismatch, Point } from './types'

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
  /** a usable size that scores within CLOSE_SCORE of the best one: either would do */
  close?: boolean
}

export type LabelledFrame = FrameGeometry & { label: string }
export type RiderInput = Omit<FitInput, 'frame'>

/**
 * Where the hands are on a bike the rider already rides comfortably: that frame with its stem,
 * stem angle and spacers. Copying this point to a new frame is how fitters size a bike for a rider
 * with a known good position (Retül / Guru "fit coordinates"; see RESEARCH.md); it needs no body model.
 */
export function referenceHands(frame: FrameGeometry, cockpit: CockpitParams, barReach = DEFAULT_BAR_REACH): Point {
  const h = handPosition(frame, cockpit, barReach)
  return { x: Math.round(h.x), y: Math.round(h.y) }
}

/** Hands the rider wants, from the same maths computeFit uses (a reference bike's, when given). */
export function targetHands(rider: RiderInput, anyFrame: FrameGeometry): Point {
  return computeFit({ ...rider, frame: anyFrame }).geometry.targetHands
}

/**
 * The rider a frame size is picked for. A size follows the body; how high the bars sit is set with stem and
 * spacers. Ranking a comfort position by its bar height sent average riders two sizes up, so comfort
 * takes the endurance rider's size and gets its height from the parts. S
 */
const sized = (rider: RiderInput): RiderInput => (rider.goal === 'comfort' && !rider.handsTarget ? { ...rider, goal: 'endurance' } : rider)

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
    penalty, offCentre: offCentre(sol, PROFILES[rider.goal], rider.body.height), stemLength: sol.stemLength, stemAngle: sol.stemAngle, spacers: sol.spacers, verdict, mismatch,
  }
}

/** Above this many mm-equivalents of unusual cockpit a size is only a "stretch". S */
const GOOD_PENALTY = 20
/** Solver misses below this are grid noise (10 mm stem steps, 5 mm spacers), not a worse fit. */
const ERROR_NOISE = 5

/**
 * How much longer or shorter an everyday stem is for this rider than for one of 175 cm. Makers fit longer
 * stems to bigger sizes: 80 mm at 162 cm to 120 mm at 190 cm on Giant's Defy and TCR charts, 1.4 mm per cm.
 * One length for everyone sent short riders to frames too small and tall ones too large. B, slope read off the charts
 */
const stemForHeight = (height: number) => Math.max(-25, Math.min(25, 0.14 * (height - 1750)))

/**
 * How unusual the cockpit this size needs is, measured from the middle of the goal's everyday
 * range, in mm-equivalents. Fitters size the frame by reach (the stem) and set the bar height with
 * spacers and stem angle, which are cheap to change, so stem length counts fully, spacers a quarter
 * and stem angle half a point per degree beyond ±6°. Neighbouring sizes differ by ~5 mm of reach but
 * ~15–20 mm of stack, so scoring stack like reach (as before) let bar height alone pick the size. S
 */
function offCentre(p: { stemLength: number; stemAngle: number; spacers: number }, prefs: (typeof PROFILES)[keyof typeof PROFILES], height: number): number {
  const mid = (r: [number, number]) => (r[0] + r[1]) / 2
  return Math.abs(p.stemLength - mid(prefs.preferredStem) - stemForHeight(height))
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

/**
 * A usable size within this score of the best is called equally good: one 10 mm stem step. Sizes
 * this close differ by less than a stem swap, so the choice is the rider's (flexibility, taste). S
 */
export const CLOSE_SCORE = 10

/** Rate each size; the lowest-score usable one is marked `best`, near-equal others `close`. Order follows the input. */
export function evaluateSizes(frames: LabelledFrame[], who: RiderInput): SizeRow[] {
  if (frames.length === 0) return []
  const rider = sized(who)
  const target = targetHands(rider, frames[0])
  const rows = frames.map((f) => rate(target, f, rider))
  const ok = rows.filter(usable)
  if (ok.length > 0) {
    const best = ok.reduce((a, b) => (better(b, a) ? b : a))
    best.verdict = 'best'
    // only a size that works with an everyday cockpit (no steep stem) counts as an equal choice
    for (const r of ok) {
      if (r !== best && r.verdict === 'good' && Math.abs(r.stemAngle) <= PREFERRED_MAX_ANGLE && score(r) - score(best) < CLOSE_SCORE) r.close = true
    }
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
  who: RiderInput,
  limit = 30,
): BikeMatch<B>[] {
  const rider = sized(who)
  const out: BikeMatch<B>[] = []
  for (const bike of bikes) {
    if (bike.sizes.length === 0) continue
    // the seat angle moves the hands a few mm, so each bike gets its own target, as on its size page
    const target = targetHands(rider, bike.sizes[0])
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

/**
 * Self-measurement error assumed per field, mm. Inseam: 1 cm, the same allowance the saddle range
 * already uses. Torso and arm run from bony landmarks (trochanter, acromion) that untrained people
 * find hard to locate, so twice that. Our judgement, not a measured error. S
 */
export const MEASURE_ERROR = { inseam: 10, torso: 20, arm: 20 } as const

export type StabilityKey = keyof typeof MEASURE_ERROR | 'flexibility'

export interface SizeFlip {
  key: StabilityKey
  /** signed change tried: mm, or flexibility steps */
  delta: number
  /** best size with that change, null when no size is usable */
  size: string | null
}

/**
 * Would the pick change within ordinary measuring error? Re-runs the ranking with each body field
 * moved by its error either way, and flexibility one step either way, and lists every change of
 * best size. Empty when the pick holds, or when the hands come from a reference bike (no body model).
 */
export function sizeFlips(frames: LabelledFrame[], rider: RiderInput): SizeFlip[] {
  if (frames.length === 0 || rider.handsTarget !== undefined) return []
  const bestOf = (r: RiderInput) => evaluateSizes(frames, r).find((x) => x.verdict === 'best')?.label ?? null
  const base = bestOf(rider)
  const out: SizeFlip[] = []
  for (const key of Object.keys(MEASURE_ERROR) as (keyof typeof MEASURE_ERROR)[]) {
    for (const sign of [1, -1]) {
      const delta = sign * MEASURE_ERROR[key]
      const size = bestOf({ ...rider, body: { ...rider.body, [key]: rider.body[key] + delta } })
      if (size !== base) out.push({ key, delta, size })
    }
  }
  for (const sign of [1, -1]) {
    const f = rider.body.flexibility + sign
    if (f < 0 || f > 3) continue
    const size = bestOf({ ...rider, body: { ...rider.body, flexibility: f as 0 | 1 | 2 | 3 } })
    if (size !== base) out.push({ key: 'flexibility', delta: sign, size })
  }
  return out
}
