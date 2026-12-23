import { describe, expect, it } from 'vitest'
import { BIKES, loadBikes, searchBikes } from '../../data/bikes'
import { EMPTY_FORM, EXAMPLE, exampleForm, type Form } from '../form'
import { whole } from '../history'
import { mendForm, reopened } from '../mend'
import { targetReady } from '../Transfer'
import { feetTyped, signedText, typedToMm } from '../units'

const bike = (id: string) => ({ id, name: id, stack: 560, reach: 385, hta: 73, sta: 73.5 }) as unknown as Form['customBikes'][number]
const form: Form = { ...EMPTY_FORM, ...EXAMPLE }

describe('what is saved in the browser', () => {
  it('comes back as it was when it is whole', () => {
    expect(mendForm(JSON.parse(JSON.stringify(form)))).toEqual(form)
  })
  it('never breaks the page, whatever is there', () => {
    for (const x of [null, undefined, 3, 'x', [], {}, { v: null, cur: 'x', bike: 5 }, { v: { height: 1750 }, customBikes: {}, tune: { did: 1 }, ache: 7, trial: [] }]) {
      const f = mendForm(x)
      expect(Object.values(f.v).every((v) => typeof v === 'string')).toBe(true)
      expect(Object.values(f.cur).every((v) => typeof v === 'string')).toBe(true)
      expect([Array.isArray(f.customBikes), f.bike.type, f.tune, f.trial, f.ache]).toEqual([true, 'road', undefined, undefined, undefined])
    }
  })
  it('leaves out saves that cannot be shown', () => {
    const date = new Date().toISOString()
    expect([{ id: 'a', date, kind: 'fit', form, numbers: {} }, { id: 'b', date, kind: 'fit' }, null, 4, { id: 'c', date: 'x', kind: 'check', checks: [] }].map(whole)).toEqual([true, false, false, false, false])
  })
  it('keeps the bikes typed in since an old fit was saved', () => {
    const old: Form = { ...form, customBikes: [bike('a')] }, now: Form = { ...form, units: 'in', customBikes: [bike('b'), bike('c')] }
    expect([reopened(old, now).customBikes.map((b) => b.id), reopened(old, now).units]).toEqual([['b', 'c'], 'in'])
    // the fit was made on a bike deleted since: that one comes along
    expect(reopened({ ...old, bike: { ...old.bike, model: 'a' } }, now).customBikes.map((b) => b.id)).toEqual(['b', 'c', 'a'])
  })
  it('the example leaves the answer about the bars alone', () => {
    expect([exampleForm({ ...form, bars: false }).bars, exampleForm({ ...form, bars: true }).bars]).toEqual([false, true])
  })
})

describe('typed figures', () => {
  it('a height in feet and inches typed into the inch box', () => {
    const f = (s: string) => feetTyped(Number(typedToMm(s, 'in')))
    expect([f('5.9'), f('5.11')?.mm, f('6')?.mm, f('5.1')?.mm, f('69'), f('5.75')]).toEqual([{ ft: 5, in: 9, mm: 1752.6 }, 1803.4, 1828.8, null, null, null])
  })
  it('keeps a minus sign of any kind', () => {
    expect(['−6', '–6', '-6°', '+6 mm'].map(signedText)).toEqual(['-6', '-6', '-6', '+6'])
  })
  it('a crank that cannot be stops the way on in a transfer', () => {
    expect([targetReady(form), targetReady({ ...form, crank: '17' }), targetReady({ ...form, cur: { ...form.cur, barReach: '800' } })]).toEqual([true, false, false])
  })
})

describe('bike search', () => {
  it('finds a brand by its Chinese name with the model right behind it', async () => {
    await loadBikes()
    expect(BIKES.length).toBeGreaterThan(500)
    for (const [q, brand] of [['捷安特tcr', 'Giant'], ['闪电tarmac', 'Specialized'], ['崔克 madone', 'Trek'], ['瑞豹', 'Pardus'], ['峡谷ultimate', 'Canyon']]) {
      const hits = searchBikes(null, q)
      expect(hits.length, q).toBeGreaterThan(0)
      expect(hits.every((b) => b.brand.startsWith(brand)), q).toBe(true)
    }
  })
})
