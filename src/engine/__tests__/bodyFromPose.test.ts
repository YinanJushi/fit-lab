import { describe, expect, it } from 'vitest'
import { LM, measurementsFromPose, type Landmark } from '../bodyFromPose'
import { JOINT_MEAN, SEGMENT, SEGMENT_HIP_HEIGHT, TAPE_MEAN } from '../constants'

/** Builds a front-facing standing figure for a 1750 mm person in a 1000x1500 picture. */
function figure(overrides: Partial<Record<number, Partial<Landmark>>> = {}): Landmark[] {
  const H = 1750
  const W = 1000
  const Hpx = 1500
  const mmPerPx = 1.2 // 1750 mm tall ≈ 1458 px of the 1500 px picture
  const cx = 500
  const floorY = 1480
  const at = (xmm: number, hmm: number): Landmark => ({
    x: (cx + xmm / mmPerPx) / W,
    y: (floorY - hmm / mmPerPx) / Hpx,
    visibility: 1,
  })
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }))
  lm[LM.nose] = at(0, 0.925 * H)
  lm[LM.lShoulder] = at(-200, 0.82 * H)
  lm[LM.rShoulder] = at(200, 0.82 * H)
  lm[LM.lHip] = at(-90, 0.53 * H)
  lm[LM.rHip] = at(90, 0.53 * H)
  lm[LM.lElbow] = at(-230, 0.82 * H - 290)
  lm[LM.rElbow] = at(230, 0.82 * H - 290)
  lm[LM.lWrist] = at(-240, 0.82 * H - 540)
  lm[LM.rWrist] = at(240, 0.82 * H - 540)
  lm[LM.lHeel] = at(-60, 0)
  lm[LM.rHeel] = at(60, 0)
  for (const [k, v] of Object.entries(overrides)) lm[Number(k)] = { ...lm[Number(k)], ...v }
  return lm
}

describe('measurementsFromPose', () => {
  it('recovers plausible measurements for a 1750 mm person', () => {
    const r = measurementsFromPose(figure(), { width: 1000, height: 1500 }, 1750)
    expect(r.problems).toEqual([])
    const m = r.measurements!
    expect(m.shoulderWidth).toBeGreaterThan(380)
    expect(m.shoulderWidth).toBeLessThan(420)
    // hip joint at 0.530 of height, crotch at 0.481
    expect(Math.abs(m.inseam - 842)).toBeLessThanOrEqual(5)
    expect(m.torso).toBeGreaterThan(500)
    expect(m.torso).toBeLessThan(570)
    expect(m.arm).toBeGreaterThan(620)
    expect(m.arm).toBeLessThan(700)
  })
  it('gives an average person the average tape figures, not shorter ones', () => {
    const H = 1750, floor = 1480 / 1500, mm = (h: number) => floor - h / 1.2 / 1500
    const shoulder = SEGMENT_HIP_HEIGHT + JOINT_MEAN.torso, wrist = shoulder - SEGMENT.upperArm - SEGMENT.forearm
    const f = figure(Object.fromEntries([[LM.lShoulder, shoulder], [LM.rShoulder, shoulder], [LM.lHip, SEGMENT_HIP_HEIGHT], [LM.rHip, SEGMENT_HIP_HEIGHT], [LM.lElbow, shoulder - SEGMENT.upperArm], [LM.rElbow, shoulder - SEGMENT.upperArm], [LM.lWrist, wrist], [LM.rWrist, wrist]]
      .map(([k, h]) => [k, { y: mm(h * H)}])))
    for (const k of [LM.lElbow, LM.rElbow, LM.lWrist, LM.rWrist]) f[k].x = f[k === LM.lElbow || k === LM.lWrist ? LM.lShoulder : LM.rShoulder].x
    const m = measurementsFromPose(f, { width: 1000, height: 1500 }, H).measurements!
    for (const k of ['inseam', 'torso', 'arm'] as const) expect(Math.abs(m[k] - TAPE_MEAN[k] * H), k).toBeLessThan(8)
  })
  it('scales with the entered height', () => {
    const a = measurementsFromPose(figure(), { width: 1000, height: 1500 }, 1750).measurements!
    const b = measurementsFromPose(figure(), { width: 1000, height: 1500 }, 1925).measurements!
    expect(b.shoulderWidth).toBeGreaterThan(a.shoulderWidth)
    expect(b.inseam).toBeGreaterThan(a.inseam)
  })
  it('refuses when the feet are not visible', () => {
    const r = measurementsFromPose(
      figure({ [LM.lHeel]: { visibility: 0.1 }, [LM.rHeel]: { visibility: 0.1 } }),
      { width: 1000, height: 1500 },
      1750,
    )
    expect(r.measurements).toBeNull()
    expect(r.problems).toContain('not_full_body')
  })
  it('reports hidden arms and leaning separately', () => {
    const hidden = measurementsFromPose(
      figure({ [LM.lWrist]: { visibility: 0.1 } }),
      { width: 1000, height: 1500 },
      1750,
    )
    expect(hidden.problems).toContain('arms_hidden')
    expect(hidden.measurements!.arm).toBe(0)
    const lean = measurementsFromPose(figure({ [LM.rShoulder]: { y: 0.45 } }), { width: 1000, height: 1500 }, 1750)
    expect(lean.problems).toContain('leaning')
  })
  it('flags a person who fills too little of the picture', () => {
    const small = figure().map((p) => ({ ...p, y: 0.5 + (p.y - 0.5) * 0.4 }))
    const r = measurementsFromPose(small, { width: 1000, height: 1500 }, 1750)
    expect(r.problems).toContain('too_small')
  })
})

import { combineMeasurements, type PoseResult } from '../bodyFromPose'

describe('combining the frames of a short standing clip', () => {
  const frame = (inseam: number, problems: PoseResult['problems'] = []): PoseResult => ({
    measurements: { inseam, torso: 520, arm: 640, shoulderWidth: 400 },
    problems,
  })
  it('takes the median, so one bad frame does not move the result', () => {
    const r = combineMeasurements([frame(800), frame(805), frame(810), frame(900), frame(805)])
    expect(r.measurements!.inseam).toBe(805)
    expect(r.used).toBe(5)
  })
  it('keeps a problem only when most frames show it', () => {
    const r = combineMeasurements([frame(800, ['leaning']), frame(800), frame(800), frame(800)])
    expect(r.problems).not.toContain('leaning')
  })
  it('flags a clip where the person moved', () => {
    const r = combineMeasurements([frame(760), frame(790), frame(820), frame(850), frame(880)])
    expect(r.problems).toContain('unsteady')
  })
  it('gives nothing when no frame could be measured', () => {
    expect(combineMeasurements([{ measurements: null, problems: ['not_full_body'] }]).measurements).toBeNull()
  })
})
