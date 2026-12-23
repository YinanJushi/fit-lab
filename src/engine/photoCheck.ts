// Checks a riding position from side-on photos (pose landmarks from MediaPipe), the way a fitter
// reads joint angles off a camera. Two photos, like a fitter's two classic checks:
//   - pedal at the bottom of the stroke (6 o'clock): knee bend, torso, shoulder and elbow angles
//   - crank level, forward foot (3 o'clock): knee over pedal spindle (KOPS)
// Target ranges are the same sourced numbers the calculator uses (constants.ts, profiles.ts).
import { ELBOW_FLEXION_RANGE, KNEE_FLEXION_STATIC, SADDLE_STEP_LIMIT, SEGMENT } from './constants'
import { PROFILES } from './profiles'
import type { Goal } from './types'

/** MediaPipe pose landmark indices, per side. */
const SIDE = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
} as const
type Joint = keyof typeof SIDE.left

export interface Lm {
  x: number
  y: number
  visibility?: number
}
export interface Px {
  x: number
  /** image y, pointing down */
  y: number
}
export type SidePoints = Record<Joint, Px>

const MIN_VIS = 0.5
const deg = (r: number) => (r * 180) / Math.PI

/**
 * The side of the body facing the camera, in pixels. The far side is hidden behind the bike, so
 * we use the side whose landmarks the model is more confident about. Returns null when the joints
 * we need are not clearly visible.
 */
export function pickSide(lms: Lm[], width: number, height: number): SidePoints | null {
  const score = (s: keyof typeof SIDE) =>
    Object.values(SIDE[s]).reduce((sum, i) => sum + (lms[i]?.visibility ?? 0), 0)
  const side = score('left') >= score('right') ? SIDE.left : SIDE.right
  const out = {} as SidePoints
  for (const [name, i] of Object.entries(side) as [Joint, number][]) {
    const p = lms[i]
    if (!p) return null
    const needed = name !== 'heel' && name !== 'toe'
    if (needed && (p.visibility ?? 1) < MIN_VIS) return null
    out[name] = { x: p.x * width, y: p.y * height }
  }
  return out
}

/** Interior angle at b (°) between b->a and b->c. */
export function angleAt(a: Px, b: Px, c: Px): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y }
  const v2 = { x: c.x - b.x, y: c.y - b.y }
  const cos = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) || 1)
  return deg(Math.acos(Math.max(-1, Math.min(1, cos))))
}

/** +1 when the rider faces right in the photo, -1 when facing left (hands are in front of the hips). */
export const facing = (p: SidePoints) => (p.wrist.x >= p.hip.x ? 1 : -1)

export interface BottomAngles {
  /** 0 = straight leg */
  kneeFlexion: number
  /** hip->shoulder line above horizontal */
  torso: number
  /** between torso and upper arm */
  shoulder: number
  /** 0 = straight arm */
  elbowFlexion: number
}

export function bottomAngles(p: SidePoints): BottomAngles {
  return {
    kneeFlexion: 180 - angleAt(p.hip, p.knee, p.ankle),
    torso: deg(Math.atan2(p.hip.y - p.shoulder.y, Math.abs(p.shoulder.x - p.hip.x))),
    shoulder: angleAt(p.hip, p.shoulder, p.wrist),
    elbowFlexion: 180 - angleAt(p.shoulder, p.elbow, p.wrist),
  }
}

/**
 * Horizontal distance (mm) from the knee joint to the pedal spindle with the crank level; positive
 * when the knee is in front. The spindle sits under the ball of the foot, taken as 70% of the way
 * from heel to toe. Pixels are scaled with the rider's shank length, which we know from their
 * height, so no ruler is needed in the photo.
 */
export function kopsOffset(p: SidePoints, heightMm: number): number | null {
  const shankPx = Math.hypot(p.knee.x - p.ankle.x, p.knee.y - p.ankle.y)
  if (shankPx < 1) return null
  const mmPerPx = (SEGMENT.shank * heightMm) / shankPx
  const ball = { x: p.heel.x + 0.7 * (p.toe.x - p.heel.x) }
  return (p.knee.x - ball.x) * facing(p) * mmPerPx
}

