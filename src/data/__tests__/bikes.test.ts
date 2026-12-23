import { beforeAll, describe, expect, it } from 'vitest'
import * as db from '../bikes'
import { searchBikes } from '../bikes'
import { fixes } from '../bikes-fixes.json'
import raw from '../bikes.json'
import { evaluateSizes, matchBikes } from '../../engine/sizes'
// same limits the data collector enforces
const RANGES = { stack: [400, 800], reach: [300, 520], hta: [65, 78], sta: [68, 80] } as const

beforeAll(() => db.loadBikes())

describe('bike database', () => {
  it('has unique brand/model/year entries', () => {
    const keys = db.BIKES.map((b) => `${b.brand}|${b.model}|${b.year}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
  it('only uses known bike types', () => {
    for (const b of db.BIKES) expect(['road', 'gravel', 'cyclocross', 'touring']).toContain(b.type)
  })
  it('keeps every size inside the app plausibility ranges', () => {
    for (const b of db.BIKES)
      for (const s of b.sizes)
        for (const k of ['stack', 'reach', 'hta', 'sta'] as const) {
          const [min, max] = RANGES[k]
          expect(s[k], `${b.brand} ${b.model} ${s.label} ${k}`).toBeGreaterThanOrEqual(min)
          expect(s[k], `${b.brand} ${b.model} ${s.label} ${k}`).toBeLessThanOrEqual(max)
        }
  })
  it('grows stack with size, and reach never shrinks by more than a few mm', () => {
    // official charts sometimes repeat a reach, or dip 1 mm, between neighbouring sizes
    for (const b of db.BIKES)
      for (let i = 1; i < b.sizes.length; i++) {
        expect(b.sizes[i].stack, `${b.brand} ${b.model}`).toBeGreaterThan(b.sizes[i - 1].stack)
        expect(b.sizes[i].reach, `${b.brand} ${b.model}`).toBeGreaterThanOrEqual(b.sizes[i - 1].reach - 3)
      }
  })
  it('includes the official Sunpeed charts', () => {
    const inv = db.BIKES.find((b) => b.model.startsWith('Invincible'))
    expect(inv?.verified).toBe(true)
    expect(inv?.sizes.find((s) => s.label === 'XXL')).toMatchObject({ stack: 567, reach: 405, hta: 73.5, sta: 74 })
    expect(db.BIKES.filter((b) => b.brand.startsWith('Sunpeed')).every((b) => b.verified)).toBe(true)
  })
  it('finds a brand by its Chinese name and common spellings', () => {
    expect(searchBikes('road', '苏比特').length).toBeGreaterThan(5)
    expect(searchBikes('road', '速比特 无敌')[0]?.model).toMatch(/Invincible/)
    expect(searchBikes('road', '喜德盛').length).toBeGreaterThan(3)
    expect(searchBikes(null, '捷安特')[0]?.brand).toBe('Giant')
    expect(searchBikes(null, 'cervelo')[0]?.brand).toBe('Cervélo')
    for (const b of db.COMMON_BRANDS) expect(searchBikes(null, b.q, 60).length, b.q).toBeGreaterThan(3)
  })
  it('sizes grow with the rider on other makers\' bikes too: about one size per 5–8 cm, no jumps', () => {
    const rider = (h: number) => ({ height: h, inseam: Math.round(0.481 * h), torso: Math.round(0.305 * h), arm: Math.round(0.397 * h), shoulderWidth: 400, flexibility: 2 as const })
    for (const [q, goal] of [['domane sl', 'endurance'], ['endurace cf', 'endurance'], ['supersix', 'race'], ['scultura', 'race']] as const) {
      const { sizes } = searchBikes('road', q)[0]
      const at = [1600, 1650, 1700, 1750, 1800, 1850, 1900].map((h) => evaluateSizes(sizes, { body: rider(h), goal }).findIndex((r) => r.verdict === 'best'))
      for (let i = 1; i < at.length; i++) {
        expect(at[i] - at[i - 1], `${q} ${at}`).toBeGreaterThanOrEqual(0)
        expect(at[i] - at[i - 1], `${q} ${at}`).toBeLessThanOrEqual(2)
      }
    }
  })
  it('puts right what the makers\' own charts showed to be wrong', () => {
    const find = (brand: string, model: string, year: number) => db.BIKES.find((b) => b.brand === brand && b.model === model && b.year === year)
    const at = (b: db.Bike | undefined, label: string) => b?.sizes.find((s) => s.label === label)
    // a correction whose bike has gone from the list would do nothing without a word
    for (const f of fixes) expect(raw.bikes.some((b) => b.brand === f.brand && b.model === f.model && b.year === f.year), f.model).toBe(true)
    expect(at(find('Canyon', 'Ultimate CF SLX 8 Di2', 2025), 'M')).toMatchObject({ stack: 560, reach: 393 })
    expect(at(find('Canyon', 'Grail CF SL', 2024), 'M')).toMatchObject({ stack: 591, reach: 411 })
    expect(at(find('Giant', 'Contend AR 1', 2025), 'M')).toMatchObject({ stack: 574, reach: 380 })
    expect(at(find('Giant', 'TCR Advanced SL Disc', 2025), 'M')).toMatchObject({ stack: 545, reach: 388 })
    expect(at(find('Pinarello', 'F1', 2025), '465 (50)')).toMatchObject({ stack: 525.5, reach: 372.1 })
    expect([find('Canyon', 'Grail CF SL', 2022), find('Pinarello', 'Dogma GR Dogma', 2025)]).toEqual([undefined, undefined])
  })
  it('links a source for every entry', () => {
    for (const b of db.BIKES) expect(b.source).toMatch(/^https:\/\//)
  })
})

describe('the list of bikes that fit', () => {
  it('names the same size as the size page of each bike', () => {
    const road = db.BIKES.filter((b) => b.type === 'road')
    for (const [height, inseam, torso, arm] of [[1650, 780, 505, 655], [1750, 840, 535, 695], [1850, 890, 565, 735]]) {
      const rider = { body: { height, inseam, torso, arm, shoulderWidth: 400, flexibility: 2 as const }, goal: 'endurance' as const }
      const wrong = matchBikes(road, rider, road.length).filter((m) => evaluateSizes(m.bike.sizes, rider).find((r) => r.verdict === 'best')?.label !== m.size.label)
      expect(wrong.map((m) => m.bike.model)).toEqual([])
    }
  })
})
