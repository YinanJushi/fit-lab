// Rider body model from published segment proportions (Drillis & Contini 1966, via Winter).
import { ELBOW_FLEXION, JOINT_MEAN, SEGMENT, SEGMENT_HIP_HEIGHT, TAPE_MEAN } from './constants'
import { twoBoneJoint } from './ik'
import type { BodyData, Point } from './types'

const rad = (deg: number) => (deg * Math.PI) / 180

export interface Leg {
  thigh: number
  /** knee -> pedal spindle (shank + ankle height; foot level, spindle under the ball of the foot) */
  lower: number
}

/** Standing height of the rider's hip joint: the table's 0.530 H, moved by what their own inseam adds or takes away. */
export const hipHeight = (body: Pick<BodyData, 'height' | 'inseam'>): number =>
  SEGMENT_HIP_HEIGHT * body.height + (body.inseam - TAPE_MEAN.inseam * body.height)

/**
 * Thigh and lower leg in the table's proportions, together as long as the rider's own leg. Saddle height
 * follows the inseam, so the leg must too: sized from stature alone, a long-legged rider's knee came out
 * straight at the bottom of the stroke and the saddle was sent up to 10 cm forward.
 */
export function legOf(body: Pick<BodyData, 'height' | 'inseam'>): Leg {
  const k = hipHeight(body) / SEGMENT_HIP_HEIGHT
  return { thigh: SEGMENT.thigh * k, lower: (SEGMENT.shank + SEGMENT.ankleHeight) * k }
}

/** Knee position for a hip and pedal point, bending forward (toward +x). */
export function kneeFor(hip: Point, pedal: Point, leg: Leg): Point {
  const a = twoBoneJoint(hip, pedal, leg.thigh, leg.lower, 1)
  const b = twoBoneJoint(hip, pedal, leg.thigh, leg.lower, -1)
  return a.x >= b.x ? a : b
}

/** Hip joint to shoulder joint, from the tape's trochanter-to-acromion figure. */
export const trunkLength = (torso: number): number => (torso * JOINT_MEAN.torso) / TAPE_MEAN.torso

/**
 * Shoulder -> grip distance with the elbow slightly bent. The measured arm (acromion -> fist
 * centre), brought to joint length, is split into upper arm and forearm+half-hand by the segment proportions.
 */
export function effectiveReach(tape: number): number {
  const arm = (tape * JOINT_MEAN.arm) / TAPE_MEAN.arm
  const upper = SEGMENT.upperArm
  const lower = SEGMENT.forearm + SEGMENT.hand / 2
  const u = (arm * upper) / (upper + lower)
  const f = arm - u
  const inner = rad(180 - ELBOW_FLEXION)
  return Math.sqrt(u * u + f * f - 2 * u * f * Math.cos(inner))
}