/**
 * Saddle change (mm, + = raise) that would bring the measured knee bend to the middle of the
 * target range. With the pedal at the bottom, hip-to-ankle distance follows from the thigh and
 * shank lengths and the knee angle (law of cosines); the saddle moves by about that much.
 */
export function saddleChangeForKnee(measuredFlexion: number, heightMm: number, target = (KNEE_FLEXION_STATIC[0] + KNEE_FLEXION_STATIC[1]) / 2): number {
  const T = SEGMENT.thigh * heightMm
  const S = SEGMENT.shank * heightMm
  const reach = (f: number) => Math.sqrt(T * T + S * S + 2 * T * S * Math.cos((f * Math.PI) / 180))
  return reach(target) - reach(measuredFlexion)
}

export type CheckStatus = 'ok' | 'low' | 'high'
export type CheckKey = 'knee' | 'torso' | 'shoulder' | 'elbow' | 'kops'
export type Advice =
  | 'saddle_up'
  | 'saddle_down'
  | 'bars_lower'
  | 'bars_higher'
  | 'reach_longer'
  | 'reach_shorter'
  | 'saddle_back'
  | 'saddle_forward'
  | 'kops_far'
  | 'video_unsure'

export interface Check {
  key: CheckKey
  value: number
  range: [number, number]
  status: CheckStatus
  advice?: Advice
  /** for saddle advice: how far, mm (already capped to one safe step) */
  amount?: number
  /** the full change the model suggests, mm, before capping */
  total?: number
}

const status = (v: number, [lo, hi]: [number, number]): CheckStatus => (v < lo ? 'low' : v > hi ? 'high' : 'ok')

/** Arm angle band for each goal: the model's own target ± 5° (S). Both run from the trunk to the hand, not to the elbow. */
export function shoulderRange(goal: Goal): [number, number] {
  const c = PROFILES[goal].shoulderAngle
  return [c - 5, c + 5]
}

/** KOPS tolerance, mm. KOPS is itself a starting reference (grade B), so only large offsets are flagged. */
export const KOPS_TOLERANCE: [number, number] = [-15, 15]
/** About as far as a saddle can move on its rails (mm); beyond this a photo or frame problem is more likely. */
export const RAIL_TRAVEL = 30

export function assessBottom(a: BottomAngles, goal: Goal, heightMm: number): Check[] {
  const checks: Check[] = []

  const kr = KNEE_FLEXION_STATIC
  const ks = status(a.kneeFlexion, kr)
  const knee: Check = { key: 'knee', value: a.kneeFlexion, range: kr, status: ks }
  if (ks !== 'ok') {
    // too much bend -> saddle too low -> raise it
    const total = saddleChangeForKnee(a.kneeFlexion, heightMm)
    knee.advice = total > 0 ? 'saddle_up' : 'saddle_down'
    knee.total = Math.round(Math.abs(total))
    knee.amount = Math.min(knee.total, SADDLE_STEP_LIMIT)
  }
  checks.push(knee)

  const tr = PROFILES[goal].torsoAngle
  const ts = status(a.torso, tr)
  checks.push({ key: 'torso', value: a.torso, range: tr, status: ts, advice: ts === 'high' ? 'bars_lower' : ts === 'low' ? 'bars_higher' : undefined })

  const sr = shoulderRange(goal)
  const ss = status(a.shoulder, sr)
  checks.push({ key: 'shoulder', value: a.shoulder, range: sr, status: ss, advice: ss === 'high' ? 'reach_shorter' : ss === 'low' ? 'reach_longer' : undefined })

  const er = ELBOW_FLEXION_RANGE
  const es = status(a.elbowFlexion, er)
  checks.push({ key: 'elbow', value: a.elbowFlexion, range: er, status: es, advice: es === 'low' ? 'reach_shorter' : es === 'high' ? 'reach_longer' : undefined })

  // one asks for a shorter reach and the other for a longer one: no stem does both, so neither is advised
  const reach = checks.filter((c) => c.advice === 'reach_shorter' || c.advice === 'reach_longer')
  if (new Set(reach.map((c) => c.advice)).size > 1) for (const c of reach) c.advice = undefined

  return checks
}

