// Reads a riding position from a side-on video on a trainer, the way a fitter's 2D video analysis
// does (Ferrer-Roca et al. 2011: one camera square to the bike, many pedal strokes). Instead of one
// photo timed by hand, every stroke in the clip is found automatically and the medians are used.
// The joints come from markerless pose detection (MediaPipe), so absolute angles carry a sizeable
// error: small departures from a band are reported but not acted on (VIDEO_ANGLE_MARGIN).
import { KNEE_FLEXION_DYNAMIC, SADDLE_STEP_LIMIT, VIDEO_ANGLE_MARGIN } from './constants'
import {
  angleAt, assessBottom, bottomAngles, saddleChangeForKnee,
  type Check, type CheckStatus, type SidePoints,
} from './photoCheck'
import type { Goal } from './types'

export interface RideFrame {
  /** seconds from the start of the clip */
  t: number
  /** near-side joints in pixels, null when the rider was not found in this frame */
  p: SidePoints | null
  /** horizontal gap between the left and right shoulders/hips (px): large when filmed at an angle */
  farGap?: number
  /** weakest confidence among the joints used */
  vis?: number
}

export type RideIssue =
  | 'too_short' // fewer than MIN_CYCLES strokes found
  | 'no_rhythm' // no steady pedalling found at all
  | 'missed_frames' // the rider was lost in many frames
  | 'not_side_on'
  | 'joints_faint'
  | 'unsteady' // knee readings vary a lot from stroke to stroke

export interface RideAnalysis {
  /** pedal strokes used */
  cycles: number
  /** pedalling cadence, rpm */
  cadence: number
  /** frames per pedal stroke actually analysed */
  framesPerCycle: number
  /** knee flexion at its straightest point in each stroke (°): median and the spread between strokes */
  knee: { median: number; lo: number; hi: number }
  /** knee flexion at the top of the stroke (°) */
  kneeTop: number
  /** ankle angle (knee–ankle–toe, °) at the straightest point; compared only between videos */
  ankle: number
  /** smallest hip angle (shoulder–hip–knee, °) in each stroke, median; compared only between videos */
  hipClosed: number
  /** checks against the target bands: knee (dynamic), torso, shoulder, elbow */
  checks: Check[]
  /** index into the frames of the stroke closest to the median knee reading, for the picture */
  sample: number
  issues: RideIssue[]
  /** no advice can be trusted */
  blocking: boolean
}

/** Strokes needed before a median means anything. S */
export const MIN_CYCLES = 5
/** Fewer frames per stroke than this and the straightest point can fall between frames. S */
export const MIN_FRAMES_PER_CYCLE = 8

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const quantile = (v: number[], q: number) => {
  const s = [...v].sort((a, b) => a - b)
  const i = (s.length - 1) * q
  const lo = Math.floor(i)
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo)
}

/** Knee flexion (0 = straight) in each frame; null where the rider was not found. */
export function kneeSeries(frames: RideFrame[]): (number | null)[] {
  return frames.map((f) => (f.p ? 180 - angleAt(f.p.hip, f.p.knee, f.p.ankle) : null))
}

/** Fills short gaps by holding the last value, then a 3-frame median to remove single-frame jumps. */
function clean(x: (number | null)[]): (number | null)[] {
  const out = [...x]
  return out.map((v, i) => {
    const w = [out[i - 1], v, out[i + 1]].filter((n): n is number => n !== null && n !== undefined)
    return v === null ? null : w.length === 3 ? median(w) : v
  })
}

/**
 * Pedal stroke length in frames, from the autocorrelation of the knee angle: the lag at which the
 * signal best matches itself, between 30 and 150 rpm. Null when nothing repeats.
 */
export function strokeLength(knee: (number | null)[], fps: number): number | null {
  const vals = knee.filter((v): v is number => v !== null)
  if (vals.length < fps) return null
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length
  const x = knee.map((v) => (v === null ? null : v - mean))
  const corr = (lag: number) => {
    let s = 0, a = 0, b = 0
    for (let i = 0; i + lag < x.length; i++) {
      const p = x[i], q = x[i + lag]
      if (p === null || q === null) continue
      s += p * q
      a += p * p
      b += q * q
    }
    return a && b ? s / Math.sqrt(a * b) : 0
  }
  const minLag = Math.max(2, Math.floor((fps * 60) / 150))
  const maxLag = Math.min(x.length - 2, Math.ceil((fps * 60) / 30))
  let best = -1, at = 0
  for (let lag = minLag; lag <= maxLag; lag++) {
    const c = corr(lag)
    // the first strong peak is the stroke; later peaks are whole multiples of it
    if (c > best + 0.02) { best = c; at = lag }
    else if (best > 0.5 && c < best - 0.2) break
  }
  return best >= 0.4 ? at : null
}

/** Frames where the knee is straightest, one per stroke. */
export function extensionFrames(knee: (number | null)[], stroke: number): number[] {
  const w = Math.max(1, Math.round(stroke * 0.35))
  const out: number[] = []
  for (let i = 0; i < knee.length; i++) {
    const v = knee[i]
    if (v === null) continue
    let isMin = true
    for (let j = Math.max(0, i - w); j <= Math.min(knee.length - 1, i + w); j++) {
      const q = knee[j]
      if (j !== i && q !== null && (q < v || (q === v && j < i))) { isMin = false; break }
    }
    // a stroke cut off at either end of the clip cannot be trusted
    if (isMin && i - w >= 0 && i + w < knee.length) out.push(i)
  }
  return out
}

