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
  // Known gap: the race profile asks for 10–30 mm more stem than stock. Stock stems suit an average
  // buyer; we do not tune further, because the parameters already sit inside their cited ranges.
  for (const s of TCR) {
    it(`size ${s[0]} for ${s[1]}–${s[2]} cm: no frame warning, stem not shorter than stock and at most 30 mm longer`, () => {
      const r = fitFor(s, 'race')
      expect(r.frameMismatch).toBeNull()
      expect(r.stemLength - s[7]).toBeGreaterThanOrEqual(0)
      expect(r.stemLength - s[7]).toBeLessThanOrEqual(30)
    })
  }
})
