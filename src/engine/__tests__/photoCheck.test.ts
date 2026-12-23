import { describe, expect, it } from 'vitest'
import {
  angleAt, assessBottom, assessKops, assessPhoto, bottomAngles, facing, fusePasses, kopsOffset, legExtension, legLean,
  pickSide, saddleChangeForKnee, shoulderRange,
  type Lm, type SidePoints,
} from '../photoCheck'
import { computeFit } from '../fit'
import { hipAboveSaddle } from '../rider'
import { SADDLE_STEP_LIMIT, SEGMENT } from '../constants'

const H = 1750
const rad = (d: number) => (d * Math.PI) / 180

/** A rider facing right (image y down) with chosen angles, in pixels at 1 px = 1 mm. */
function rider(opts: { knee: number; torso: number; shoulder: number; elbow: number; dir?: 1 | -1 }): SidePoints {
  const dir = opts.dir ?? 1
  const T = SEGMENT.thigh * H
  const S = SEGMENT.shank * H
  const hip = { x: 500, y: 300 }
  // shank straight down from the knee; thigh rotated by the knee flexion
  const knee = { x: hip.x + dir * T * Math.sin(rad(opts.knee)), y: hip.y + T * Math.cos(rad(opts.knee)) }
  const ankle = { x: knee.x, y: knee.y + S }
  const torsoLen = 520
  const shoulder = { x: hip.x + dir * torsoLen * Math.cos(rad(opts.torso)), y: hip.y - torsoLen * Math.sin(rad(opts.torso)) }
  // upper arm direction: rotate the shoulder->hip direction by the shoulder angle, towards the front
  const toHip = Math.atan2(hip.y - shoulder.y, hip.x - shoulder.x)
  // `shoulder` is the angle to the wrist; the bent elbow hangs below that line
  const e = rad(opts.elbow)
  const ua = toHip - dir * (rad(opts.shoulder) - Math.atan2(260 * Math.sin(e), 280 + 260 * Math.cos(e)))
  const elbow = { x: shoulder.x + 280 * Math.cos(ua), y: shoulder.y + 280 * Math.sin(ua) }
  const fa = ua - dir * rad(opts.elbow)
  const wrist = { x: elbow.x + 260 * Math.cos(fa), y: elbow.y + 260 * Math.sin(fa) }
  return { hip, knee, ankle, shoulder, elbow, wrist, heel: { x: ankle.x - dir * 60, y: ankle.y + 40 }, toe: { x: ankle.x + dir * 140, y: ankle.y + 50 } }
}

