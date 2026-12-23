import { describe, expect, it } from 'vitest'
import { cleatBand } from '../../engine/cleat'
import { foreCheck, saddleCheck } from '../../engine/owner'
import { leadFor, moveFor } from '../../engine/relief'
import { SYMPTOMS, type Symptom } from '../../engine/symptoms'
import { EMPTY_FORM, EXAMPLE, ownerInput, putTake, sureOnce, takes, twiceProblem, type Form } from '../form'
import { afresh, checkIn, doneItem, itemsOf, nextOf, noseNow, skipItem, stuck, tuneOf, typed, type Ache } from '../tune'

const form = (ache: Ache | undefined, cur: Partial<Form['cur']> = {}): Form => ({ ...EMPTY_FORM, ...EXAMPLE, bars: false, ache, cur: { ...EMPTY_FORM.cur, ...cur } })
const items = (f: Form) => itemsOf(f, tuneOf(f))
const next = (f: Form) => nextOf(items(f), tuneOf(f))
/** The next part to its end: a saddle goes in moves of 5 mm. */
const whole = (f: Form): Form => { const k = next(f)!.key; let g = f; for (let i = next(g); i?.key === k; i = next(g)) g = doneItem(g, i); return g }
const input = (f: Form) => ownerInput(f)!
const seat = (f: Form) => f.cur.saddleHeight

describe('what the rider feels decides what is changed', () => {
  it('gives everyone the whole list, also those whose save still holds the old first question', () => {
    const cur = { saddleHeight: '700', saddleTilt: '-3', saddleBack: '0' }
    const all = items(form(undefined, cur)).map((i) => i.key)
    expect(all).toEqual(['saddle', 'fore', 'tilt'])
    for (const old of ['new', []] as unknown as Ache[]) expect(items(form(old, cur)).map((i) => i.key)).toEqual(all)
    expect(items({ ...form(['knee_front'], cur), byRule: true }).map((i) => i.key)).toEqual(all)
  })
  it('gives one thing for what hurts, and never pushes the saddle further out of its range', () => {
    const all = SYMPTOMS.map((r) => r.symptom)
    for (const h of [660, 700, 735, 742, 760, 790]) for (const s of all) {
      let f = form([s], { saddleHeight: String(h) })
      const off = saddleCheck(input(f))!.off
      for (let n = 0; n < 9; n++) {
        const l = items(f)
        expect(l.length).toBeLessThanOrEqual(1)
        if (l.length === 0) { expect(stuck(input(f), f)).toBe('tried'); break }
        const i = l[0]
        expect(i.why?.symptom).toBe(s)
        if (i.key === 'saddle' && off > 0) expect(i.to).toBeLessThan(h)
        if (i.key === 'saddle' && off < 0) expect(i.to).toBeGreaterThan(h)
        f = skipItem(f, i)
      }
      expect(items(f)).toEqual([])
    }
  })
  it('leaves the saddle alone when the pains pull it both ways, and does the rest first', () => {
    const both: Symptom[] = ['knee_front', 'knee_back']
    const f = form(both, { saddleHeight: '740' })
    expect([items(f), stuck(input(f), f)]).toEqual([[], 'conflict'])
    expect(leadFor([...both, 'foot_numb'], [], input(f))).toMatchObject({ symptom: 'foot_numb' })
  })
  it('has something to do for every fix in the list', () => {
    const i = input(form(undefined, { saddleHeight: '740', saddleBack: '55' }))
    for (const r of SYMPTOMS) for (const fix of r.fixes) if (!['saddle_not_high'].includes(fix)) expect(moveFor(fix, i), fix).not.toBeNull()
  })
})

