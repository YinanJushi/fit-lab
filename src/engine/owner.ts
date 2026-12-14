// For riders adjusting a bike they already ride. Their current set-up is a position they have
// actually ridden, so it is the starting point: the body model only says whether it is clearly off.
// "Clearly" means outside what the model gives across ordinary measuring error (MEASURE_ERROR and
// one flexibility step); inside that band the honest advice is to keep what they have.
import { LEMOND_FACTOR, SADDLE_STEP, SPACER_MAX, SPACER_STACKS, STEM_ANGLES, STEM_LENGTHS, STEM_MAX, STEM_MIN, DEFAULT_BAR_REACH } from './constants'
import { handPosition, stemClampPoint } from './cockpit'
import { computeFit } from './fit'
import { MEASURE_ERROR } from './sizes'
import { conflicting, type Symptom } from './symptoms'
import type { BodyData, CockpitParams, FitInput, Point } from './types'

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
  /** that change needs parts at the edge of what is sold: more likely a model or frame issue */
  extreme: boolean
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
const clamp = (v: number, [lo, hi]: Range) => Math.min(hi, Math.max(lo, v))

export function saddleCheck(input: FitInput): SaddleCheck | null {
  const now = input.current?.saddleHeight
  if (now === undefined) return null
  const r = computeFit(input)
  const spread = LEMOND_FACTOR * 10
  const band: Range = [Math.min(r.saddleHeight, r.saddleHeightHamley) - spread, Math.max(r.saddleHeight, r.saddleHeightHamley) + spread]
  const off = Math.round(outside(now, band))
  return {
    now,
    band: [Math.round(band[0]), Math.round(band[1])],
    keep: off === 0,
    off,
    step: off === 0 ? 0 : -Math.sign(off) * Math.min(SADDLE_STEP, Math.abs(off)),
  }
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
  const targets = variants(input.body).map((b) => computeFit({ ...input, body: b }).geometry.targetHands)
  const band = { x: span(targets.map((p) => p.x)), y: span(targets.map((p) => p.y)) }
  const off = { x: Math.round(outside(nowHands.x, band.x, BAND_TOLERANCE)), y: Math.round(outside(nowHands.y, band.y, BAND_TOLERANCE)) }
  const keep = off.x === 0 && off.y === 0
  if (keep) return { nowHands, band, keep, off, change: null, extreme: false }
  // the nearest point of the band, reached with as few part changes as possible
  const goal = { x: clamp(nowHands.x, band.x), y: clamp(nowHands.y, band.y) }
  let best: { p: CockpitParams; err: number; cost: number } | null = null
  for (const stemLength of STEM_LENGTHS)
    for (const stemAngle of STEM_ANGLES)
      for (const spacers of SPACER_STACKS) {
        const p = { stemLength, stemAngle, spacers }
        const h = handPosition(input.frame, p, barReach)
        const err = Math.hypot(h.x - goal.x, h.y - goal.y)
        // a new stem costs most, flipping or swapping its angle next, moving spacers least
        // parts at the edge of what is sold count against a choice
        const edge = Math.abs(stemAngle) >= 17 || stemLength <= STEM_MIN || stemLength >= STEM_MAX || spacers >= SPACER_MAX
        const cost = (stemLength !== cur.stemLength ? 1 : 0) + (stemAngle !== cur.stemAngle ? 0.6 : 0) + Math.abs(spacers - cur.spacers) / 25 + (edge ? 1.5 : 0)
        if (!best || err < best.err - 3 || (Math.abs(err - best.err) <= 3 && cost < best.cost)) best = { p, err, cost }
      }
  const change = best!.p
  const extreme = Math.abs(change.stemAngle) >= 17 || change.stemLength <= STEM_MIN || change.stemLength >= STEM_MAX || change.spacers >= SPACER_MAX
  return { nowHands, band, keep, off, change, extreme }
}

// ---- One concrete step for what the rider feels -----------------------------------------------

export type StepKind =
  | 'saddle_up' | 'saddle_down' // knee pain front / back, rocking hips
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
  if (symptom === 'knee_front') return { symptom, kind: 'saddle_up', from: saddle, to: saddle !== undefined ? saddle + SADDLE_STEP : undefined }
  if (symptom === 'knee_back' || symptom === 'hip_rock') return { symptom, kind: 'saddle_down', from: saddle, to: saddle !== undefined ? saddle - SADDLE_STEP : undefined }
  if (symptom === 'low_back') {
    if (cur && cur.stemAngle < 0) {
      const to = { ...cur, stemAngle: -cur.stemAngle }
      return { symptom, kind: 'flip_stem', from: cur.stemAngle, to: to.stemAngle, bar: barMove(input, cur, to) }
    }
    const to = cur ? { ...cur, spacers: Math.min(SPACER_MAX, cur.spacers + 10) } : null
    return { symptom, kind: 'spacers_up', from: cur?.spacers, to: to?.spacers, bar: cur && to ? barMove(input, cur, to) : undefined }
  }
  // neck_shoulder
  const to = cur ? { ...cur, stemLength: Math.max(STEM_MIN, cur.stemLength - 10) } : null
  return { symptom, kind: 'stem_shorter', from: cur?.stemLength, to: to?.stemLength, bar: cur && to ? barMove(input, cur, to) : undefined }
}