describe('photo check', () => {
  it('measures joint angles', () => {
    expect(angleAt({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(90)
    const a = bottomAngles(rider({ knee: 30, torso: 45, shoulder: 90, elbow: 20 }))
    expect(a.kneeFlexion).toBeCloseTo(30, 0)
    expect(a.torso).toBeCloseTo(45, 0)
    expect(a.shoulder).toBeCloseTo(90, 0)
    expect(a.elbowFlexion).toBeCloseTo(20, 0)
  })

  it('works for riders facing either way', () => {
    const p = rider({ knee: 30, torso: 45, shoulder: 90, elbow: 20, dir: -1 })
    expect(facing(p)).toBe(-1)
    expect(bottomAngles(p).torso).toBeCloseTo(45, 0)
  })

  it('passes a position inside every range', () => {
    const checks = assessBottom({ kneeFlexion: 30, torso: 45, shoulder: 84, elbowFlexion: 20 }, 'endurance', H)
    expect(checks.every((c) => c.status === 'ok')).toBe(true)
  })

  it('passes the very position the fit recommends, for every goal', () => {
    const body = { height: H, inseam: 840, torso: 535, arm: 695, shoulderWidth: 400, flexibility: 2 as const }
    for (const goal of ['comfort', 'endurance', 'race', 'aero'] as const) {
      const r = computeFit({ body, goal, frame: { stack: 567, reach: 377, hta: 72.5, sta: 73.5 } })
      const { hip, shoulder, targetHands: hand } = { ...r.geometry }
      const joint = { x: hip.x, y: hip.y + hipAboveSaddle(body) }
      const [lo, hi] = shoulderRange(goal)
      const a = angleAt(joint, shoulder, hand)
      expect(a, goal).toBeGreaterThanOrEqual(lo - 2)
      expect(a, goal).toBeLessThanOrEqual(hi)
    }
  })

  it('raises the saddle when the knee bends too much, one safe step at a time', () => {
    const knee = assessBottom({ kneeFlexion: 45, torso: 45, shoulder: 90, elbowFlexion: 20 }, 'endurance', H)[0]
    expect(knee.status).toBe('high')
    expect(knee.advice).toBe('saddle_up')
    expect(knee.total).toBeGreaterThan(SADDLE_STEP_LIMIT)
    expect(knee.amount).toBe(SADDLE_STEP_LIMIT)
  })

  it('lowers the saddle when the leg is too straight', () => {
    expect(saddleChangeForKnee(15, H)).toBeLessThan(0)
    const knee = assessBottom({ kneeFlexion: 15, torso: 45, shoulder: 90, elbowFlexion: 20 }, 'endurance', H)[0]
    expect(knee.advice).toBe('saddle_down')
  })

  it('gives bar and reach advice in the right direction', () => {
    const c = assessBottom({ kneeFlexion: 30, torso: 60, shoulder: 105, elbowFlexion: 5 }, 'race', H)
    expect(c.find((x) => x.key === 'torso')?.advice).toBe('bars_lower')
    expect(c.find((x) => x.key === 'shoulder')?.advice).toBe('reach_shorter')
    expect(c.find((x) => x.key === 'elbow')?.advice).toBe('reach_shorter')
  })
  it('gives no stem advice when shoulder and elbow ask for opposite changes', () => {
    const c = assessBottom({ kneeFlexion: 30, torso: 22, shoulder: 99, elbowFlexion: 35 }, 'endurance', 1750)
    expect(c.filter((x) => x.status !== 'ok').map((x) => x.key)).toEqual(['torso', 'shoulder', 'elbow'])
    expect(c.map((x) => x.advice).filter(Boolean)).toEqual(['bars_higher'])
  })

  it('measures KOPS in mm using the shank length as the ruler', () => {
    const p = rider({ knee: 30, torso: 45, shoulder: 90, elbow: 20 })
    // ball of foot = heel + 0.7 (toe - heel) = ankle + 80; knee is straight above the ankle
    expect(kopsOffset(p, H)).toBeCloseTo(-80, 0)
    expect(assessKops(-80).advice).toBe('kops_far')
    expect(assessKops(-22).advice).toBe('saddle_forward')
    expect(assessKops(22).advice).toBe('saddle_back')
    expect(assessKops(5).status).toBe('ok')
  })

  it('refuses photos where the joints are hidden', () => {
    const lms: Lm[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }))
    expect(pickSide(lms, 100, 100)).toBeNull()
    const clear = lms.map((l, i) => (i % 2 === 1 ? { ...l, visibility: 0.9 } : l))
    expect(pickSide(clear, 100, 100)).not.toBeNull()
  })

  it('averages several detection runs and reports how much they disagree', () => {
    const a = rider({ knee: 30, torso: 45, shoulder: 90, elbow: 20 })
    const b = rider({ knee: 34, torso: 45, shoulder: 90, elbow: 20 })
    const f = fusePasses([a, b])!
    expect(f.spread).toBeCloseTo(4, 0)
    expect(bottomAngles(f.points).kneeFlexion).toBeGreaterThan(30)
    expect(bottomAngles(f.points).kneeFlexion).toBeLessThan(34)
    expect(fusePasses([a])!.spread).toBe(Infinity)
  })

  it('accepts a clean bottom-of-stroke photo', () => {
    const p = rider({ knee: 30, torso: 45, shoulder: 90, elbow: 20 })
    expect(legExtension(p)).toBeGreaterThan(0.95)
    const q = assessPhoto(p, { spread: 2, farGap: 10, minVisibility: 0.95, riderHeightShare: 0.7 })
    expect(q.blocking).toEqual([])
    expect(q.warnings).toEqual([])
  })

  it('refuses a photo where the pedal is not at the bottom', () => {
    // crank level: knee bent ~100°
    const p = rider({ knee: 100, torso: 45, shoulder: 90, elbow: 20 })
    expect(assessPhoto(p, { spread: 2, farGap: 10, minVisibility: 0.95, riderHeightShare: 0.7 }).blocking).toContain('pedal_not_bottom')
  })

  it('warns about an angled camera, a guessing model and a tiny rider', () => {
    const p = rider({ knee: 30, torso: 45, shoulder: 90, elbow: 20 })
    const q = assessPhoto(p, { spread: 9, farGap: 300, minVisibility: 0.5, riderHeightShare: 0.2 })
    expect(q.blocking).toEqual([])
    expect(q.warnings).toEqual(expect.arrayContaining(['not_side_on', 'unsure', 'rider_small', 'joints_faint']))
  })

  it('measures how far forward the foot is from the hip', () => {
    expect(legLean(rider({ knee: 30, torso: 45, shoulder: 90, elbow: 20 }))).toBeGreaterThan(5)
    expect(legLean(rider({ knee: 30, torso: 45, shoulder: 90, elbow: 20, dir: -1 }))).toBeGreaterThan(5)
  })
})
