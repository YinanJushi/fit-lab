// Sizing a new bike from a bike the rider already finds comfortable: no body model, only geometry.
import { describe, expect, it } from 'vitest'
import { computeFit } from '../fit'
import { CLOSE_SCORE, evaluateSizes, referenceHands, sizeFlips } from '../sizes'
import type { BodyData } from '../types'

const body: BodyData = { height: 1750, inseam: 810, torso: 520, arm: 600, shoulderWidth: 400, flexibility: 2 }
// Giant TCR (2017, official chart) and Defy, as in calibration.test.ts
const TCR = [
  { label: 'XS', stack: 517, reach: 372, hta: 71, sta: 74.5 }, { label: 'S', stack: 529, reach: 378, hta: 72.5, sta: 73.5 },
  { label: 'M', stack: 545, reach: 383, hta: 73, sta: 73 }, { label: 'ML', stack: 567, reach: 398, hta: 73, sta: 73 },
  { label: 'L', stack: 581, reach: 402, hta: 73, sta: 73 }, { label: 'XL', stack: 595, reach: 412, hta: 73, sta: 72 },
]
const DEFY = [
  { label: 'XS', stack: 523, reach: 365, hta: 71, sta: 74.5 }, { label: 'S', stack: 546, reach: 373, hta: 72, sta: 74 },
  { label: 'M', stack: 567, reach: 377, hta: 72.5, sta: 73.5 }, { label: 'ML', stack: 586, reach: 381, hta: 72.5, sta: 73 },
  { label: 'L', stack: 605, reach: 390, hta: 72.5, sta: 73 }, { label: 'XL', stack: 624, reach: 398, hta: 72.5, sta: 72.5 },
]

describe('sizing from a comfortable bike', () => {
  it('sends a rider back to the same frame when the new bike is the old one', () => {
    for (const s of TCR) {
      const hands = referenceHands(s, { stemLength: 100, stemAngle: -6, spacers: 20 })
      const best = evaluateSizes(TCR, { body, goal: 'race', handsTarget: hands }).find((r) => r.verdict === 'best')!
      const i = TCR.findIndex((x) => x.label === best.label)
      const j = TCR.indexOf(s)
      // the same size, or a neighbour within a stem swap
      expect(Math.abs(i - j)).toBeLessThanOrEqual(1)
    }
  })

  it('reproduces the comfortable hand position on another bike within a few mm', () => {
    const hands = referenceHands(TCR[2], { stemLength: 100, stemAngle: -6, spacers: 20 })
    const rows = evaluateSizes(DEFY, { body, goal: 'endurance', handsTarget: hands })
    const best = rows.find((r) => r.verdict === 'best')!
    expect(best.error).toBeLessThanOrEqual(8)
    // a taller endurance frame needs fewer spacers or a lower stem than the race frame did
    expect(best.spacers + best.stemAngle).toBeLessThan(20 + -6 + 1)
  })

  it('does not depend on the body measurements', () => {
    const hands = referenceHands(TCR[3], { stemLength: 110, stemAngle: -6, spacers: 15 })
    const a = evaluateSizes(DEFY, { body, goal: 'endurance', handsTarget: hands })
    const b = evaluateSizes(DEFY, { body: { ...body, arm: 700, torso: 470 }, goal: 'endurance', handsTarget: hands })
    expect(a.map((r) => [r.label, r.verdict, r.stemLength])).toEqual(b.map((r) => [r.label, r.verdict, r.stemLength]))
  })

  it('drops the body-model posture warnings when the hands come from a real bike', () => {
    const hands = referenceHands(TCR[2], { stemLength: 120, stemAngle: -17, spacers: 0 })
    const r = computeFit({ body: { ...body, flexibility: 0 }, goal: 'race', frame: TCR[2], handsTarget: hands })
    expect(r.warnings.map((w) => w.code)).not.toContain('flexibility_limited')
    expect(r.warnings.map((w) => w.code)).not.toContain('drop_capped')
    expect(r.stemLength).toBe(120)
  })
})

describe('two sizes that would both do', () => {
  it('marks a neighbour within one stem step as close, never a far one', () => {
    for (const goal of ['comfort', 'endurance', 'race'] as const) {
      const rows = evaluateSizes(TCR, { body, goal })
      for (const r of rows.filter((x) => x.close)) {
        expect(r.verdict === 'good' || r.verdict === 'stretch').toBe(true)
      }
    }
    expect(CLOSE_SCORE).toBe(10)
  })
  it('finds a close pair for a rider between two sizes, each with an everyday cockpit', () => {
    const h = referenceHands(TCR[2], { stemLength: 90, stemAngle: -6, spacers: 0 })
    const rows = evaluateSizes(TCR, { body, goal: 'endurance', handsTarget: { x: h.x + 5, y: h.y + 8 } })
    const pair = rows.filter((r) => r.verdict === 'best' || r.close)
    expect(pair.map((r) => r.label)).toEqual(['S', 'M'])
    for (const r of pair.filter((x) => x.close)) expect(Math.abs(r.stemAngle)).toBeLessThanOrEqual(6)
  })
})

describe('is the size pick stable within measuring error', () => {
  it('lists the size each likely error would give', () => {
    const rider = { body: { ...body, torso: 505, arm: 660 }, goal: 'endurance' as const }
    const flips = sizeFlips(DEFY, rider)
    const base = evaluateSizes(DEFY, rider).find((r) => r.verdict === 'best')!.label
    for (const f of flips) expect(f.size).not.toBe(base)
    // the 1 cm inseam case seen in testing: 810 → 820 moves this rider off the base size
    expect(flips.some((f) => f.key === 'inseam')).toBe(true)
  })
  it('says nothing when a reference bike sets the hands', () => {
    const hands = referenceHands(TCR[2], { stemLength: 100, stemAngle: -6, spacers: 20 })
    expect(sizeFlips(DEFY, { body, goal: 'endurance', handsTarget: hands })).toEqual([])
  })
})
