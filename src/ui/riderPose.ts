// How the pictured rider sits on the pictured bike. Bone lengths come from the rider's own figures through
// the engine's body model; the joints then follow from where the saddle, the bars and the pedals are.
// It is a drawing, not a measurement: nothing here feeds a number on the page.
import { hipHeight, kneeFor, legOf, trunkLength, effectiveReach } from '../engine/body'
import { JOINT_MEAN, REFERENCE_CRANK, SEGMENT, TAPE_MEAN } from '../engine/constants'
import { twoBoneJoint } from '../engine/ik'
import { saddleHeight } from '../engine/saddle'
import type { BodyData, Point } from '../engine/types'

/** Lengths in mm, sized for the pictured bike. */
export interface RiderBody {
  /** standing height, for the size of head, hands and feet */
  height: number
  /** hip joint above the saddle top */
  hipUp: number
  thigh: number; shank: number; trunk: number; upper: number; fore: number
  /** shoulder to hand with the elbow a little bent */
  reach: number
  /** how far down the rider wants to be, degrees of the back from level; else the arms decide */
  lean?: number
}
export interface Joints { hip: Point; shoulder: Point; elbow: Point; hand: Point; torso: number; legs: { knee: Point; ankle: Point; pedal: Point; pitch: number; ball: number }[] }

const rad = (d: number) => (d * Math.PI) / 180
export const CRANK = 172.5
/** ankle joint to the ball of the foot, foot level (share of standing height) */
const FOOT = { back: 0.073, up: 0.062 }
/** The toe points down a little all the way round, most as the leg reaches down. */
export const footPitch = (crankDeg: number, level = 0) => (1 - level) * (15 - 7 * Math.sin(rad(crankDeg)))

const ankleFor = (pedal: Point, pitch: number, height: number, ball = 0): Point => {
  const a = rad(-pitch), x = ball - FOOT.back * height, y = FOOT.up * height
  return { x: pedal.x + x * Math.cos(a) - y * Math.sin(a), y: pedal.y + x * Math.sin(a) + y * Math.cos(a) }
}

/**
 * `shown`: the saddle height the picture uses for this rider's calculated one (its frame is one fixed size).
 * The legs are sized so that at that height the knee is as straight as the engine has it.
 */
export function riderBody(b: BodyData, shown: number, seatTube = 73.5): RiderBody {
  const own = saddleHeight(b.inseam), k = shown / own, dir = { x: -Math.cos(rad(seatTube)), y: Math.sin(rad(seatTube)) }
  const seat = { x: dir.x * own, y: dir.y * own }, low = { x: -dir.x * REFERENCE_CRANK, y: -dir.y * REFERENCE_CRANK }
  const leg = legOf(b), knee = kneeFor(seat, low, leg)
  const u = { x: seat.x - knee.x, y: seat.y - knee.y }, v = { x: low.x - knee.x, y: low.y - knee.y }
  const cos = (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y))
  const height = b.height * k, hipUp = Math.min(105, Math.max(75, hipHeight(b) - b.inseam)) * k
  const pedal = { x: -dir.x * CRANK, y: -dir.y * CRANK }
  const ankle = ankleFor(pedal, footPitch(-seatTube), height), hip = { x: dir.x * shown, y: dir.y * shown + hipUp }
  const T = SEGMENT.thigh, S = SEGMENT.shank
  const size = Math.hypot(hip.x - ankle.x, hip.y - ankle.y) / Math.sqrt(T * T + S * S - 2 * T * S * cos)
  const arm = (b.arm * JOINT_MEAN.arm * k) / TAPE_MEAN.arm, fore = SEGMENT.forearm + SEGMENT.hand / 2
  return {
    height, hipUp, thigh: T * size, shank: S * size, trunk: trunkLength(b.torso) * k,
    upper: (arm * SEGMENT.upperArm) / (SEGMENT.upperArm + fore), fore: (arm * fore) / (SEGMENT.upperArm + fore), reach: effectiveReach(b.arm) * k,
  }
}

/** Points in mm from the bottom bracket, x forward, y up; `crankDeg`: 0 = right pedal forward, 90 = up.
 *  `ball`: mm the ball of the foot is ahead of the axle; `level`: 1 = the shoe is held level, as for measuring. */
export function sit(b: RiderBody, seat: Point, hand: Point, crankDeg: number, ball = 0, level = 0): Joints {
  const hip = { x: seat.x, y: seat.y + b.hipUp }
  const dx = hand.x - hip.x, dy = hand.y - hip.y, d = Math.hypot(dx, dy)
  const cos = (b.trunk ** 2 + d * d - b.reach ** 2) / (2 * b.trunk * d)
  // a back between nearly flat and nearly upright; the elbow takes what is left
  let torso = Math.min(68, Math.max(12, ((Math.atan2(dy, dx) + Math.acos(Math.min(1, Math.max(-1, cos)))) * 180) / Math.PI))
  const straight = (b.upper + b.fore) * 0.985
  if (b.lean !== undefined) {
    // as low or as upright as asked, as long as the hands still get to the bars
    const far = (a: number) => Math.hypot(hip.x + b.trunk * Math.cos(rad(a)) - hand.x, hip.y + b.trunk * Math.sin(rad(a)) - hand.y)
    torso = b.lean
    while (far(torso) > straight && torso > 12) torso -= 0.5
  }
  const shoulder = { x: hip.x + b.trunk * Math.cos(rad(torso)), y: hip.y + b.trunk * Math.sin(rad(torso)) }
  const legs = [crankDeg, crankDeg + 180].map((a) => {
    const pedal = { x: CRANK * Math.cos(rad(a)), y: CRANK * Math.sin(rad(a)) }, pitch = footPitch(a, level), ankle = ankleFor(pedal, pitch, b.height, ball)
    const one = twoBoneJoint(hip, ankle, b.thigh, b.shank, 1), two = twoBoneJoint(hip, ankle, b.thigh, b.shank, -1)
    return { pedal, pitch, ball, ankle, knee: one.x >= two.x ? one : two }
  })
  // elbows drop, never lift
  const e1 = twoBoneJoint(shoulder, hand, b.upper, b.fore, 1), e2 = twoBoneJoint(shoulder, hand, b.upper, b.fore, -1)
  return { hip, shoulder, elbow: e1.y <= e2.y ? e1 : e2, hand, torso, legs }
}
