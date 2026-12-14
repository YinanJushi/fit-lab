import {
  BAR_WIDTH_MAX,
  BAR_WIDTH_MIN,
  BAR_WIDTH_STEP,
  CRANK_INSEAM_RATIO,
  CRANK_SIZES,
  DEFAULT_BAR_REACH,
  INSEAM_RATIO_RANGE,
  MISMATCH_ERROR,
  RAIL_RANGE,
  REFERENCE_CRANK,
  SADDLE_STEP_LIMIT,
  SEATPOST_SETBACKS,
} from './constants'
import { classifyMismatch, frameChangeFor, handPosition, headTop, solveCockpit, stemClampPoint } from './cockpit'
import { PROFILES } from './profiles'
import { riderPose } from './rider'
import { kneeFlexionAtBottom, legOf } from './body'
import { kopsSta, saddleHeight, saddleHeightHamley, saddlePosition, saddlePoint } from './saddle'
import type { Comparison, FitInput, FitResult, FitWarning } from './types'

const snap = (v: number, step: number) => Math.round(v / step) * step

export function recommendCrank(inseam: number): number {
  const raw = CRANK_INSEAM_RATIO * inseam
  return CRANK_SIZES.reduce((best, c) => (Math.abs(c - raw) < Math.abs(best - raw) ? c : best))
}

export function recommendBarWidth(shoulderWidth: number, narrowing: number): number {
  const w = snap(shoulderWidth - narrowing, BAR_WIDTH_STEP)
  return Math.min(BAR_WIDTH_MAX, Math.max(BAR_WIDTH_MIN, w))
}

