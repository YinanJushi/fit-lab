import {
  ADAPT_MIN_TORSO,
  ADAPT_SHOULDER_ANGLE,
  MAX_DROP_BY_FLEXIBILITY,
  MAX_TORSO_ANGLE,
  MIN_HIP_ANGLE,
} from './constants'
import { effectiveReach, kneeFor, legOf } from './body'
import { PROFILES } from './profiles'
import type { Adaptations, BodyData, Goal, Point } from './types'

const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

export interface RiderPose {
  hip: Point
  shoulder: Point
  hands: Point
  torsoAngle: number
  /** closed hip angle at the top of the stroke (°) */
  hipAngle: number
  /** saddle top -> hands drop (mm, positive = hands lower) */
  drop: number
  flexibilityLimited: boolean
  /** torso was raised to keep the hip angle open */
  hipLimited: boolean
  /** torso was raised further because of an adaptation */
  adaptRaised: boolean
}

function poseAt(body: BodyData, hip: Point, torsoAngle: number, shoulderAngle: number, crank: number) {
  const a = rad(torsoAngle)
  const shoulder = { x: hip.x + body.torso * Math.cos(a), y: hip.y + body.torso * Math.sin(a) }
  // angle between shoulder->hip and shoulder->hand is the shoulder angle
  const armDir = rad(torsoAngle + shoulderAngle - 180)
  const reach = effectiveReach(body.arm)
  const hands = { x: shoulder.x + reach * Math.cos(armDir), y: shoulder.y + reach * Math.sin(armDir) }
  // top of stroke: pedal on the crank circle nearest the hip
  const d = Math.hypot(hip.x, hip.y)
  const pedal = { x: (hip.x / d) * crank, y: (hip.y / d) * crank }
  const knee = kneeFor(hip, pedal, legOf(body))
  const tv = { x: shoulder.x - hip.x, y: shoulder.y - hip.y }
  const kv = { x: knee.x - hip.x, y: knee.y - hip.y }
  const hipAngle = deg(Math.acos((tv.x * kv.x + tv.y * kv.y) / (Math.hypot(tv.x, tv.y) * Math.hypot(kv.x, kv.y))))
  return { shoulder, hands, hipAngle, drop: hip.y - hands.y }
}

/**
 * The hip joint is taken at the saddle contact point. The torso starts at the profile's angle and
 * is raised in 0.5° steps until the saddle-to-hand drop suits the rider's flexibility and the hip
 * angle stays open enough.
 */
export function riderPose(body: BodyData, goal: Goal, saddle: Point, crank: number, adapt?: Adaptations): RiderPose {
  const [lo, hi] = PROFILES[goal].torsoAngle
  const wanted = (lo + hi) / 2
  const upright = !!(adapt?.uprightBack || adapt?.reducedUpperLimb || adapt?.limitedFlexion)
  const start = upright ? Math.max(wanted, ADAPT_MIN_TORSO) : wanted
  const shoulderAngle = adapt?.reducedUpperLimb
    ? Math.min(PROFILES[goal].shoulderAngle, ADAPT_SHOULDER_ANGLE)
    : PROFILES[goal].shoulderAngle
  const maxDrop = MAX_DROP_BY_FLEXIBILITY[body.flexibility]
  const hip = { ...saddle }

  let torsoAngle = start
  let p = poseAt(body, hip, torsoAngle, shoulderAngle, crank)
  let flexibilityLimited = false
  let hipLimited = false
  while ((p.drop > maxDrop || p.hipAngle < MIN_HIP_ANGLE) && torsoAngle < MAX_TORSO_ANGLE) {
    if (p.drop > maxDrop) flexibilityLimited = true
    else hipLimited = true
    torsoAngle += 0.5
    p = poseAt(body, hip, torsoAngle, shoulderAngle, crank)
  }
  return {
    hip,
    shoulder: p.shoulder,
    hands: p.hands,
    torsoAngle,
    hipAngle: Math.round(p.hipAngle),
    drop: Math.round(p.drop),
    flexibilityLimited,
    hipLimited,
    adaptRaised: start > wanted,
  }
}
