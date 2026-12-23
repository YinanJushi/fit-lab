import { saddleHeight } from '../saddle'
import { describe, expect, it } from 'vitest'
import { handPosition, solveCockpit } from '../cockpit'
import { computeFit } from '../fit'
import { riderPose } from '../rider'
import { saddlePoint } from '../saddle'
import {
  HOOD_UP,
  SPACER_STACKS,
  STEM_ANGLES,
  STEM_LENGTHS,
} from '../constants'
import type { BodyData, FitInput, FrameGeometry } from '../types'

const body: BodyData = {
  height: 1750, inseam: 840, torso: 535, arm: 695,
  shoulderWidth: 400,
  flexibility: 2,
}
const frame: FrameGeometry = { stack: 560, reach: 385, hta: 73, sta: 73.5 }
const base: FitInput = { body, goal: 'endurance', frame }
/** the average person of 175 cm by tape (ANSUR II means), as in calibration.test.ts */
const average175: BodyData = {
  height: 1750, inseam: 842, torso: 534, arm: 695, shoulderWidth: 400, flexibility: 2,
}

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
  it('never gets higher through the four goals', () => {
    const goals = ['comfort', 'endurance', 'race', 'aero'] as const
    // race and aero may meet at the drop cap, so the order is non-increasing
    const flexible = { ...body, flexibility: 3 as const }
    const hands = goals.map((goal) => computeFit({ ...base, body: flexible, goal }).geometry.targetHands)
    for (let i = 1; i < hands.length; i++) {
      // how far forward depends on the arm angle, so only height is ordered
      expect(hands[i].y).toBeLessThanOrEqual(hands[i - 1].y + 1e-9)
    }
    expect(hands[3].y).toBeLessThan(hands[0].y)
  })
})

describe('flexibility', () => {
  it('clamps torso angle and warns for least flexible + aero', () => {
    const res = computeFit({ ...base, goal: 'aero', body: { ...body, flexibility: 0 } })
    expect(res.torsoAngle).toBeGreaterThan(31.5)
    expect(res.warnings.some((w) => w.code === 'flexibility_limited')).toBe(true)
  })
  it('does not blame flexibility for the most flexible rider; the general cap applies instead', () => {
    const res = computeFit({ ...base, goal: 'aero', body: { ...body, flexibility: 3 } })
    expect(res.warnings.some((w) => w.code === 'flexibility_limited')).toBe(false)
    // mean + 1 SD of 50 measured riders: 16.6 % of saddle height
    expect(res.drop).toBeLessThanOrEqual(0.166 * res.saddleHeight + 1)
  })
  it('measures the drop to the bar, not to the hand on the hoods', () => {
    // flexibility 1 on a race goal allows mean − 1 SD; the bar is HOOD_UP below the hand
    const res = computeFit({ ...base, goal: 'race', body: { ...body, flexibility: 1 } })
    expect(res.drop).toBeLessThanOrEqual(0.094 * res.saddleHeight + 1)
    expect(Math.abs(res.geometry.saddle.y - res.geometry.targetHands.y - (res.drop - HOOD_UP))).toBeLessThanOrEqual(1)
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
    // an average 175 cm rider on Giant's size M endurance frame (made for 173–178 cm)
    const r = computeFit({ body: average175, goal: 'endurance', frame: { stack: 567, reach: 377, hta: 72.5, sta: 73.5 } })
    expect(r.frameMismatch).toBeNull()
  })
})

describe('crank correction', () => {
  it('raises saddle by 7.5 mm going from 172.5 to 165 mm cranks', () => {
    expect(saddleHeight(810, 165) - saddleHeight(810, 172.5)).toBeCloseTo(7.5, 5)
  })
  it('short legs get Hamley, long legs LeMond (Millour et al. 2021), with no jump between them', () => {
    expect(saddleHeight(740)).toBeCloseTo(1.09 * 740 - 172.5, 6)
    expect(saddleHeight(900)).toBeCloseTo(0.883 * 900, 6)
    for (let i = 650; i < 950; i++) expect(saddleHeight(i + 1) - saddleHeight(i)).toBeLessThan(1.1)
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
    // never a lower bar than without the option
    expect(a.drop).toBeLessThanOrEqual(plain.drop)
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
    expect(computeFit(base).saddleFormulas[1]).toBeCloseTo(1.09 * 840 - 172.5, 6)
  })
  it('LeMond and Hamley agree within ~10 mm for a typical rider', () => {
    const r = computeFit(base)
    expect(Math.abs(r.saddleFormulas[0] - r.saddleFormulas[1])).toBeLessThan(10)
  })
  it('the saddle sits at a plausible effective seat-tube angle', () => {
    const a = computeFit(base).effectiveSta
    expect(a).toBeGreaterThan(70)
    expect(a).toBeLessThan(76)
  })
  it('crank is about 20 % of inseam', () => {
    expect(computeFit(base).crankLength).toBe(170)
  })
  it('keeps the hip angle at or above 45 deg', () => {
    for (const goal of ['comfort', 'endurance', 'race', 'aero'] as const)
      expect(computeFit({ ...base, goal, body: { ...body, flexibility: 3 } }).hipAngle).toBeGreaterThanOrEqual(45)
  })
  it('limits saddle-to-hand drop by flexibility', () => {
    const r = computeFit({ ...base, goal: 'race', body: { ...body, flexibility: 1 } })
    expect(r.drop).toBeLessThanOrEqual(0.094 * r.saddleHeight + 1)
  })
})

