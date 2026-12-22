import { describe, expect, it } from 'vitest'
import { shopLook } from '../shopLook'

const cur = { saddleHeight: '715', stemLength: '110', stemAngle: '-6', spacers: '20' } as Parameters<typeof shopLook>[0]

describe('what the 3D workshop shows', () => {
  it('moves only the part being changed, by the true amount', () => {
    const l = shopLook(cur, 720, { key: 'saddle', now: 715, to: 720, off: 5 }, 'whole')
    expect(l.view).toBe('seat')
    expect(l.from).toEqual({ saddle: 715, stem: 110, angle: -6, spacers: 20 })
    expect(l.to).toEqual({ ...l.from, saddle: 720 })
  })
  it('keeps the amount when the height is beyond the pictured bike', () => {
    for (const [now, to] of [[880, 885], [600, 595]]) {
      const l = shopLook({ ...cur, saddleHeight: String(now) }, to, { key: 'saddle', now, to, off: to - now }, 'whole')
      expect(l.to.saddle - l.from.saddle).toBe(to - now)
      expect(l.to.saddle).toBeGreaterThanOrEqual(660)
      expect(l.to.saddle).toBeLessThanOrEqual(815)
    }
  })
  it('shows stem, angle and spacers together', () => {
    const l = shopLook(cur, 715, { key: 'cockpit', now: { stemLength: 110, stemAngle: -6, spacers: 20 }, to: { stemLength: 90, stemAngle: 6, spacers: 10 }, off: { x: 20, y: 0 } }, 'whole')
    expect(l).toEqual({ view: 'stem', from: { saddle: 715, stem: 110, angle: -6, spacers: 20 }, to: { saddle: 715, stem: 90, angle: 6, spacers: 10 } })
  })
  it('looks at the spacers when only they change', () => {
    const now = { stemLength: 110, stemAngle: -6, spacers: 20 }
    expect(shopLook(cur, 715, { key: 'cockpit', now, to: { ...now, spacers: 35 }, off: { x: 0, y: -10 } }, 'whole').view).toBe('spacers')
  })
  it('measures the height from the crank when none was entered, and fills blanks', () => {
    const blank = { saddleHeight: '', stemLength: '', stemAngle: '', spacers: '' } as typeof cur
    const l = shopLook(blank, 702, { key: 'saddle', to: 702, off: 0 }, 'whole')
    expect(l.view).toBe('height')
    expect(l.from).toEqual(l.to)
    expect(l.to.saddle).toBe(702)
    expect(shopLook(blank, 702, null, 'side').view).toBe('side')
  })
})