const statusOf = (v: number, [lo, hi]: [number, number]): CheckStatus => (v < lo ? 'low' : v > hi ? 'high' : 'ok')

/** Knee check for a video: the dynamic band, and saddle advice only well outside it. */
export function kneeCheck(flexion: number, heightMm: number): Check {
  const range = KNEE_FLEXION_DYNAMIC
  const status = statusOf(flexion, range)
  const c: Check = { key: 'knee', value: flexion, range, status }
  if (status === 'ok') return c
  const off = status === 'high' ? flexion - range[1] : range[0] - flexion
  if (off < VIDEO_ANGLE_MARGIN) {
    c.advice = 'video_unsure'
    return c
  }
  const total = saddleChangeForKnee(flexion, heightMm, (range[0] + range[1]) / 2)
  c.advice = total > 0 ? 'saddle_up' : 'saddle_down'
  c.total = Math.round(Math.abs(total))
  c.amount = Math.min(c.total, SADDLE_STEP_LIMIT)
  return c
}

export function analyseRide(frames: RideFrame[], fps: number, goal: Goal, heightMm: number): RideAnalysis | null {
  const issues: RideIssue[] = []
  const found = frames.filter((f) => f.p).length
  if (found < frames.length * 0.8) issues.push('missed_frames')
  const knee = clean(kneeSeries(frames))
  const stroke = strokeLength(knee, fps)
  if (stroke === null) return null
  const ext = extensionFrames(knee, stroke)
  if (ext.length < 2) return null

  const kneeAt = ext.map((i) => knee[i]!)
  const ankleAt = ext.map((i) => angleAt(frames[i].p!.knee, frames[i].p!.ankle, frames[i].p!.toe))
  // between one straight-knee point and the next: the top of the stroke and the most closed hip
  const tops: number[] = []
  const hips: number[] = []
  for (let k = 0; k + 1 < ext.length; k++) {
    let top = -Infinity, hip = Infinity
    for (let i = ext[k]; i <= ext[k + 1]; i++) {
      const p = frames[i].p
      if (!p || knee[i] === null) continue
      top = Math.max(top, knee[i]!)
      hip = Math.min(hip, angleAt(p.shoulder, p.hip, p.knee))
    }
    if (Number.isFinite(top)) tops.push(top)
    if (Number.isFinite(hip)) hips.push(hip)
  }

  // the upper body barely moves: medians over every frame
  const upper = frames.filter((f) => f.p).map((f) => bottomAngles(f.p!))
  const torso = median(upper.map((a) => a.torso))
  const shoulder = median(upper.map((a) => a.shoulder))
  const elbow = median(upper.map((a) => a.elbowFlexion))

  const kMed = median(kneeAt)
  const lo = quantile(kneeAt, 0.25)
  const hi = quantile(kneeAt, 0.75)
  if (ext.length < MIN_CYCLES) issues.push('too_short')
  if (hi - lo > 8) issues.push('unsteady')
  const gaps = frames.map((f) => f.farGap).filter((g): g is number => g !== undefined)
  const torsoPx = median(frames.filter((f) => f.p).map((f) => Math.hypot(f.p!.shoulder.x - f.p!.hip.x, f.p!.shoulder.y - f.p!.hip.y)))
  if (gaps.length && median(gaps) > 0.35 * torsoPx) issues.push('not_side_on')
  const vis = frames.map((f) => f.vis).filter((v): v is number => v !== undefined)
  if (vis.length && median(vis) < 0.7) issues.push('joints_faint')

  // same torso / shoulder / elbow bands as the photo check; the knee uses the dynamic band
  const upperChecks = assessBottom({ kneeFlexion: kMed, torso, shoulder, elbowFlexion: elbow }, goal, heightMm).filter((c) => c.key !== 'knee')
    // markerless angles: a small miss is within the error, so it is reported but not acted on
    .map((c) => {
      const off = c.status === 'high' ? c.value - c.range[1] : c.status === 'low' ? c.range[0] - c.value : 0
      return c.status !== 'ok' && off < VIDEO_ANGLE_MARGIN ? { ...c, advice: 'video_unsure' as const } : c
    })
  const sample = ext.reduce((best, i) => (Math.abs(knee[i]! - kMed) < Math.abs(knee[best]! - kMed) ? i : best), ext[0])

  return {
    cycles: ext.length,
    cadence: Math.round((60 * fps) / stroke),
    framesPerCycle: stroke,
    knee: { median: kMed, lo, hi },
    kneeTop: tops.length ? median(tops) : NaN,
    ankle: median(ankleAt),
    hipClosed: hips.length ? median(hips) : NaN,
    checks: [kneeCheck(kMed, heightMm), ...upperChecks],
    sample,
    issues,
    blocking: ext.length < MIN_CYCLES || stroke < MIN_FRAMES_PER_CYCLE || found < frames.length * 0.6,
  }
}