export function assessKops(offsetMm: number): Check {
  const s = status(offsetMm, KOPS_TOLERANCE)
  const far = Math.abs(offsetMm) > RAIL_TRAVEL
  return {
    key: 'kops',
    value: offsetMm,
    range: KOPS_TOLERANCE,
    status: s,
    advice: s === 'ok' ? undefined : far ? 'kops_far' : s === 'high' ? 'saddle_back' : 'saddle_forward',
    amount: s === 'ok' ? undefined : Math.round(Math.abs(offsetMm)),
  }
}

// ---------------------------------------------------------------------------
// One photo, measured carefully: the pose model is run several times on the same photo (as is,
// mirrored, and cropped around the rider). The joints are averaged, and the spread between runs
// tells us how sure the model is. The photo itself is also checked before any advice is given.

export const JOINTS: Joint[] = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'heel', 'toe']

/** Joint positions averaged over several detection runs, plus how far the angles disagreed (°). */
export function fusePasses(passes: SidePoints[]): { points: SidePoints; spread: number } | null {
  if (passes.length === 0) return null
  const points = {} as SidePoints
  for (const j of JOINTS) {
    points[j] = {
      x: passes.reduce((s, p) => s + p[j].x, 0) / passes.length,
      y: passes.reduce((s, p) => s + p[j].y, 0) / passes.length,
    }
  }
  const angles = passes.map(bottomAngles)
  let spread = 0
  for (const k of ['kneeFlexion', 'torso', 'shoulder', 'elbowFlexion'] as const) {
    const vals = angles.map((a) => a[k])
    spread = Math.max(spread, Math.max(...vals) - Math.min(...vals))
  }
  return { points, spread: passes.length > 1 ? spread : Infinity }
}

/** Hip-to-ankle distance as a share of thigh + shank. About 0.97 with the pedal at the bottom. */
export function legExtension(p: SidePoints): number {
  const d = (a: Px, b: Px) => Math.hypot(a.x - b.x, a.y - b.y)
  return d(p.hip, p.ankle) / (d(p.hip, p.knee) + d(p.knee, p.ankle) || 1)
}

/**
 * Forward lean of the hip->ankle line from vertical (°). With the crank straight down the foot sits
 * ahead of the hip by roughly the seat-tube angle: about 10–25°.
 */
export function legLean(p: SidePoints): number {
  return deg(Math.atan2((p.ankle.x - p.hip.x) * facing(p), p.ankle.y - p.hip.y))
}

export type PhotoIssue = 'pedal_not_bottom' | 'crank_not_vertical' | 'not_side_on' | 'unsure' | 'rider_small' | 'joints_faint'

/** Pedal clearly not at the bottom: knee bent past 50°, which no workable saddle height gives. */
export const MIN_LEG_EXTENSION = 0.9
/** Runs disagreeing by more than this (°) means the model is guessing. */
export const MAX_SPREAD = 6

export interface PhotoQuality {
  /** problems that make the knee/saddle numbers meaningless: no advice is given */
  blocking: PhotoIssue[]
  /** problems that make the numbers less exact: advice is given with a caution */
  warnings: PhotoIssue[]
}

/**
 * Checks one photo before trusting it.
 * `farGap`: horizontal distance between the left and right shoulders and hips in the image (px).
 * Seen square from the side they overlap; a camera at an angle pulls them apart.
 */
export function assessPhoto(p: SidePoints, o: { spread: number; farGap: number; minVisibility: number; riderHeightShare: number }): PhotoQuality {
  const blocking: PhotoIssue[] = []
  const warnings: PhotoIssue[] = []
  if (legExtension(p) < MIN_LEG_EXTENSION) blocking.push('pedal_not_bottom')
  else {
    const lean = legLean(p)
    if (lean < -2 || lean > 32) warnings.push('crank_not_vertical')
  }
  const torsoPx = Math.hypot(p.shoulder.x - p.hip.x, p.shoulder.y - p.hip.y)
  if (o.farGap > 0.35 * torsoPx) warnings.push('not_side_on')
  if (o.spread > MAX_SPREAD) warnings.push('unsure')
  if (o.riderHeightShare < 0.4) warnings.push('rider_small')
  if (o.minVisibility < 0.7) warnings.push('joints_faint')
  return { blocking, warnings }
}
