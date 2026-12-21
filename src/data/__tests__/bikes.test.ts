import { beforeAll, describe, expect, it } from 'vitest'
import * as db from '../bikes'
import { searchBikes } from '../bikes'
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
  })
  it('links a source for every entry', () => {
    for (const b of db.BIKES) expect(b.source).toMatch(/^https:\/\//)
  })
})
