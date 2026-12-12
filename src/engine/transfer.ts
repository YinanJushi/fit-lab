import { DEFAULT_BAR_REACH, HOOD_FORWARD, HOOD_UP, SADDLE_LENGTHS } from './constants'
import { solveCockpit, stemClampPoint } from './cockpit'
import { saddlePosition } from './saddle'
import type { FrameGeometry, Point } from './types'

/**
 * Move a measured position (a pro fit report) onto another bike. Pure geometry, no body model:
 * keep the saddle and the bar centre where the report puts them relative to the bottom bracket,
 * and work out the stem, spacers and saddle clamping that do that on the new frame.
 * Conventions as in the reports: X forward and Y up from the BB, saddle setback to the nose
 * (minus = behind the BB), bar stack and reach to the bar centre at the stem.
 */
export interface ReportPosition {
  saddleHeight: number
  saddleSetback: number
  barStack: number
  barReach: number
  /** parts on the bike the report was measured on, when known */
  crank?: number
  handlebarReach?: number
  /** length of the saddle the report was measured with (the setback runs to its nose) */
  saddleLength?: number
}

export interface NewParts {
  crank?: number
  seatpostSetback?: number
  saddleLength?: number
  handlebarReach?: number
}

export interface TransferResult {
  saddleHeight: number
  /** horizontal saddle setback to the nose of the NEW saddle (minus = behind the BB) */
  saddleSetback: number
  /** the new saddle is a different length, so its nose figure differs from the report's */
  saddleChanged: boolean
  railOffset: number
  seatpostSetback: number
  seatpostOwn: boolean
  seatpostSuggested: number | null
  /** rail figure once the suggested post is fitted */
  railWithSuggested: number | null
  railOutOfRange: boolean
  stemLength: number
  stemAngle: number
  spacers: number
  /** where the bar centre ends up, and how far that is from the report (achieved - target) */
  bar: Point
  barTarget: Point
  barDelta: Point
  barError: number
  /** the new handlebar's reach differs from the old one, so the bar centre was moved to keep the hoods */
  barShift: number
  crankShift: number
}

/** Within this the stem is a match; fitters work in 5 mm steps. */
export const TRANSFER_MATCH = 5

export function transferFit(rep: ReportPosition, frame: FrameGeometry, parts: NewParts = {}): TransferResult {
  // saddle height: keep the pedal-to-saddle distance at the bottom of the stroke. Only when both
  // cranks are known: with the old one unknown, both bikes are taken to have the same crank.
  const crankShift = rep.crank !== undefined && parts.crank !== undefined ? rep.crank - parts.crank : 0
  const height = rep.saddleHeight + crankShift
  // the report gives the nose of the saddle it was measured with; the saddle height runs to the
  // saddle's centre. The centre (where the sit bones are) stays put, so a saddle of another length
  // ends up with its nose somewhere else, and that new nose figure is what to set it to. S
  const oldLength = rep.saddleLength ?? parts.saddleLength ?? SADDLE_LENGTHS.regular
  const newLength = parts.saddleLength ?? oldLength
  const centreX = rep.saddleSetback - oldLength / 2
  const noseX = centreX + newLength / 2
  const centreY = Math.sqrt(Math.max(rep.saddleHeight ** 2 - centreX ** 2, 1))
  const sta = (Math.atan2(centreY, -centreX) * 180) / Math.PI
  const saddle = saddlePosition(height, sta, frame.sta, parts.seatpostSetback)

  // bar: a bar with less reach moves its centre forward by the difference, so the hoods stay put
  const oldReach = rep.handlebarReach ?? parts.handlebarReach ?? DEFAULT_BAR_REACH
  const newReach = parts.handlebarReach ?? oldReach
  const barShift = oldReach - newReach
  const barTarget = { x: rep.barReach + barShift, y: rep.barStack }
  // solve for the hoods with the new bar, which puts the bar centre where it should be
  const hands = { x: barTarget.x + newReach + HOOD_FORWARD, y: barTarget.y + HOOD_UP }
  const sol = solveCockpit(hands, frame, newReach, 1)
  const bar = stemClampPoint(frame, sol)
  const barDelta = { x: bar.x - barTarget.x, y: bar.y - barTarget.y }

  return {
    saddleHeight: Math.round(height),
    saddleSetback: Math.round(noseX),
    saddleChanged: newLength !== oldLength,
    railOffset: saddle.railOffset,
    seatpostSetback: saddle.seatpostSetback,
    seatpostOwn: saddle.seatpostOwn,
    seatpostSuggested: saddle.seatpostSuggested,
    railWithSuggested: saddle.railWithSuggested,
    railOutOfRange: saddle.railOutOfRange,
    stemLength: sol.stemLength,
    stemAngle: sol.stemAngle,
    spacers: sol.spacers,
    bar: { x: Math.round(bar.x), y: Math.round(bar.y) },
    barTarget,
    barDelta: { x: Math.round(barDelta.x), y: Math.round(barDelta.y) },
    barError: Math.round(Math.hypot(barDelta.x, barDelta.y)),
    barShift,
    crankShift,
  }
}
