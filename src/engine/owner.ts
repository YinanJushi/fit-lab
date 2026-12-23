// For riders adjusting a bike they already ride. Their current set-up is a position they have
// actually ridden, so it is the starting point: the body model only says whether it is clearly off.
// "Clearly" means outside what the model gives across ordinary measuring error (MEASURE_ERROR and
// one flexibility step); inside that band the honest advice is to keep what they have.
import { FORMULA_AGREE, LEMOND_FACTOR, NOSE_SETBACK_SD, REFERENCE_CRANK, SADDLE_LENGTHS, MAX_BAR_RISE, SADDLE_STEP, WORTH, SPACER_MAX, SPACER_STACKS, STEEP, STEM_ANGLES, STEM_LENGTHS, STEM_MAX, STEM_MIN, DEFAULT_BAR_REACH } from './constants'
import { handPosition, stemClampPoint } from './cockpit'
import { computeFit, handZone, wantedHands } from './fit'
import { measuredSetbacks, saddleHeight } from './saddle'
import { MEASURE_ERROR } from './sizes'
import { conflicting, type Symptom } from './symptoms'
import type { BodyData, CockpitParams, FitInput, FitResult, Point } from './types'

/** Below this the solver's 10 mm stem / 5 mm spacer grid cannot tell positions apart. S */
export const BAND_TOLERANCE = 5

export type Range = [number, number]

export interface SaddleCheck {
  now: number
  /** the two formulas, widened by a 1 cm inseam error (as the result's saddle range) */
  band: Range
  keep: boolean
  /** signed mm to the nearest edge of the band (0 when inside) */
  off: number
  /** first change to make: at most SADDLE_STEP, signed */
  step: number
}

export interface CockpitCheck {
  nowHands: Point
  /** where the model puts the hands across measuring error */
  band: { x: Range; y: Range }
  keep: boolean
  /** signed mm outside the band, per axis (+ = current hands are further forward / higher) */
  off: Point
  /** smallest change of parts that brings the hands into the band; null when keep */
  change: CockpitParams | null
  /** ordinary parts get less than half way: more likely a model or frame issue, so leave it */
  extreme: boolean
  /** the change gets more than half way, not all the way */
  partial: boolean
}

/** The body moved by each measuring error, and flexibility one step either way. */
function variants(body: BodyData): BodyData[] {
  const out: BodyData[] = [body]
  for (const k of Object.keys(MEASURE_ERROR) as (keyof typeof MEASURE_ERROR)[]) {
    for (const s of [1, -1]) out.push({ ...body, [k]: body[k] + s * MEASURE_ERROR[k] })
  }
  for (const s of [1, -1]) {
    const f = body.flexibility + s
    if (f >= 0 && f <= 3) out.push({ ...body, flexibility: f as BodyData['flexibility'] })
  }
  return out
}

const span = (v: number[]): Range => [Math.min(...v), Math.max(...v)]
const outside = (v: number, [lo, hi]: Range, tol = 0) => (v < lo - tol ? v - (lo - tol) : v > hi + tol ? v - (hi + tol) : 0)

/** A slip of the tape is not a fault of the bike. */
const worth = (off: number) => (Math.abs(off) < WORTH ? 0 : Math.round(off))

/** From the recommended height to the other formula, but no more than FORMULA_AGREE above it (for short and
 *  long legs the higher one runs too high, Millour 2021), widened by a 1 cm inseam error (about 9 mm). */
export function saddleBand(r: Pick<FitResult, 'saddleFormulas'>): Range {
  const spread = LEMOND_FACTOR * 10
  const lo = Math.min(...r.saddleFormulas)
  return [lo - spread, Math.min(Math.max(...r.saddleFormulas), lo + FORMULA_AGREE) + spread]
}

export function saddleCheck(input: FitInput): SaddleCheck | null {
  const now = input.current?.saddleHeight
  if (now === undefined) return null
  const band = saddleBand(computeFit(input))
  const off = worth(outside(now, band))
  return {
    now,
    band: [Math.round(band[0]), Math.round(band[1])],
    keep: off === 0,
    off,
    step: off === 0 ? 0 : -Math.sign(off) * Math.min(SADDLE_STEP, Math.abs(off)),
  }
}

export interface ForeCheck {
  /** nose behind the crank's centre, mm; undefined = not measured */
  now?: number
  /** where to begin when it has never been set */
  start: number
  band: Range
  keep: boolean
  /** signed mm outside the band (+ = too far back) */
  off: number
}

