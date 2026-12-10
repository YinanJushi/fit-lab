import { saddleHeight } from '../saddle'
import { describe, expect, it } from 'vitest'
import { handPosition, solveCockpit } from '../cockpit'
import { computeFit } from '../fit'
import { riderPose } from '../rider'
import { saddlePoint } from '../saddle'
import {
  SPACER_STACKS,
  STEM_ANGLES,
  STEM_LENGTHS,
} from '../constants'
import type { BodyData, FitInput, FrameGeometry } from '../types'

const body: BodyData = {
  height: 1750,
  inseam: 810,
  torso: 520,
  arm: 600,
  shoulderWidth: 400,
  flexibility: 2,
}
const frame: FrameGeometry = { stack: 560, reach: 385, hta: 73, sta: 73.5 }
const base: FitInput = { body, goal: 'endurance', frame }

// deterministic PRNG so failures are reproducible
function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296)
}
const pick = <T,>(arr: T[], r: () => number) => arr[Math.floor(r() * arr.length)]

describe('geometry round trip', () => {
  it('recovers stem/spacer params from the hand position they produce', () => {
    const r = rng(42)
    for (let i = 0; i < 50; i++) {
      const p = {
        stemLength: pick(STEM_LENGTHS, r),
        stemAngle: pick(STEM_ANGLES, r),
        spacers: pick(SPACER_STACKS, r),
      }
      const target = handPosition(frame, p)
      const sol = solveCockpit(target, frame, undefined, 0.001)
      expect(sol.error).toBeLessThan(1e-6)
      expect({ stemLength: sol.stemLength, stemAngle: sol.stemAngle, spacers: sol.spacers }).toEqual(p)
    }
  })
})

describe('monotonicity', () => {
  it('aero target hands are lower and farther than comfort for the same rider/bike', () => {
    const comfort = computeFit({ ...base, goal: 'comfort' }).geometry.targetHands
    const aero = computeFit({ ...base, goal: 'aero' }).geometry.targetHands
    expect(aero.y).toBeLessThan(comfort.y)
    expect(aero.x).toBeGreaterThan(comfort.x)
  })
  it('holds through all four goals in order', () => {
    const goals = ['comfort', 'endurance', 'race', 'aero'] as const
    // the most flexible rider, so the flexibility drop limit does not merge race and aero
    const flexible = { ...body, flexibility: 3 as const }
    const hands = goals.map((goal) => computeFit({ ...base, body: flexible, goal }).geometry.targetHands)
    for (let i = 1; i < hands.length; i++) {
      // lower each step; how far forward depends on the arm angle, so only height is ordered
      expect(hands[i].y).toBeLessThan(hands[i - 1].y)
    }
  })
})

describe('flexibility', () => {
  it('clamps torso angle and warns for least flexible + aero', () => {
    const res = computeFit({ ...base, goal: 'aero', body: { ...body, flexibility: 0 } })
    expect(res.torsoAngle).toBeGreaterThan(31.5)
    expect(res.warnings.some((w) => w.code === 'flexibility_limited')).toBe(true)
  })
  it('does not blame flexibility when flexible enough (the hip angle may still limit)', () => {
    const res = computeFit({ ...base, goal: 'aero', body: { ...body, flexibility: 3 } })
    expect(res.warnings.some((w) => w.code === 'flexibility_limited')).toBe(false)
  })
  it('limits the pose directly', () => {
    const pose = riderPose({ ...body, flexibility: 0 }, 'aero', saddlePoint(715, 75), 172.5)
    expect(pose.flexibilityLimited).toBe(true)
  })
})

describe('frame mismatch', () => {
  const small: BodyData = { height: 1600, inseam: 740, torso: 460, arm: 540, shoulderWidth: 360, flexibility: 2 }
  it('flags too_large for a 160cm rider on Reach 420 / Stack 600', () => {
    const res = computeFit({
      body: small,
      goal: 'aero',
      frame: { reach: 420, stack: 600, hta: 73, sta: 73.5 },
    })
    expect(res.frameMismatch).toBe('too_large')
    expect(res.frameChange.reach < 0 || res.frameChange.stack < 0).toBe(true)
  })
  it('flags too_small for a tall rider on a tiny frame', () => {
    const tall: BodyData = { height: 1950, inseam: 910, torso: 600, arm: 700, shoulderWidth: 460, flexibility: 3 }
    const res = computeFit({ body: tall, goal: 'comfort', frame: { reach: 340, stack: 500, hta: 73, sta: 73.5 } })
    expect(res.frameMismatch).toBe('too_small')
  })
  it('does not flag a well-matched frame', () => {
    expect(computeFit(base).frameMismatch).toBeNull()
  })
})

describe('crank correction', () => {
  it('raises saddle by 7.5 mm going from 172.5 to 165 mm cranks', () => {
    expect(saddleHeight(810, 165) - saddleHeight(810, 172.5)).toBeCloseTo(7.5, 5)
  })
  it('baseline equals 0.883 x inseam', () => {
    expect(Math.abs(computeFit(base).saddleHeight - 0.883 * 810)).toBeLessThanOrEqual(0.5)
  })
})

describe('missing optional input', () => {
  it('works without current setup', () => {
    const res = computeFit(base)
    expect(res.comparison).toEqual([])
    expect(Number.isFinite(res.stemLength)).toBe(true)
  })
  it('works with a partial current setup', () => {
    const res = computeFit({ ...base, current: { stemLength: 100 } })
    expect(res.comparison.map((c) => c.key)).toEqual(['stemLength'])
  })
})

