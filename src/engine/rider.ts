import {
  ADAPT_MIN_TORSO,
  MIN_SHOULDER_ANGLE,
  HOOD_UP,
  ADAPT_SHOULDER_ANGLE,
  MAX_DROP_EVERYDAY,
  MAX_DROP_RACE,
  MAX_TORSO_ANGLE,
  MIN_HIP_ANGLE,
} from './constants'
import { effectiveReach, hipHeight, kneeFor, legOf, trunkLength } from './body'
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
  /** saddle top -> bar centre drop (mm, positive = bar lower). The hands sit HOOD_UP above the bar. */
  drop: number
  flexibilityLimited: boolean
  /** the most flexible rider hit the general 10 cm drop cap (not their own limit) */
  dropCapped: boolean
  /** torso was raised to keep the hip angle open */
  hipLimited: boolean
  /** torso was raised further because of an adaptation */
  adaptRaised: boolean
}

/** Hip joint height above the saddle top: standing trochanter height (0.530 H, Drillis & Contini)
 *  minus the inseam, since the saddle sits where the inseam is measured. A + the rider's own inseam. */
export function hipAboveSaddle(body: BodyData): number {
  return hipHeight(body) - body.inseam
}

function poseAt(body: BodyData, hip: Point, torsoAngle: number, shoulderAngle: number, crank: number) {
  const a = rad(torsoAngle)
  // the torso is measured from the hip joint (greater trochanter), which sits above the saddle top
  const joint = { x: hip.x, y: hip.y + hipAboveSaddle(body) }
  const trunk = trunkLength(body.torso)
  const shoulder = { x: joint.x + trunk * Math.cos(a), y: joint.y + trunk * Math.sin(a) }
  // angle between shoulder->hip and shoulder->hand is the shoulder angle
  const armDir = rad(torsoAngle + shoulderAngle - 180)
  const reach = effectiveReach(body.arm)
  const hands = { x: shoulder.x + reach * Math.cos(armDir), y: shoulder.y + reach * Math.sin(armDir) }
  // top of stroke: pedal on the crank circle nearest the hip
  const d = Math.hypot(hip.x, hip.y)
  const pedal = { x: (hip.x / d) * crank, y: (hip.y / d) * crank }
  const knee = kneeFor(hip, pedal, legOf(body))
  const tv = { x: shoulder.x - joint.x, y: shoulder.y - joint.y }
  const kv = { x: knee.x - hip.x, y: knee.y - hip.y }
  const hipAngle = deg(Math.acos((tv.x * kv.x + tv.y * kv.y) / (Math.hypot(tv.x, tv.y) * Math.hypot(kv.x, kv.y))))
  // the drop limits in the sources are saddle-to-bar, and the bar sits HOOD_UP below the hand on the hoods
  return { shoulder, hands, hipAngle, drop: hip.y - hands.y + HOOD_UP }
}

/**
 * The hip joint is taken at the saddle contact point. The torso starts at the profile's angle and
 * is raised in 0.5° steps until the saddle-to-bar drop suits the rider's flexibility (and the goal's
 * own limit) and the hip angle stays open enough. While it rises the hands keep their fore-aft place.
 */
export function riderPose(body: BodyData, goal: Goal, saddle: Point, crank: number, adapt?: Adaptations): RiderPose {
  const [lo, hi] = PROFILES[goal].torsoAngle
  const wanted = (lo + hi) / 2
  const upright = !!(adapt?.uprightBack || adapt?.reducedUpperLimb || adapt?.limitedFlexion)
  const start = upright ? Math.max(wanted, ADAPT_MIN_TORSO) : wanted
  const shoulderAngle = adapt?.reducedUpperLimb
    ? Math.min(PROFILES[goal].shoulderAngle, ADAPT_SHOULDER_ANGLE)
    : PROFILES[goal].shoulderAngle
  const drops = goal === 'race' || goal === 'aero' ? MAX_DROP_RACE : MAX_DROP_EVERYDAY
  const flexDrop = (body.flexibility === 1.5 ? (drops[1] + drops[2]) / 2 : drops[body.flexibility]) * Math.hypot(saddle.x, saddle.y)
  const goalDrop = (PROFILES[goal].maxDrop ?? Infinity) * Math.hypot(saddle.x, saddle.y)
  const maxDrop = Math.min(flexDrop, goalDrop)
  const hip = { ...saddle }

  // When the torso has to come up, a fitter raises the bars without moving them forward. Keeping the
  // shoulder angle fixed would swing the arms forward and push the hands further away, so the shoulder
  // angle closes instead to hold the hands' fore-aft position, down to the low end of the band.
  const holdX = poseAt(body, hip, wanted, shoulderAngle, crank).hands.x
  const reach = effectiveReach(body.arm)
  const shoulderFor = (torso: number) => {
    const sx = poseAt(body, hip, torso, shoulderAngle, crank).shoulder.x
    const armDir = -deg(Math.acos(Math.max(-1, Math.min(1, (holdX - sx) / reach)))) // forward and down
    return Math.max(MIN_SHOULDER_ANGLE, Math.min(shoulderAngle, armDir - torso + 180))
  }
  let torsoAngle = start
  let shoulder = start > wanted ? shoulderFor(start) : shoulderAngle
  let p = poseAt(body, hip, torsoAngle, shoulder, crank)
  // A goal can also set a lowest drop: comfort riders sit with the bars level to 3 cm below the
  // saddle, not above it. Lean forward, within the goal's own band, until the bars reach it.
  // never asks for more drop than the rider's flexibility allows
  const minDrop = PROFILES[goal].minDrop === undefined ? undefined : Math.min(PROFILES[goal].minDrop!, flexDrop)
  if (minDrop !== undefined && !upright) {
    while (p.drop < minDrop && torsoAngle > lo) {
      torsoAngle -= 0.5
      p = poseAt(body, hip, torsoAngle, shoulder, crank)
    }
  }
  let flexibilityLimited = false
  let dropCapped = false
  let hipLimited = false
  while ((p.drop > maxDrop || p.hipAngle < MIN_HIP_ANGLE) && torsoAngle < MAX_TORSO_ANGLE) {
    // a goal's own limit (comfort) is what the rider asked for, so it raises no warning
    if (p.drop > maxDrop && flexDrop <= goalDrop) {
      if (body.flexibility === 3) dropCapped = true
      else flexibilityLimited = true
    }
    else hipLimited = true
    torsoAngle += 0.5
    shoulder = shoulderFor(torsoAngle)
    p = poseAt(body, hip, torsoAngle, shoulder, crank)
  }
  // raising the torso within the goal's own band is not worth a warning; only outside it
  if (torsoAngle <= hi) {
    flexibilityLimited = false
    dropCapped = false
  }
  return {
    hip,
    shoulder: p.shoulder,
    hands: p.hands,
    torsoAngle,
    hipAngle: Math.round(p.hipAngle),
    drop: Math.round(p.drop),
    flexibilityLimited,
    dropCapped,
    hipLimited,
    adaptRaised: start > wanted,
  }
}
