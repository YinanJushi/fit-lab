// Calibration against makers' own size charts: rider height range, frame geometry and stock stem,
// all from the same official page. The body is the average person of that height, so nothing
// here is tuned to one person.
//
// Source: giant-bicycles.com/int, "Sizing guide and geometry" for Defy Advanced 1 (2017) and
// TCR Advanced 1 (2017), read 10 Dec 2026.
import { describe, expect, it } from 'vitest'
import { hipHeight } from '../body'
import { HOOD_FORWARD, HOOD_UP, RAIL_RANGE, TAPE_MEAN } from '../constants'
import { computeFit } from '../fit'
import { cockpitCheck } from '../owner'
import { saddleHeight } from '../saddle'
import { estimateBody, type EstimatedKey } from '../proportions'
import type { BodyData, Goal } from '../types'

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

/** The average person of this height by tape (ANSUR II means), the way the app fills in blank boxes. */
function riderOf(heightCm: number, flexibility: BodyData['flexibility'] = 2): BodyData {
  const height = heightCm * 10
  const inseam = TAPE_MEAN.inseam * height
  const e = (k: EstimatedKey) => estimateBody(k, height, inseam)
  return { height, inseam, torso: e('torso'), arm: e('arm'), shoulderWidth: e('shoulderWidth'), flexibility }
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
const bestFor = (rows: Size[], s: Size, goal: Goal, flexibility: 1 | 2 | 3) =>
  evaluateSizes(frames(rows), { body: riderOf((s[1] + s[2]) / 2, flexibility), goal }).find((r) => r.verdict === 'best')?.label
const steps = (rows: Size[], a: string | undefined, b: string) => rows.findIndex((s) => s[0] === a) - rows.findIndex((s) => s[0] === b)

describe('size ranking against the maker\'s height chart', () => {
  for (const [name, rows, goal] of [['Defy', DEFY, 'endurance'], ['TCR', TCR, 'race']] as const)
    for (const flexibility of [1, 2, 3] as const)
      it(`${name}, ${goal}, flexibility ${flexibility}: never more than one size off the chart`, () => {
        // a height chart's ranges touch, so the neighbouring size is still a fair answer
        for (const s of rows) expect(Math.abs(steps(rows, bestFor(rows, s, goal, flexibility), s[0]))).toBeLessThanOrEqual(1)
      })
})

// Data the model was NOT set with: 50 well-trained men on their own pain-free bikes (Holliday & Swart 2021, table 3).
describe('against 50 riders measured on their own bikes', () => {
  const r = computeFit({ body: riderOf(180.7), goal: 'race', frame: { stack: 567, reach: 390, hta: 73, sta: 73 } })
  it('saddle height + crank within one SD of 943 ± 37 mm', () => {
    expect(Math.abs(r.saddleHeight + r.crankUsed - 943)).toBeLessThanOrEqual(37)
  })
  it('bar reach to the 74° line within one SD of 35.9 ± 1.2 % of stature', () => {
    const bar = { x: r.geometry.targetHands.x - 80 - HOOD_FORWARD, y: r.geometry.targetHands.y - HOOD_UP }
    const reach = (bar.x + bar.y / Math.tan((74 * Math.PI) / 180)) / 1807
    expect(Math.abs(reach - 0.359)).toBeLessThanOrEqual(0.012)
  })
  it('hip-to-pedal distance close to the 97 % of leg length they chose', () => {
    expect((r.saddleHeight + r.crankUsed) / hipHeight(riderOf(180.7))).toBeGreaterThan(0.95)
    expect((r.saddleHeight + r.crankUsed) / hipHeight(riderOf(180.7))).toBeLessThan(0.995)
  })
})

// A third, independent saddle equation: 40 adults, R² 0.97, RMSE 1.15 cm (Gatti et al. 2022), with the
// knee bent 30° at its straightest. Height there runs from the pedal, so the crank is added.
describe('saddle height against Gatti et al. 2022', () => {
  for (const inseam of [680, 720, 760, 800, 840, 880, 920])
    it(`inseam ${inseam} mm: within two standard errors (2.3 cm)`, () => {
      const crank = inseam < 760 ? 165 : 172.5
      const sta = 74
      const cm = inseam / 10
      const gatti = 10 * (7.41 + 0.82 * cm - 0.1 * 30 + 0.003 * cm * sta)
      expect(Math.abs(saddleHeight(inseam, crank) + crank - gatti)).toBeLessThanOrEqual(23)
    })
})

describe('a standard bike of the right size', () => {
  // an average rider's stock stem, −6° and 20 mm of spacers
  const own = (s: Size, goal: Goal) => ({
    body: riderOf((s[1] + s[2]) / 2), goal, frame: { stack: s[3], reach: s[4], hta: s[5], sta: s[6] },
    current: { stemLength: s[7], stemAngle: -6, spacers: 20 },
  })
  it('is left alone for the goal it was made for', () => {
    for (const s of DEFY) expect(cockpitCheck(own(s, 'endurance'))!.keep, `Defy ${s[0]}`).toBe(true)
    for (const s of TCR) expect(cockpitCheck(own(s, 'race'))!.keep, `TCR ${s[0]}`).toBe(true)
  })
  it('for comfort, is raised with what is on the bike, never with a steep new stem', () => {
    for (const s of DEFY) {
      const c = cockpitCheck(own(s, 'comfort'))!
      expect(c.keep).toBe(false)
      expect(c.change, s[0]).not.toBeNull()
      expect(Math.abs(c.change!.stemAngle)).toBeLessThan(17)
    }
  })
  it('comfort riders get the size of the endurance rider, not a bigger frame', () => {
    const frames = DEFY.map((s) => ({ label: s[0], stack: s[3], reach: s[4], hta: s[5], sta: s[6] }))
    const best = (h: number, goal: Goal) => evaluateSizes(frames, { body: riderOf(h), goal }).find((r) => r.verdict === 'best')?.label
    for (const h of [162, 170, 175, 181, 186, 190]) expect(best(h, 'comfort')).toBe(best(h, 'endurance'))
  })
})

describe('legs longer or shorter than average for the height', () => {
  it('puts the saddle where a stock seatpost and its rails can reach, whatever the leg length', () => {
    // sizes a rider of that height would be on: seat angle 74.5° small to 72.5° large
    for (const [h, sta] of [[1600, 74.5], [1750, 73.5], [1900, 72.5]])
      for (const ratio of [0.457, 0.481, 0.505]) { // about the 5th, 50th and 95th percentile of ANSUR II
        const body = { ...riderOf(h / 10), inseam: ratio * h }
        const r = computeFit({ body, goal: 'endurance', frame: { stack: 560, reach: 385, hta: 73, sta } })
        expect(r.railOffset, `${h} mm, ${ratio}`).toBeGreaterThanOrEqual(-RAIL_RANGE - 1e-6)
        expect(r.railOffset, `${h} mm, ${ratio}`).toBeLessThanOrEqual(RAIL_RANGE + 1e-6)
      }
  })
  it('measured and estimated average riders get the same position', () => {
    const b = riderOf(175)
    const r = computeFit({ body: { ...b, torso: TAPE_MEAN.torso * 1750, arm: TAPE_MEAN.arm * 1750 }, goal: 'endurance', frame: { stack: 567, reach: 377, hta: 72.5, sta: 73.5 } })
    const e = computeFit({ body: b, goal: 'endurance', frame: { stack: 567, reach: 377, hta: 72.5, sta: 73.5 } })
    expect(Math.abs(r.geometry.targetHands.x - e.geometry.targetHands.x)).toBeLessThan(2)
  })
})