/**
 * Saddle fore and aft: the middle of the two measured groups (A, see measuredSetbacks), where the picture and the
 * size table put it too, and one SD of how much riders of one build differ on both sides (NOSE_SETBACK_SD). The
 * two groups agree for tall riders and drift apart for short ones; a range from one to the other was 10 cm wide
 * at 160 cm and told nobody anything. Taking the middle is S.
 */
export function foreCheck(input: FitInput): ForeCheck {
  const c = input.current, crank = c?.crankLength ?? REFERENCE_CRANK, h = saddleHeight(input.body.inseam, c?.crankLength)
  const half = (c?.saddleLength ?? SADDLE_LENGTHS.regular) / 2, sd = NOSE_SETBACK_SD * h
  const [a, b] = measuredSetbacks(input.body, h, crank), mid = (a + b) / 2 - half
  const band: Range = [Math.round(mid - sd) + 0, Math.round(mid + sd) + 0] // + 0: never "-0"
  const now = c?.saddleBack
  const off = now === undefined ? 0 : worth(outside(now, band))
  return { now, start: Math.round(mid) + 0, band, keep: now !== undefined && off === 0, off }
}

/** Current cockpit as given, or null when stem, angle or spacers is missing. */
export function currentCockpit(input: FitInput): CockpitParams | null {
  const c = input.current
  if (c?.stemLength === undefined || c.stemAngle === undefined || c.spacers === undefined) return null
  return { stemLength: c.stemLength, stemAngle: c.stemAngle, spacers: c.spacers }
}

export function cockpitCheck(input: FitInput): CockpitCheck | null {
  const cur = currentCockpit(input)
  if (!cur || input.handsTarget) return null
  const barReach = input.current?.barReach ?? DEFAULT_BAR_REACH
  const nowHands = handPosition(input.frame, cur, barReach)
  const targets = variants(input.body).map((b) => wantedHands({ ...input, body: b }))
  const band = { x: span(targets.map((p) => p.x)), y: span(targets.map((p) => p.y)) }
  // riders of one build differ by this much, so a set-up inside it is as good as the model's
  const zone = handZone(input)!, tol = { x: Math.max(zone.x, BAND_TOLERANCE), y: Math.max(zone.y, BAND_TOLERANCE) }
  const beyond = (h: Point, less = 0): Point => ({ x: outside(h.x, band.x, tol.x - less), y: outside(h.y, band.y, tol.y - less) })
  const over = beyond(nowHands), off = { x: Math.round(over.x), y: Math.round(over.y) }
  const keep = off.x === 0 && off.y === 0
  if (keep) return { nowHands, band, keep, off, change: null, extreme: false, partial: false }
  // Into the band with the least work: spacers and flipping the stem are free, another length or angle is a
  // new stem. Only parts from the ordinary range. When the model itself asks for parts at their limits,
  // more likely the model or the frame is off than the set-up, so then nothing that has to be bought.
  const model = computeFit(input)
  const freeOnly = model.frameMismatch !== null || Math.abs(model.stemAngle) >= STEEP
  // a change goes a little way in, so the next look finds it inside
  const left = (h: Point) => { const o = beyond(h, BAND_TOLERANCE); return Math.hypot(o.x, o.y) }
  const before = left(nowHands)
  let best: { p: CockpitParams; err: number; cost: number } | null = null
  for (const stemLength of new Set([cur.stemLength, ...STEM_LENGTHS]))
    for (const stemAngle of new Set([cur.stemAngle, -cur.stemAngle, ...STEM_ANGLES]))
      for (const spacers of new Set([cur.spacers, ...SPACER_STACKS])) {
        const sameStem = stemLength === cur.stemLength && Math.abs(stemAngle) === Math.abs(cur.stemAngle)
        if (freeOnly && !sameStem) continue
        if (!sameStem && (Math.abs(stemAngle) >= STEEP || stemLength <= STEM_MIN || stemLength >= STEM_MAX)) continue
        if (spacers !== cur.spacers && spacers >= SPACER_MAX) continue
        const p = { stemLength, stemAngle, spacers }
        const h = handPosition(input.frame, p, barReach)
        const err = left(h)
        const flip = sameStem && stemAngle !== cur.stemAngle
        // a new stem keeps the old length or angle where it can, so the change stays easy to follow
        const cost = (sameStem ? (flip ? 0.4 : 0) : 1 + Math.abs(stemLength - cur.stemLength) / 50 + Math.abs(stemAngle - cur.stemAngle) / 30)
          + (spacers !== cur.spacers ? 0.2 : 0) + Math.abs(spacers - cur.spacers) / 25
        if (!best || err < best.err - 3 || (Math.abs(err - best.err) <= 3 && cost < best.cost)) best = { p, err, cost }
      }
  // short of the band but at least half way there is still worth doing
  const partial = best!.err > BAND_TOLERANCE
  const extreme = partial && best!.err > before / 2
  return { nowHands, band, keep, off, change: extreme ? null : best!.p, extreme, partial: partial && !extreme }
}