describe('cockpit sanity against real bikes', () => {
  // average 175 cm rider on a Tarmac SL8 56 (Specialized ships it with a 100 mm stem).
  // The size charts themselves are checked in calibration.test.ts.
  const rider = average175
  const race56 = { stack: 565, reach: 395, hta: 73.5, sta: 73.5 }
  it('gives an everyday stem and no frame warning for a race position', () => {
    const r = computeFit({ body: rider, goal: 'race', frame: race56 })
    expect(r.stemLength).toBeGreaterThanOrEqual(90)
    expect(r.stemLength).toBeLessThanOrEqual(130)
    expect(r.frameMismatch).toBeNull()
  })
  it('does not call a slammed stem a frame that is too large', () => {
    const r = computeFit({ body: rider, goal: 'race', frame: race56 })
    if (r.spacers === 0) expect(r.frameMismatch).not.toBe('too_large')
  })
  it('reports how far the frame is off when it does not fit', () => {
    // a comfort position on a small race frame needs more stack than it has
    const r = computeFit({ body: rider, goal: 'comfort', frame: { stack: 514, reach: 375, hta: 71.75, sta: 75.5 } })
    expect(r.frameMismatch).toBe('too_small')
    expect(r.frameChange.stack).toBeGreaterThan(0)
  })
  it('gives saddle and hand coordinates from the bottom bracket', () => {
    const r = computeFit({ body: rider, goal: 'race', frame: race56 })
    expect(r.coords.saddle.x).toBeLessThan(0)
    expect(r.coords.hands.x).toBeGreaterThan(400)
  })
})

describe('second review fixes', () => {
  it('keeps stem figures when the frame is only at the edge of the range', () => {
    // comfort on a 56 race frame: reachable with a rising stem and tall spacers
    const r = computeFit({ body: average175, goal: 'comfort', frame: { stack: 565, reach: 395, hta: 73.5, sta: 73.5 } })
    if (r.frameMismatch !== null) expect(r.reachable).toBe(r.cockpitError <= 15)
  })
  it('gives the bar centre as well as the hands', () => {
    const r = computeFit({ body: average175, goal: 'endurance', frame: { stack: 567, reach: 377, hta: 72.5, sta: 73.5 } })
    expect(r.coords.bar.y).toBeLessThan(r.coords.hands.y)
    expect(r.coords.bar.x).toBeLessThan(r.coords.hands.x)
  })
  it('caps the drop for comfort riders at 6 % of saddle height and for everyone at what flexible riders were measured at', () => {
    for (const flexibility of [0, 1, 2, 3] as const) {
      const b = { ...average175, flexibility }
      expect(computeFit({ body: b, goal: 'comfort', frame }).drop).toBeLessThanOrEqual(0.058 * 743 + 1)
      expect(computeFit({ body: b, goal: 'aero', frame }).drop).toBeLessThanOrEqual(0.166 * 743 + 1)
    }
  })
  it('ranks a size that needs a 130 mm, +17° stem below an everyday one', async () => {
    const { evaluateSizes } = await import('../sizes')
    const tarmac = [
      { label: '44', stack: 501, reach: 366, hta: 70.5, sta: 75.5 }, { label: '49', stack: 514, reach: 375, hta: 71.75, sta: 75.5 },
      { label: '52', stack: 527, reach: 380, hta: 72.5, sta: 74 }, { label: '54', stack: 544, reach: 384, hta: 73, sta: 74 },
      { label: '56', stack: 565, reach: 395, hta: 73.5, sta: 73.5 }, { label: '58', stack: 591, reach: 402, hta: 73.5, sta: 73.5 },
      { label: '61', stack: 612, reach: 408, hta: 74, sta: 73 },
    ]
    const rows = evaluateSizes(tarmac, { body: average175, goal: 'endurance' })
    const best = rows.find((r) => r.verdict === 'best')!
    expect(['54', '56', '58']).toContain(best.label)
    expect(rows.find((r) => r.label === '44')!.verdict).not.toBe('good')
  })
})