export function computeFit(input: FitInput): FitResult {
  const { body, goal, frame, current, adapt } = input
  const warnings: FitWarning[] = []
  const notes: string[] = []

  const ratio = body.inseam / body.height
  if (ratio < INSEAM_RATIO_RANGE[0] || ratio > INSEAM_RATIO_RANGE[1]) {
    warnings.push({ code: 'inseam_ratio', params: { ratio: Number(ratio.toFixed(3)) } })
  }

  // 1. saddle height for the crank the rider actually has (default = the formula's crank)
  const crankLength = recommendCrank(body.inseam)
  const crankNow = current?.crankLength
  const height = saddleHeight(body.inseam, crankNow)
  const hamley = saddleHeightHamley(body.inseam, crankNow)
  if (current?.saddleHeight !== undefined) {
    const change = height - current.saddleHeight
    if (Math.abs(change) > SADDLE_STEP_LIMIT) {
      warnings.push({ code: 'saddle_change_large', params: { change: Math.abs(Math.round(change)) } })
    }
  }
  notes.push('saddle_starting_value')
  notes.push('saddle_knee_check')

  // 2. saddle fore/aft from KOPS
  const leg = legOf(body)
  const crankUsed = crankNow ?? REFERENCE_CRANK
  const sta = kopsSta(height, crankUsed, leg)
  const saddle = saddlePosition(height, sta, frame.sta, current?.seatpostSetback)
  const kneeFlexion = Math.round(kneeFlexionAtBottom(saddlePoint(height, sta), crankUsed, leg))
  if (saddle.railOutOfRange) {
    // name a seatpost only when one of the common setbacks really brings the rail in range
    const fixable = SEATPOST_SETBACKS.some((p) => Math.abs(saddle.setback - p) <= RAIL_RANGE)
    warnings.push({ code: fixable ? 'rail_out_of_range' : 'rail_out_no_post', params: { rail: Math.abs(Math.round(saddle.railOffset)) } })
  }

  // 3. target hands
  const pose = riderPose(body, goal, saddle.point, crankUsed, adapt)
  // a comfortable bike the rider already has sets the hands; the body model only draws the rider
  const hands = input.handsTarget ?? pose.hands
  const fromBody = input.handsTarget === undefined
  if (fromBody && pose.dropCapped) warnings.push({ code: 'drop_capped', params: { torsoAngle: pose.torsoAngle, drop: pose.drop } })
  if (fromBody && pose.flexibilityLimited) {
    warnings.push({ code: 'flexibility_limited', params: { torsoAngle: pose.torsoAngle, drop: pose.drop } })
  }

  // 4. cockpit solve
  const barReach = current?.barReach ?? DEFAULT_BAR_REACH
  const sol = solveCockpit(hands, frame, barReach, undefined, PROFILES[goal])
  const frameMismatch = classifyMismatch(sol)
  // the frame warning is built in the UI from frameChange, which says which way stack and reach are off

  if (fromBody && pose.hipLimited) warnings.push({ code: 'hip_angle_limited', params: { torsoAngle: pose.torsoAngle } })
  if (fromBody && pose.adaptRaised) warnings.push({ code: 'adapt_upright', params: { torsoAngle: pose.torsoAngle } })

  // 5. other
  notes.push('crank_reference_only')
  notes.push('kops_reference')
  if ((adapt?.legLengthDiff ?? 0) > 0) notes.push('adapt_legdiff')
  if (adapt?.limitedFlexion) notes.push('adapt_flexion')
  if (adapt?.uprightBack) notes.push('adapt_back')
  if (adapt?.reducedUpperLimb) notes.push('adapt_upper')
  if (adapt?.prosthesis) notes.push('adapt_prosthesis')
  if (adapt?.stability) notes.push('adapt_stability')
  const barWidth = recommendBarWidth(body.shoulderWidth, PROFILES[goal].barNarrowing)

  const result: FitResult = {
    saddleHeight: Math.round(height),
    saddleSetback: saddle.setback,
    seatpostSetback: saddle.seatpostSetback,
    railOffset: saddle.railOffset,
    seatpostOwn: saddle.seatpostOwn,
    seatpostSuggested: saddle.seatpostSuggested,
    railWithSuggested: saddle.railWithSuggested,
    crankUsed,
    crankGiven: crankNow !== undefined,
    stemLength: sol.stemLength,
    stemAngle: sol.stemAngle,
    spacers: sol.spacers,
    barWidth,
    crankLength,
    frameMismatch,
    cockpitError: Math.round(sol.error * 10) / 10,
    frameChange: frameChangeFor(hands, frame, barReach, PROFILES[goal]),
    coords: {
      saddle: { x: Math.round(saddle.point.x), y: Math.round(saddle.point.y) },
      hands: { x: Math.round(hands.x), y: Math.round(hands.y) },
      // bar centre at the stem clamp of the recommended cockpit: the point fitters copy between bikes
      bar: (() => { const c = stemClampPoint(frame, sol); return { x: Math.round(c.x), y: Math.round(c.y) } })(),
    },
    reachable: sol.error <= MISMATCH_ERROR,
    saddleHeightHamley: Math.round(hamley),
    kopsSta: sta,
    kneeFlexion,
    hipAngle: pose.hipAngle,
    drop: pose.drop,
    torsoAngle: pose.torsoAngle,
    warnings,
    notes,
    comparison: [],
    geometry: {
      saddle: saddle.point,
      hip: pose.hip,
      shoulder: pose.shoulder,
      targetHands: hands,
      hands: handPosition(frame, sol, barReach),
      stemClamp: stemClampPoint(frame, sol),
      headTop: headTop(frame),
    },
  }

  if (current) {
    const rows: [string, number | undefined, number][] = [
      ['saddleHeight', current.saddleHeight, result.saddleHeight],
      ['stemLength', current.stemLength, result.stemLength],
      ['stemAngle', current.stemAngle, result.stemAngle],
      ['spacers', current.spacers, result.spacers],
    ]
    result.comparison = rows
      .filter((r): r is [string, number, number] => r[1] !== undefined)
      .map<Comparison>(([key, cur, rec]) => ({ key, current: cur, recommended: rec, delta: rec - cur }))
  }
  return result
}
