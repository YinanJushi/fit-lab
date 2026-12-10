// Calibration against makers' own size charts: rider height range, frame geometry and stock stem,
// all from the same official page. The body is built from height alone with the Drillis & Contini
// proportions the engine already uses, so nothing here is tuned to one person.
//
// Source: giant-bicycles.com/int, "Sizing guide and geometry" for Defy Advanced 1 (2017) and
// TCR Advanced 1 (2017), read 10 Dec 2026.
import { describe, expect, it } from 'vitest'
import { SEGMENT } from '../constants'
import { computeFit } from '../fit'
import type { Goal } from '../types'

// size, rider height min/max (cm), stack, reach, head angle, seat angle, stock stem (mm)
type Size = [string, number, number, number, number, number, number, number]
const DEFY: Size[] = [
  ['XS', 157, 167, 523, 365, 71, 74.5, 80], ['S', 167, 173, 546, 373, 72, 74, 90], ['M', 173, 178, 567, 377, 72.5, 73.5, 110],
  ['ML', 178, 183, 586, 381, 72.5, 73, 110], ['L', 183, 188, 605, 390, 72.5, 73, 110], ['XL', 188, 193, 624, 398, 72.5, 72.5, 120],
]
const TCR: Size[] = [
  ['XS', 157, 167, 517, 372, 71, 74.5, 80], ['S', 167, 173, 529, 378, 72.5, 73.5, 90], ['M', 173, 178, 545, 383, 73, 73, 100],
  ['ML', 178, 183, 567, 398, 73, 73, 110], ['L', 183, 188, 581, 402, 73, 73, 110], ['XL', 188, 194, 595, 412, 73, 72, 120],
]

/** Average proportions: torso = acromion (0.818 H) − hip (0.530 H) and the arm from the segment table
 *  (Drillis & Contini); inseam 0.46 H, the middle of the plausible range the form accepts. */
function riderOf(heightCm: number) {
  const H = heightCm * 10
  return {
    height: H, inseam: 0.46 * H, torso: 0.288 * H,
    arm: (SEGMENT.upperArm + SEGMENT.forearm + SEGMENT.hand / 2) * H,
    shoulderWidth: 0.23 * H, flexibility: 2 as const,
  }
}

function fitFor(s: Size, goal: Goal) {
  const body = riderOf((s[1] + s[2]) / 2)
  return computeFit({ body, goal, frame: { stack: s[3], reach: s[4], hta: s[5], sta: s[6] } })
}

describe('calibration: Giant Defy (endurance bike, endurance rider)', () => {
  for (const s of DEFY) {
    it(`size ${s[0]} for ${s[1]}–${s[2]} cm: stem within 10 mm of the stock ${s[7]} mm, no frame warning`, () => {
      const r = fitFor(s, 'endurance')
      expect(Math.abs(r.stemLength - s[7])).toBeLessThanOrEqual(10)
      expect(r.frameMismatch).toBeNull()
      // an average rider on a bike made for them should not be told their flexibility limits them
      expect(r.warnings.map((w) => w.code)).not.toContain('flexibility_limited')
    })
  }
})

describe('calibration: Giant TCR (race bike, race rider)', () => {
  for (const s of TCR) {
    it(`size ${s[0]} for ${s[1]}–${s[2]} cm: stem within 10 mm of the stock ${s[7]} mm, no frame warning`, () => {
      const r = fitFor(s, 'race')
      expect(r.frameMismatch).toBeNull()
      expect(Math.abs(r.stemLength - s[7])).toBeLessThanOrEqual(10)
    })
  }
})

// The size ranking (evaluateSizes) must send a rider to the size the maker lists for their height.
// Riders reported Fit Lab pushing them one or two sizes up; these lock that down.
import { evaluateSizes } from '../sizes'
const frames = (rows: Size[]) => rows.map((s) => ({ label: s[0], stack: s[3], reach: s[4], hta: s[5], sta: s[6] }))
const bestFor = (rows: Size[], s: Size, goal: Goal, flexibility: 1 | 2) =>
  evaluateSizes(frames(rows), { body: { ...riderOf((s[1] + s[2]) / 2), flexibility }, goal }).find((r) => r.verdict === 'best')?.label
const steps = (rows: Size[], a: string | undefined, b: string) => rows.findIndex((s) => s[0] === a) - rows.findIndex((s) => s[0] === b)

describe('size ranking against the maker\'s height chart', () => {
  for (const [name, rows, goal] of [['Defy', DEFY, 'endurance'], ['TCR', TCR, 'race']] as const)
    for (const flexibility of [1, 2] as const)
      it(`${name}, ${goal}, flexibility ${flexibility}: never more than one size off the chart`, () => {
        // a height chart's ranges touch, so the neighbouring size is still a fair answer
        for (const s of rows) expect(Math.abs(steps(rows, bestFor(rows, s, goal, flexibility), s[0]))).toBeLessThanOrEqual(1)
      })
})
