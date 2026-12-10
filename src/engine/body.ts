// Rider body model from published segment proportions (Drillis & Contini 1966, via Winter).
import { ELBOW_FLEXION, SEGMENT } from './constants'
import { twoBoneJoint } from './ik'
import type { BodyData, Point } from './types'

const rad = (deg: number) => (deg * Math.PI) / 180

export interface Leg {
  thigh: number
  /** knee -> pedal spindle (shank + ankle height; foot level, spindle under the ball of the foot) */
  lower: number
}

export function legOf(body: BodyData): Leg {
  return { thigh: SEGMENT.thigh * body.height, lower: (SEGMENT.shank + SEGMENT.ankleHeight) * body.height }
}

/** Knee position for a hip and pedal point, bending forward (toward +x). */
export function kneeFor(hip: Point, pedal: Point, leg: Leg): Point {
  const a = twoBoneJoint(hip, pedal, leg.thigh, leg.lower, 1)
  const b = twoBoneJoint(hip, pedal, leg.thigh, leg.lower, -1)
  return a.x >= b.x ? a : b
}

/**
 * Shoulder -> grip distance with the elbow slightly bent. The measured arm (acromion -> fist
 * centre) is split into upper arm and forearm+half-hand by the segment proportions.
 */
export function effectiveReach(arm: number): number {
  const upper = SEGMENT.upperArm
  const lower = SEGMENT.forearm + SEGMENT.hand / 2
  const u = (arm * upper) / (upper + lower)
  const f = arm - u
  const inner = rad(180 - ELBOW_FLEXION)
  return Math.sqrt(u * u + f * f - 2 * u * f * Math.cos(inner))
}

/** Knee flexion (°, 0 = straight) with the pedal at the bottom of the stroke. */
export function kneeFlexionAtBottom(hip: Point, crank: number, leg: Leg): number {
  const d = Math.hypot(hip.x, hip.y) + crank // pedal straight away from the hip
  const { thigh: a, lower: b } = leg
  const c = Math.min(d, a + b - 1e-6)
  const inner = Math.acos((a * a + b * b - c * c) / (2 * a * b))
  return 180 - (inner * 180) / Math.PI
}