describe('after a few rides', () => {
  const start = () => { const f = form(['knee_front'], { saddleHeight: '740', saddleBack: '55', saddleTilt: '1' }); return doneItem(f, next(f)!) }
  it('waits for the answer, with the change in place', () => {
    const f = start()
    expect([seat(f), next(f), f.trial?.symptom]).toEqual(['745', null, 'knee_front'])
  })
  it('better: leaves the bike alone', () => {
    const f = checkIn(start(), 'good')
    expect([f.ache, items(f), f.trial]).toEqual(['good', [], undefined])
  })
  it('better, but something else still hurts: that comes next', () => {
    const f = checkIn({ ...start(), ache: ['knee_front', 'foot_numb'] }, 'good')
    expect(next(f)).toMatchObject({ key: 'care', why: { symptom: 'foot_numb' } })
  })
  it('no change: the next thing to try, from where the bike is now', () => {
    const f = checkIn(start(), 'same')
    expect(seat(f)).toBe('745')
    expect(next(f)).toMatchObject({ key: 'fore', why: { fix: 'saddle_back' } })
  })
  it('worse: back to how it was, then the next thing', () => {
    let f = checkIn(start(), 'worse')
    expect(next(f)).toMatchObject({ key: 'saddle', now: 745, to: 740, back: true })
    f = doneItem(f, next(f)!)
    expect([seat(f), f.back, f.cur.saddleBack]).toEqual(['740', undefined, '55'])
    expect(next(f)).toMatchObject({ key: 'fore', why: { fix: 'saddle_back' } })
  })
  it('worse, with no figure to go back to: says so in words', () => {
    let f = form(['foot_numb'])
    f = checkIn(doneItem(f, next(f)!), 'worse')
    expect(next(f)).toMatchObject({ key: 'care', of: 'care', back: true })
    f = doneItem(f, next(f)!)
    expect(next(f)).toMatchObject({ why: { fix: 'shoes_looser' } })
  })
  it('goes on with the list, and leaves the bike alone once all of it is done and rides well', () => {
    let f = form(undefined, { saddleHeight: '700', saddleBack: '0', saddleTilt: '-3' })
    f = checkIn(whole(f), 'good')
    expect([next(f)!.key, items(f).length, tuneOf(f).did]).toEqual(['fore', 3, ['saddle']])
    for (let n = 0; n < 2; n++) f = checkIn(whole(f), 'good')
    expect([f.ache, items(f), f.trial]).toEqual(['good', [], undefined])
  })
  it('something hurts part way: that first, then the rest of the list without what was done', () => {
    let f = form(undefined, { saddleHeight: '700', saddleBack: '0', saddleTilt: '-3' })
    f = checkIn(whole(f), 'worse', ['foot_numb'])
    expect(next(f)).toMatchObject({ key: 'care', why: { symptom: 'foot_numb' } })
    f = checkIn(whole(f), 'good')
    expect([f.ache, items(f).map((i) => i.key)]).toEqual([undefined, ['fore', 'tilt']])
  })
  it('starts over from the cover with the whole list', () => {
    const f = afresh(form(['knee_front'], { saddleHeight: '700', saddleTilt: '-3' }))
    expect(items(f).map((i) => i.key)).toEqual(['saddle', 'fore', 'tilt'])
  })
})

describe('cleats', () => {
  const feet = (shoe: string, ball: string, cur: Partial<Form['cur']> = {}): Form => ({ ...form(undefined, { saddleHeight: '742', saddleTilt: '1', saddleBack: '55', ball, ...cur }), clip: true, shoe })
  it('reads the range off the shoe size, and the whole table when it is not known', () => {
    expect([36, 41, 42, 45, 47, 50].map((s) => cleatBand(s))).toEqual([[7, 9], [8, 10], [9, 11], [10, 12], [11, 14], [12, 16]])
    expect(cleatBand()).toEqual([7, 16])
  })
  it('come first, by the shortest way into the range', () => {
    expect(items(feet('42', '-2'))[0]).toMatchObject({ key: 'cleat', now: -2, to: 9, by: 11 })
    expect(items(feet('42', '16'))[0]).toMatchObject({ key: 'cleat', to: 11, by: -5 })
    expect(items(feet('42', '10'))).toEqual([])
    expect(items(feet('42', ''))[0]).toMatchObject({ key: 'cleat', to: undefined, band: [9, 11] })
  })
  it('are left out with flat pedals, and for a save from before the question', () => {
    for (const clip of [false, undefined]) expect(items({ ...feet('42', '-2'), clip })).toEqual([])
  })
  it('take a saddle that was fine along with them, never out of its range', () => {
    for (const h of ['725', '735', '742', '750']) {
      const f = feet('42', '-6', { saddleHeight: h }), s = items(f).find((i) => i.key === 'saddle'), { band, off } = saddleCheck(input(f))!
      if (off !== 0 || !s || s.key !== 'saddle') continue
      expect(s.follows).toBe(true)
      expect(s.to).toBeLessThan(Number(h))
      expect(s.to).toBeGreaterThanOrEqual(band[0])
    }
    const f = feet('42', '-6'), l = items(f)
    expect(l.map((i) => i.key)).toEqual(['cleat', 'saddle'])
    // the cleats stay: so does the saddle
    expect(items(skipItem(f, l[0])).map((i) => i.key)).toEqual(['cleat'])
  })
  it('write the new figure down when there was one, and never a made-up one', () => {
    const f = feet('42', '-6'), g = feet('42', '')
    expect(doneItem(f, items(f)[0]).cur.ball).toBe('9')
    expect(doneItem(g, items(g)[0]).cur.ball).toBe('')
  })
})

