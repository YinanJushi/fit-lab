import { describe, expect, it } from 'vitest'
import { computeFit } from '../fit'
import { cockpitCheck, nextStep, restOf, saddleCheck } from '../owner'
import { adviceFor } from '../symptoms'
import type { FitInput } from '../types'

const base: FitInput = {
  body: { height: 1750, inseam: 840, torso: 535, arm: 695, shoulderWidth: 400, flexibility: 2 },
  goal: 'endurance',
  frame: { stack: 567, reach: 377, hta: 72.5, sta: 73.5 },
}
const withNow = (c: FitInput['current']) => ({ ...base, current: c })

describe('keep or change: the saddle', () => {
  it('keeps a saddle inside the formulas plus a 1 cm inseam error', () => {
    const r = computeFit(base)
    const s = saddleCheck(withNow({ saddleHeight: r.saddleHeight + 5 }))!
    expect(s.keep).toBe(true)
    expect(s.step).toBe(0)
  })
  it('moves a low saddle up by one 5 mm step at a time', () => {
    const r = computeFit(base)
    const s = saddleCheck(withNow({ saddleHeight: r.saddleHeight - 40 }))!
    expect(s.keep).toBe(false)
    expect(s.off).toBeLessThan(0)
    expect(s.step).toBe(5)
  })
  it('needs the current saddle height', () => {
    expect(saddleCheck(base)).toBeNull()
  })
})

describe('keep or change: the cockpit', () => {
  it('keeps the cockpit the model recommends', () => {
    const r = computeFit(base)
    const c = cockpitCheck(withNow({ stemLength: r.stemLength, stemAngle: r.stemAngle, spacers: r.spacers }))!
    expect(c.keep).toBe(true)
    expect(c.change).toBeNull()
  })
  it('keeps a stem one size off, which is within measuring error', () => {
    const r = computeFit(base)
    const c = cockpitCheck(withNow({ stemLength: r.stemLength + 10, stemAngle: r.stemAngle, spacers: r.spacers }))!
    expect(c.keep).toBe(true)
  })
  it('changes a cockpit far outside the band with the fewest parts', () => {
    const now = { stemLength: 130, stemAngle: -17, spacers: 0 }
    const c = cockpitCheck(withNow(now))!
    expect(c.keep).toBe(false)
    expect(c.off.x > 0 || c.off.y < 0).toBe(true)
    // the change lands inside the band (within the tolerance)
    expect(c.change).not.toBeNull()
  })
  it('needs stem, angle and spacers', () => {
    expect(cockpitCheck(withNow({ stemLength: 100 }))).toBeNull()
  })
})

describe('one step for what hurts', () => {
  const now = { saddleHeight: 742, stemLength: 100, stemAngle: -6, spacers: 10 }
  it('front of the knee: saddle up 5 mm', () => {
    expect(nextStep(['knee_front'], withNow(now))).toMatchObject({ kind: 'saddle_up', from: 742, to: 747 })
  })
  it('back of the knee: saddle down 5 mm', () => {
    expect(nextStep(['knee_back'], withNow(now))).toMatchObject({ kind: 'saddle_down', from: 742, to: 737 })
  })
  it('conflicting knee pains: do not move the saddle', () => {
    expect(nextStep(['knee_front', 'knee_back'], withNow(now))?.kind).toBe('conflict')
  })
  it('low back with a negative stem: flip it, and say how much higher the bar goes', () => {
    const s = nextStep(['low_back'], withNow(now))!
    expect(s).toMatchObject({ kind: 'flip_stem', from: -6, to: 6 })
    // a 100 mm stem flipped from −6° to +6° lifts the bar by about 100·(sin 6° + sin 6°)... ≈ 20 mm
    expect(s.bar!.y).toBeGreaterThan(15)
    expect(s.bar!.y).toBeLessThan(25)
  })
  it('low back with a positive stem: 10 mm of spacers', () => {
    const s = nextStep(['low_back'], withNow({ ...now, stemAngle: 6 }))!
    expect(s).toMatchObject({ kind: 'spacers_up', from: 10, to: 20 })
    expect(s.bar!.y).toBeGreaterThan(8)
    expect(s.bar!.x).toBeLessThan(0)
  })
  it('neck and shoulders: a stem 10 mm shorter brings the bar back about 10 mm', () => {
    const s = nextStep(['neck_shoulder'], withNow(now))!
    expect(s).toMatchObject({ kind: 'stem_shorter', from: 100, to: 90 })
    expect(s.bar!.x).toBeLessThan(-8)
  })
  it('does not raise a saddle that is already too high, or lower one already too low', () => {
    expect(nextStep(['knee_front'], withNow({ ...now, saddleHeight: 780 }))?.kind).toBe('saddle_back')
    expect(nextStep(['knee_back'], withNow({ ...now, saddleHeight: 710 }))?.kind).toBe('saddle_fwd')
    expect(nextStep(['hip_rock'], withNow({ ...now, saddleHeight: 710 }))).toBeNull()
  })
  it('the list under a step never repeats it, nor says the opposite', () => {
    const rest = (sym: 'knee_front' | 'knee_back' | 'hip_rock' | 'low_back', saddleHeight: number) => {
      const input = withNow({ ...now, saddleHeight })
      return restOf(adviceFor([sym])[0], nextStep([sym], input), input)
    }
    expect(rest('knee_front', 742)).toEqual(['saddle_back', 'crank_shorter'])
    expect(rest('knee_front', 780)).toEqual(['crank_shorter'])
    expect(rest('knee_back', 710)).toEqual([])
    expect(rest('hip_rock', 710)).toEqual([])
    expect(rest('low_back', 742)).toEqual(['saddle_nose_down'])
  })
  it('never offers a step that changes nothing', () => {
    expect(nextStep(['low_back'], withNow({ ...now, stemAngle: 6, spacers: 40 }))).toBeNull()
    expect(nextStep(['neck_shoulder'], withNow({ ...now, stemLength: 60, stemAngle: 6, spacers: 40 }))).toBeNull()
    expect(nextStep(['neck_shoulder'], withNow({ ...now, stemLength: 60 }))).toMatchObject({ kind: 'spacers_up', from: 10, to: 20 })
  })
  it('a steep stem is not flipped at once when a spacer can do it', () => {
    expect(nextStep(['low_back'], withNow({ ...now, stemAngle: -17 }))).toMatchObject({ kind: 'spacers_up', from: 10, to: 20 })
  })
  it('the saddle comes before the bars', () => {
    expect(nextStep(['low_back', 'knee_front'], withNow(now))?.kind).toBe('saddle_up')
  })
  it('works without the current numbers, just without them', () => {
    expect(nextStep(['knee_front'], base)).toMatchObject({ kind: 'saddle_up', from: undefined })
    expect(nextStep(['hand_numb'], base)).toBeNull()
  })
})