describe('other outputs', () => {
  it('warns on an implausible inseam/height ratio', () => {
    const res = computeFit({ ...base, body: { ...body, inseam: 600 } })
    expect(res.warnings.some((w) => w.code === 'inseam_ratio')).toBe(true)
  })
  it('warns when saddle change exceeds 10 mm', () => {
    const res = computeFit({ ...base, current: { saddleHeight: 690 } })
    expect(res.warnings.some((w) => w.code === 'saddle_change_large')).toBe(true)
  })
  it('bar width is a 20 mm step in range, narrower for aero', () => {
    const c = computeFit(base).barWidth
    const a = computeFit({ ...base, goal: 'aero' }).barWidth
    expect(c % 20).toBe(0)
    expect(a).toBeLessThanOrEqual(c)
    expect(c).toBeGreaterThanOrEqual(360)
    expect(c).toBeLessThanOrEqual(460)
  })
  it('crank is a stock size', () => {
    expect([160, 165, 170, 172.5, 175]).toContain(computeFit(base).crankLength)
  })
})

describe('adaptive options', () => {
  it('raises the torso for limited flexion and adds the crank note', () => {
    const plain = computeFit(base)
    const a = computeFit({ ...base, adapt: { limitedFlexion: true } })
    expect(a.torsoAngle).toBeGreaterThanOrEqual(50)
    expect(a.torsoAngle).toBeGreaterThanOrEqual(plain.torsoAngle)
    expect(a.notes).toContain('adapt_flexion')
  })
  it('gives guidance, not a shim number, for a leg length difference', () => {
    const r = computeFit({ ...base, adapt: { legLengthDiff: 6 } })
    expect(r.notes).toContain('adapt_legdiff')
    expect(r.saddleHeight).toBe(computeFit(base).saddleHeight)
  })
  it('does not change the numbers for stability first, only adds a note', () => {
    const s = computeFit({ ...base, adapt: { stability: true } })
    expect(s.saddleHeight).toBe(computeFit(base).saddleHeight)
    expect(s.notes).toContain('adapt_stability')
  })
  it('keeps weight off the hands for reduced upper-limb function', () => {
    const plain = computeFit({ ...base, goal: 'race' })
    const a = computeFit({ ...base, goal: 'race', adapt: { reducedUpperLimb: true } })
    expect(a.torsoAngle).toBeGreaterThan(plain.torsoAngle)
  })
  it('changes nothing when no option is set', () => {
    expect(computeFit({ ...base, adapt: {} })).toEqual(computeFit(base))
  })
})

describe('sourced formulas', () => {
  it('Hamley 109 % is measured from the pedal, so BB-based = 1.09 x inseam - crank', () => {
    expect(Math.abs(computeFit(base).saddleHeightHamley - (1.09 * 810 - 172.5))).toBeLessThanOrEqual(0.5)
  })
  it('LeMond and Hamley agree within ~10 mm for a typical rider', () => {
    const r = computeFit(base)
    expect(Math.abs(r.saddleHeight - r.saddleHeightHamley)).toBeLessThan(10)
  })
  it('the body model puts knee flexion at the bottom of the stroke near 25-35 deg', () => {
    const k = computeFit(base).kneeFlexion
    expect(k).toBeGreaterThanOrEqual(20)
    expect(k).toBeLessThanOrEqual(40)
  })
  it('KOPS gives a plausible effective seat-tube angle', () => {
    const a = computeFit(base).kopsSta
    expect(a).toBeGreaterThan(70)
    expect(a).toBeLessThan(76)
  })
  it('crank is about 20 % of inseam', () => {
    expect(computeFit(base).crankLength).toBe(160)
  })
  it('keeps the hip angle at or above 45 deg', () => {
    for (const goal of ['comfort', 'endurance', 'race', 'aero'] as const)
      expect(computeFit({ ...base, goal, body: { ...body, flexibility: 3 } }).hipAngle).toBeGreaterThanOrEqual(45)
  })
  it('limits saddle-to-hand drop by flexibility', () => {
    const r = computeFit({ ...base, goal: 'race', body: { ...body, flexibility: 1 } })
    expect(r.drop).toBeLessThanOrEqual(30)
  })
})

describe('cockpit sanity against real bikes', () => {
  // 175 cm rider on a typical 56 cm race frame: makers ship 100–110 mm stems on this size
  const rider = { height: 1750, inseam: 810, torso: 520, arm: 600, shoulderWidth: 400, flexibility: 2 as const }
  const race56 = { stack: 565, reach: 395, hta: 73.5, sta: 73.5 }
  it('gives an everyday stem and no frame warning for a race position', () => {
    const r = computeFit({ body: rider, goal: 'race', frame: race56 })
    expect(r.stemLength).toBeGreaterThanOrEqual(100)
    expect(r.stemLength).toBeLessThanOrEqual(120)
    expect(r.frameMismatch).toBeNull()
  })
  it('does not call a slammed stem a frame that is too large', () => {
    const r = computeFit({ body: rider, goal: 'race', frame: race56 })
    if (r.spacers === 0) expect(r.frameMismatch).not.toBe('too_large')
  })
  it('reports how far the frame is off when it does not fit', () => {
    const r = computeFit({ body: rider, goal: 'comfort', frame: race56 })
    expect(r.frameMismatch).toBe('too_small')
    expect(r.frameChange.stack).toBeGreaterThan(0)
  })
  it('gives saddle and hand coordinates from the bottom bracket', () => {
    const r = computeFit({ body: rider, goal: 'race', frame: race56 })
    expect(r.coords.saddle.x).toBeLessThan(0)
    expect(r.coords.hands.x).toBeGreaterThan(400)
  })
})
