import { describe, expect, it } from 'vitest'
import { hoodCheck, tiltCheck } from '../details'

describe('saddle angle', () => {
  it('keeps 0–5° nose down and brings the rest to the nearest end of 0–2°', () => {
    for (const d of [0, 1, 2, 4, 5]) expect(tiltCheck(d)).toEqual({ now: d, keep: true, to: d })
    expect(tiltCheck(-2)).toEqual({ now: -2, keep: false, to: 0 })
    expect(tiltCheck(8)).toEqual({ now: 8, keep: false, to: 2 })
    expect(tiltCheck().keep).toBe(false)
  })
})
describe('brake hoods', () => {
  it('never lets them point out, nor in by more than 10°', () => {
    expect(hoodCheck(-6)).toMatchObject({ keep: false, to: 0 })
    expect(hoodCheck(0).keep && hoodCheck(6).keep).toBe(true)
    expect(hoodCheck(14)).toMatchObject({ keep: false, to: 10 })
  })
})