describe("rider's own crank and seatpost", () => {
  it('works the rail figure out for the post on the bike', () => {
    const picked = computeFit(base)
    for (const post of [0, 15, 20, 25]) {
      const own = computeFit({ ...base, current: { seatpostSetback: post } })
      expect(own.seatpostOwn).toBe(true)
      expect(own.seatpostSetback).toBe(post)
      // post + rail = setback, and the saddle ends up in the same place, or at the end of the rails just short of it
      expect(own.seatpostSetback + own.railOffset).toBeCloseTo(own.saddleSetback, 6)
      if (Math.abs(own.railOffset) < 15 - 1e-6) expect(own.saddleSetback).toBeCloseTo(picked.saddleSetback, 6)
      else expect(Math.abs(own.saddleSetback - picked.saddleSetback)).toBeLessThanOrEqual(0.023 * own.saddleHeight + 1)
    }
    expect(picked.seatpostOwn).toBe(false)
  })

  it('suggests another post only when the rider’s post leaves the rail out of range', () => {
    const r = computeFit({ ...base, current: { seatpostSetback: 0 } })
    if (Math.abs(r.railOffset) > 15) expect(r.seatpostSuggested).not.toBeNull()
    else expect(r.seatpostSuggested).toBeNull()
  })

  it('uses the entered crank for saddle height, and says when it assumed one', () => {
    const none = computeFit(base)
    const c170 = computeFit({ ...base, current: { crankLength: 170 } })
    expect(none.crankGiven).toBe(false)
    expect(none.crankUsed).toBe(172.5)
    expect(c170.crankGiven).toBe(true)
    expect(c170.crankUsed).toBe(170)
    // shorter crank -> pedal at the bottom is higher -> saddle 2.5 mm higher (LeMond)
    expect(Math.abs(c170.saddleHeight - none.saddleHeight - 2.5)).toBeLessThanOrEqual(0.5)
    // the crank is never offered as a current -> recommended change
    expect(c170.comparison.find((c) => c.key === 'crankLength')).toBeUndefined()
  })
})

describe('pro fit report terms', () => {
  it('reads every line off the fit points, and the lines agree with each other', async () => {
    const { proReport } = await import('../report')
    const input: FitInput = { ...base, current: { saddleLength: 245, barReach: 75 } }
    const r = computeFit(input)
    const rep = proReport(input, r)
    const v = (k: string) => rep.rows.find((x) => x.key === k)!.value as number
    const pair = (k: string) => rep.rows.find((x) => x.key === k)!.value as [number, number]
    expect(rep.saddleGiven).toBe(true)
    expect(rep.barGiven).toBe(true)
    // nose sits half a saddle ahead of the saddle point
    expect(Math.abs(v('saddleSetback') - (r.geometry.saddle.x + 122.5))).toBeLessThanOrEqual(0.5)
    // saddle-to-bar reach + setback = bar reach from the BB
    expect(Math.abs(v('handlebarReach') + v('saddleSetback') - pair('barStackReach')[1])).toBeLessThanOrEqual(1)
    // the hands sit bar reach + hood offset ahead of the bar
    expect(Math.abs(v('bbToGrip') - pair('barStackReach')[1] - 75 - 25)).toBeLessThanOrEqual(1)
    expect(v('barReach')).toBe(75)
    expect(pair('frameStackReach')).toEqual([frame.stack, frame.reach])
    // drop runs to the bar top (centre + 16 mm), minus = bar below the saddle, as in the reports
    expect(Math.abs(v('handlebarDrop') - (r.geometry.stemClamp.y + 16 - r.geometry.saddle.y))).toBeLessThanOrEqual(0.5)
    // hood lines stay estimates even with everything given: the hand position on the hoods is modelled
    for (const k of ['gripReach', 'gripDrop', 'bbToGrip']) expect(rep.rows.find((x) => x.key === k)!.status).toBe('estimated')
  })

  it('marks the nose-based lines as estimates when the saddle is not given', async () => {
    const { proReport } = await import('../report')
    const rep = proReport(base, computeFit(base))
    expect(rep.rows.find((x) => x.key === 'gripReach')!.status).toBe('estimated')
    expect(rep.rows.find((x) => x.key === 'saddleAngle')!.status).toBe('reference')
  })
})