// ---- One concrete step for what the rider feels -----------------------------------------------

export type StepKind =
  | 'saddle_up' | 'saddle_down' // knee pain front / back, rocking hips
  | 'saddle_back' | 'saddle_fwd' // knee pain, but the saddle is already past the range that way
  | 'flip_stem' | 'spacers_up' // low back: bars higher
  | 'stem_shorter' // neck and shoulders: reach shorter
  | 'conflict' // symptoms pull the saddle opposite ways

export interface NextStep {
  symptom: Symptom
  kind: StepKind
  /** current and new value of the part changed (mm, or ° for the stem angle), when known */
  from?: number
  to?: number
  /** how far the bar centre moves (mm, + = forward / up), when the cockpit is known */
  bar?: Point
}

/** Which symptoms are handled first: the saddle (best evidence), then the bars. */
const ORDER: Symptom[] = ['knee_front', 'knee_back', 'hip_rock', 'low_back', 'neck_shoulder']

function barMove(input: FitInput, from: CockpitParams, to: CockpitParams): Point {
  const a = stemClampPoint(input.frame, from)
  const b = stemClampPoint(input.frame, to)
  return { x: Math.round(b.x - a.x), y: Math.round(b.y - a.y) }
}

/**
 * The first single change for the ticked symptoms, using the rider's current set-up for the numbers.
 * Rules are the first fix of each symptom in symptoms.ts (grade B); the effect on the bar is geometry.
 * Null when no ticked symptom has a numbered first step (cleats, saddle shape, gloves …).
 */
export function nextStep(picked: Symptom[], input: FitInput): NextStep | null {
  if (conflicting(picked)) return { symptom: 'knee_front', kind: 'conflict' }
  const symptom = ORDER.find((s) => picked.includes(s))
  if (!symptom) return null
  const saddle = input.current?.saddleHeight
  const cur = currentCockpit(input)
  if (symptom === 'knee_front' || symptom === 'knee_back' || symptom === 'hip_rock') {
    const up = symptom === 'knee_front'
    const off = saddleCheck(input)?.off ?? 0
    // already beyond the range on that side: more of the same would do harm, so the next fix on the list
    if (up ? off > 0 : off < 0) return symptom === 'hip_rock' ? null : { symptom, kind: up ? 'saddle_back' : 'saddle_fwd' }
    return { symptom, kind: up ? 'saddle_up' : 'saddle_down', from: saddle, to: saddle === undefined ? undefined : saddle + (up ? SADDLE_STEP : -SADDLE_STEP) }
  }
  const spacersUp = (): NextStep | null => {
    if (!cur) return { symptom, kind: 'spacers_up' }
    const to = { ...cur, spacers: Math.min(SPACER_MAX, cur.spacers + 10) }
    return to.spacers <= cur.spacers ? null : { symptom, kind: 'spacers_up', from: cur.spacers, to: to.spacers, bar: barMove(input, cur, to) }
  }
  const flip = (max: number): NextStep | null => {
    if (!cur || cur.stemAngle >= 0) return null
    const to = { ...cur, stemAngle: -cur.stemAngle }
    const bar = barMove(input, cur, to)
    return bar.y > max ? null : { symptom, kind: 'flip_stem', from: cur.stemAngle, to: to.stemAngle, bar }
  }
  // free and small first; a flip that lifts the bar a lot only when no spacer is left to move
  if (symptom === 'low_back') return flip(MAX_BAR_RISE) ?? spacersUp() ?? flip(Infinity)
  // neck_shoulder: a shorter stem, or higher bars when none shorter is sold
  if (!cur) return { symptom, kind: 'stem_shorter' }
  const to = { ...cur, stemLength: Math.max(STEM_MIN, cur.stemLength - 10) }
  if (to.stemLength >= cur.stemLength) return spacersUp() ?? flip(MAX_BAR_RISE)
  return { symptom, kind: 'stem_shorter', from: cur.stemLength, to: to.stemLength, bar: barMove(input, cur, to) }
}
