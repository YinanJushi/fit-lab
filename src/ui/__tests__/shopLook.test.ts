import { describe, expect, it } from 'vitest'
import { EMPTY_FORM, EXAMPLE, type Form } from '../form'
import { askLook, shopLook } from '../shopLook'

const form = (cur: Partial<Form['cur']>): Form => ({ ...EMPTY_FORM, cur: { ...EMPTY_FORM.cur, ...cur } })
const cur = form({ saddleHeight: '715', stemLength: '110', stemAngle: '-6', spacers: '20' })
const flat = { tilt: 0, hood: 0, fore: 0, ball: 0 }

describe('what the 3D workshop shows', () => {
  it('moves only the part being changed, by the true amount', () => {
    const l = shopLook(cur, 720, { key: 'saddle', now: 715, to: 720, off: 5, times: 1 }, 'whole')
    expect(l.view).toBe('seat')
    expect(l.from).toEqual({ saddle: 715, stem: 110, angle: -6, spacers: 20, ...flat })
    expect(l.to).toEqual({ ...l.from, saddle: 720 })
  })
  it('keeps the amount when the height is beyond the pictured bike', () => {
    for (const [now, to] of [[880, 885], [600, 595]]) {
      const l = shopLook(form({ saddleHeight: String(now) }), to, { key: 'saddle', now, to, off: to - now, times: 1 }, 'whole')
      expect(l.to.saddle - l.from.saddle).toBe(to - now)
      expect(l.to.saddle).toBeGreaterThanOrEqual(660)
      expect(l.to.saddle).toBeLessThanOrEqual(815)
    }
  })
  it('shows stem, angle and spacers together', () => {
    const l = shopLook(cur, 715, { key: 'cockpit', now: { stemLength: 110, stemAngle: -6, spacers: 20 }, to: { stemLength: 90, stemAngle: 6, spacers: 10 }, off: { x: 20, y: 0 } }, 'whole')
    expect(l).toEqual({ view: 'stem', tool: 'cockpit', from: { saddle: 715, stem: 110, angle: -6, spacers: 20, ...flat }, to: { saddle: 715, stem: 90, angle: 6, spacers: 10, ...flat } })
  })
  it('brings the key only when a part moves, and puts the rider on instead when asked', () => {
    const item = { key: 'saddle', now: 715, to: 720, off: 5, times: 1 } as const
    expect(shopLook(cur, 720, item, 'whole').tool).toBe('saddle')
    expect(shopLook(form({}), 702, { key: 'saddle', to: 702, off: 0, times: 1 }, 'whole').tool).toBeUndefined()
    const l = shopLook(cur, 720, item, 'whole', true)
    expect(l).toMatchObject({ view: 'ride', from: { saddle: 715 }, to: { saddle: 720 } })
    expect(l.tool).toBeUndefined()
    expect(l.rider!.thigh).toBeGreaterThan(350)
  })
  it('looks at the spacers when only they change', () => {
    const now = { stemLength: 110, stemAngle: -6, spacers: 20 }
    expect(shopLook(cur, 715, { key: 'cockpit', now, to: { ...now, spacers: 35 }, off: { x: 0, y: -10 } }, 'whole').view).toBe('spacers')
  })
  it('measures the height from the crank when none was entered, and fills blanks', () => {
    const blank = form({})
    const l = shopLook(blank, 702, { key: 'saddle', to: 702, off: 0, times: 1 }, 'whole')
    expect(l.view).toBe('height')
    expect(l.from).toEqual(l.to)
    expect(l.to.saddle).toBe(702)
    expect(shopLook(blank, 702, null, 'side').view).toBe('side')
  })
  it('tips the saddle and turns the hoods, and looks at them', () => {
    const f = form({ saddleTilt: '-3', hoodTurn: '-6' })
    expect(shopLook(f, 720, { key: 'tilt', now: -3, to: 0 }, 'whole')).toMatchObject({ view: 'tilt', from: { tilt: -3, hood: -6, fore: 0, ball: 0 }, to: { tilt: 0, hood: -6, fore: 0 } })
    expect(shopLook(f, 720, { key: 'hoods', now: -6, to: 0 }, 'whole')).toMatchObject({ view: 'hoods', from: { hood: -6 }, to: { hood: 0 } })
  })
})

describe('the picture behind the questions', () => {
  const f: Form = { ...EMPTY_FORM, ...EXAMPLE }
  it('goes to the part being asked about', () => {
    expect(askLook('body', f, 'height').view).toBe('side')
    expect(askLook('body', f, 'inseam').view).toBe('height')
    expect(['', 'stemLength', 'stemAngle', 'spacers', 'saddleTilt', 'hoodTurn'].map((k) => askLook('now', f, k).view)).toEqual(['height', 'stem', 'angle', 'spacers', 'tilt', 'hoods'])
  })
  it('lowers the bars from comfort to aero', () => {
    const low = (['comfort', 'endurance', 'race', 'aero'] as const).map((goal) => askLook('ride', { ...f, goal }, '').to.spacers)
    expect(low).toEqual([...low].sort((a, b) => b - a))
  })
})
