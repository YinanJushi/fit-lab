// Turns pose landmarks from one standing, front-facing photo into body measurements.
// The numbers are ESTIMATES: landmarks sit on joints, not on the bony points a tape measure uses, so each value
// is brought to what a tape reads with the averages the engine uses everywhere else (JOINT_MEAN / TAPE_MEAN, A).
// That the landmarks sit on those joints is assumed (S), not checked against measured people.
import { JOINT_MEAN, SEGMENT, SEGMENT_HIP_HEIGHT, TAPE_MEAN } from './constants'

/** MediaPipe pose landmark indices that we use. */
export const LM = {
  nose: 0,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
  lAnkle: 27,
  rAnkle: 28,
  lHeel: 29,
  rHeel: 30,
} as const

export interface Landmark {
  x: number // 0..1 across the image width
  y: number // 0..1 down the image height
  visibility?: number
}

export const POSE_FACTORS = {
  /** nose height as a fraction of standing height */
  noseHeight: 0.925,
  /** hip joint above the crotch, share of height: the same two averages hipHeight() works with */
  hipAboveCrotch: SEGMENT_HIP_HEIGHT - TAPE_MEAN.inseam,
  /** shoulder joint to hip joint → what a tape reads between the bony points */
  torso: TAPE_MEAN.torso / JOINT_MEAN.torso,
  /** shoulder to elbow to wrist → tape to the centre of the fist: the rest, share of height */
  armRest: TAPE_MEAN.arm - SEGMENT.upperArm - SEGMENT.forearm,
  /** biacromial width vs. the distance between the shoulder landmarks */
  shoulderWidth: 1.0,
  /** minimum landmark confidence we accept */
  minVisibility: 0.5,
}

export interface PoseMeasurements {
  inseam: number
  torso: number
  arm: number
  shoulderWidth: number
}

export type PoseProblem =
  | 'not_full_body' // head or feet not visible
  | 'arms_hidden'
  | 'leaning' // shoulders clearly not level
  | 'too_small' // person fills too little of the picture to be accurate
  | 'unsteady' // the frames of a short clip disagree: the person moved

export interface PoseResult {
  measurements: PoseMeasurements | null
  problems: PoseProblem[]
}

const round5 = (v: number) => Math.round(v / 5) * 5

export function measurementsFromPose(
  lm: Landmark[],
  image: { width: number; height: number },
  heightMm: number,
): PoseResult {
  const need = [LM.nose, LM.lShoulder, LM.rShoulder, LM.lHip, LM.rHip, LM.lHeel, LM.rHeel]
  const vis = (i: number) => lm[i]?.visibility ?? 1
  const problems: PoseProblem[] = []
  if (lm.length < 33 || need.some((i) => vis(i) < POSE_FACTORS.minVisibility)) {
    return { measurements: null, problems: ['not_full_body'] }
  }
  const arms = [LM.lElbow, LM.rElbow, LM.lWrist, LM.rWrist]
  if (arms.some((i) => vis(i) < POSE_FACTORS.minVisibility)) problems.push('arms_hidden')

  const px = (i: number) => ({ x: lm[i].x * image.width, y: lm[i].y * image.height })
  const dist = (a: number, b: number) => Math.hypot(px(a).x - px(b).x, px(a).y - px(b).y)
  const mid = (a: number, b: number) => ({ x: (px(a).x + px(b).x) / 2, y: (px(a).y + px(b).y) / 2 })

  const heelY = (px(LM.lHeel).y + px(LM.rHeel).y) / 2
  const noseY = px(LM.nose).y
  const bodyPx = heelY - noseY
  if (bodyPx <= 0) return { measurements: null, problems: ['not_full_body'] }
  if (bodyPx < image.height * 0.5) problems.push('too_small')

  const mmPerPx = (POSE_FACTORS.noseHeight * heightMm) / bodyPx
  if (Math.abs(px(LM.lShoulder).y - px(LM.rShoulder).y) > bodyPx * 0.05) problems.push('leaning')

  const hips = mid(LM.lHip, LM.rHip)
  const shoulders = mid(LM.lShoulder, LM.rShoulder)
  const hipHeight = (heelY - hips.y) * mmPerPx
  const inseam = hipHeight - POSE_FACTORS.hipAboveCrotch * heightMm
  const torso = Math.hypot(shoulders.x - hips.x, shoulders.y - hips.y) * mmPerPx * POSE_FACTORS.torso
  const shoulderWidth = dist(LM.lShoulder, LM.rShoulder) * mmPerPx * POSE_FACTORS.shoulderWidth

  let arm = 0
  if (!problems.includes('arms_hidden')) {
    const side = (s: number, e: number, w: number) => dist(s, e) + dist(e, w)
    const l = side(LM.lShoulder, LM.lElbow, LM.lWrist) * mmPerPx
    const r = side(LM.rShoulder, LM.rElbow, LM.rWrist) * mmPerPx
    arm = (l + r) / 2 + POSE_FACTORS.armRest * heightMm
  }

  return {
    measurements: {
      inseam: round5(inseam),
      torso: round5(torso),
      arm: arm > 0 ? round5(arm) : 0,
      shoulderWidth: round5(shoulderWidth),
    },
    problems,
  }
}

/** Frames of a short standing clip that disagree by more than this (mm, middle half) mean movement. S */
export const STEADY_MM = 15

export interface CombinedResult extends PoseResult {
  /** frames that gave measurements */
  used: number
  /** largest spread (mm, middle half of the frames) among the four measurements */
  spread: number
}

/**
 * Several frames of the same standing pose, combined. Each frame is measured on its own and the
 * median is taken, which removes the frame-to-frame jitter of the landmarks; it cannot remove the
 * fixed offset between a landmark (joint centre) and the bony point a tape measure uses.
 * A problem counts when it shows up in at least half of the frames.
 */
export function combineMeasurements(frames: PoseResult[]): CombinedResult {
  const ok = frames.map((f) => f.measurements).filter((m): m is PoseMeasurements => m !== null)
  const problems = (['not_full_body', 'arms_hidden', 'leaning', 'too_small'] as PoseProblem[]).filter(
    (p) => frames.filter((f) => f.problems.includes(p)).length * 2 >= frames.length,
  )
  if (ok.length === 0) return { measurements: null, problems: problems.length ? problems : ['not_full_body'], used: 0, spread: 0 }
  const med = (v: number[]) => {
    const s = [...v].sort((a, b) => a - b)
    const m = s.length >> 1
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
  }
  const iqr = (v: number[]) => {
    const s = [...v].sort((a, b) => a - b)
    return s.length < 4 ? 0 : s[Math.floor(s.length * 0.75)] - s[Math.floor(s.length * 0.25)]
  }
  const arms = ok.map((m) => m.arm).filter((a) => a > 0)
  const keys = ['inseam', 'torso', 'shoulderWidth'] as const
  const spread = Math.max(...keys.map((k) => iqr(ok.map((m) => m[k]))), arms.length ? iqr(arms) : 0)
  if (ok.length >= 4 && spread > STEADY_MM) problems.push('unsteady')
  return {
    measurements: {
      inseam: round5(med(ok.map((m) => m.inseam))),
      torso: round5(med(ok.map((m) => m.torso))),
      arm: arms.length ? round5(med(arms)) : 0,
      shoulderWidth: round5(med(ok.map((m) => m.shoulderWidth))),
    },
    problems: problems.filter((p) => p !== 'not_full_body'),
    used: ok.length,
    spread,
  }
}