describe('what the walk with made-up riders turned up', () => {
  it('a pain never pushes a saddle that fits out of its range', () => {
    const { band } = saddleCheck(input(form(undefined, { saddleHeight: '740' })))!
    expect(moveFor('saddle_up', input(form(undefined, { saddleHeight: String(band[1] - 3) })))).toMatchObject({ to: band[1] })
    // no room left: the next thing for it
    expect(moveFor('saddle_up', input(form(undefined, { saddleHeight: String(band[1]) })))).toBeNull()
    expect(moveFor('saddle_down', input(form(undefined, { saddleHeight: String(band[0]) })))).toBeNull()
  })
  it('flat pedals are not told to move cleats', () => {
    const f = (clip?: boolean) => ({ ...form(['foot_numb'], { saddleHeight: '740' }), clip, shoe: '42' })
    expect(next(f(false))).toMatchObject({ why: { fix: 'shoes_looser' } })
    expect(next(f(true))).toMatchObject({ why: { fix: 'cleat_back' } })
  })
  it('a millimetre or two is not a step', () => {
    const { band } = saddleCheck(input(form(undefined, { saddleHeight: '740' })))!, back = foreCheck(input(form(undefined))).band
    expect(items(form(undefined, { saddleHeight: String(band[1] + 2), saddleTilt: '1', saddleBack: String(back[0] - 2) }))).toEqual([])
    expect(items(form(undefined, { saddleHeight: String(band[1] + 3), saddleTilt: '1', saddleBack: '55' })).map((i) => i.key)).toEqual(['saddle'])
  })
  it('keeps where the nose went with the height, once the list is over or a figure is typed', () => {
    let f = form(undefined, { saddleHeight: '700', saddleTilt: '1', saddleBack: '50' })
    f = whole(f)
    const nose = String(noseNow(f))
    expect(Number(nose)).toBeGreaterThan(55)
    expect(checkIn(f, 'good').cur.saddleBack).toBe(nose)
    expect(typed(f, { ...f.cur, saddleTilt: '0' }).cur).toMatchObject({ saddleBack: nose, saddleTilt: '0' })
    expect(typed(f, { ...f.cur, saddleBack: '40' }).cur.saddleBack).toBe('40')
  })
})

describe('saddle fore and aft', () => {
  it('gives an average rider a nose a few centimetres behind the crank', () => {
    const { band } = foreCheck(input(form(undefined)))
    expect(band[0]).toBeGreaterThan(15)
    expect(band[1]).toBeLessThan(115)
    expect(band[1] - band[0]).toBeGreaterThan(30)
  })
  it('counts the move the right way round', () => {
    const at = (b: string) => { const f = form(undefined, { saddleHeight: '742', saddleTilt: '1', saddleBack: b }); return items(f)[0] }
    const { band } = foreCheck(input(form(undefined)))
    expect(at(String(band[0] - 8))).toMatchObject({ key: 'fore', to: band[0], by: 8 })
    expect(at(String(band[1] + 6))).toMatchObject({ key: 'fore', to: band[1], by: -6 })
    expect(at(String(band[0] + 5))).toBeUndefined()
  })
})

describe('measuring twice', () => {
  const f = form(undefined, { saddleHeight: '740' })
  const put = (a: string, b: string) => { const g = { ...f, ...putTake(f, 'inseam', 0, a) }; return { ...g, ...putTake(g, 'inseam', 1, b) } }
  it('uses the middle of two readings that agree', () => {
    const g = put('840', '848')
    expect([g.v.inseam, takes(g, 'inseam'), twiceProblem(g, 'inseam')]).toEqual(['844', ['840', '848'], null])
  })
  it('asks again when they are more than 1 cm apart', () => {
    const g = put('840', '855')
    expect([g.v.inseam, twiceProblem(g, 'inseam')]).toEqual(['840', 'apart'])
  })
  it('lets one reading do when the rider says so, until it changes', () => {
    expect(twiceProblem(f, 'saddleHeight')).toBe('again')
    const g = { ...f, ...sureOnce(f, 'saddleHeight') }
    expect(twiceProblem(g, 'saddleHeight')).toBeNull()
    expect(twiceProblem({ ...g, cur: { ...g.cur, saddleHeight: '738' } }, 'saddleHeight')).toBe('again')
  })
  it('does not ask for a height the app itself gave', () => {
    const g = form(['knee_front'], { saddleHeight: '740' })
    expect(twiceProblem(doneItem(g, next(g)!), 'saddleHeight')).toBeNull()
  })
})
