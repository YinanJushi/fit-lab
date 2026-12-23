import { describe, expect, it } from 'vitest'
import { BIKES, loadBikes } from '../../data/bikes'
import { FRAME_LIMITS, within } from '../../engine/limits'
import { addSure, barProblem, bikeReady, bodyDoubt, bodyKey, bodyReady, EMPTY_FORM, EXAMPLE, frameReady, ownerInput, saddleOk, saddleProblem, sureKey, toInput, type Form } from '../form'

// 175 cm, inseam 84 cm: the usual saddle heights are around 726-752 mm
const own: Form = { ...EMPTY_FORM, ...EXAMPLE, owns: true, bars: false }
const seat = (mm: string, f: Form = own): Form => ({ ...f, cur: { ...f.cur, saddleHeight: mm } })
const body = (v: Partial<Form['v']>, f: Form = own): Form => ({ ...f, v: { ...f.v, ...v } })

describe('saddle height', () => {
  it('refuses what these legs cannot ride', () => {
    for (const n of ['124', '-5', '0', '1', '300', '500', '830', '900', '1500']) {
      expect(saddleProblem(seat(n))?.doubt.kind, n).toBe('no')
      expect(bikeReady(seat(n)), n).toBe(false)
    }
  })
  it('offers the likely number when the unit slipped', () => {
    expect(saddleProblem(seat('72'))?.doubt).toEqual({ kind: 'unit', mm: 720 })
    expect(saddleProblem(seat('7200'))?.doubt).toEqual({ kind: 'unit', mm: 720 })
    expect(saddleProblem(seat('28.5'))?.doubt).toEqual({ kind: 'unit', mm: 724 })
  })
  it('asks again about a height far off, and takes it once confirmed, for those numbers only', () => {
    const f = seat('680')
    expect(saddleProblem(f)?.doubt.kind).toBe('far')
    expect(bikeReady(f)).toBe(false)
    const ok = { ...f, ...addSure(f, sureKey(f)) }
    expect(bikeReady(ok)).toBe(true)
    expect(bikeReady(seat('660', ok))).toBe(false)
  })
  it('lets ordinary heights and an empty box through', () => {
    for (const n of ['', '705', '726', '740', '760']) expect(saddleOk(seat(n)), n).toBe(true)
  })
})

describe('the rest of the bike', () => {
  it('refuses parts nobody sells', () => {
    for (const [k, bad, good] of [['stemLength', ['0', '9', '10', '900'], ['60', '100', '140']], ['stemAngle', ['80', '-60'], ['-17', '6']], ['spacers', ['-1', '400'], ['0', '35']]] as const) {
      for (const n of bad) expect(barProblem(k, n), `${k} ${n}`).toBe('invalid')
      for (const n of good) expect(barProblem(k, n), `${k} ${n}`).toBeNull()
    }
  })
  it('refuses a frame that cannot be one, and takes every bike in the database', async () => {
    expect(frameReady(body({ stack: '57' }))).toBe(false)
    expect(frameReady(body({ hta: '45' }))).toBe(false)
    await loadBikes()
    expect(BIKES.length).toBeGreaterThan(100)
    for (const b of BIKES) for (const s of b.sizes) for (const k of ['stack', 'reach', 'hta', 'sta'] as const) expect(within(s[k], FRAME_LIMITS[k]), `${b.model} ${s.label} ${k}`).toBe(true)
  })
})

describe('body', () => {
  it('refuses impossible people', () => {
    for (const v of [{ height: '17', inseam: '8' }, { height: '3000' }, { inseam: '1700' }, { inseam: '400' }, { inseam: '0' }]) expect(bodyReady(body(v)), JSON.stringify(v)).toBe(false)
  })
  it('asks a rare build to measure again, then believes it', () => {
    let f: Form | undefined
    for (let n = 840; n < 1000 && !f; n += 5) if (bodyDoubt(body({ inseam: String(n) }), 'inseam')?.kind === 'odd') f = body({ inseam: String(n) })
    expect(f && bodyReady(f)).toBe(false)
    expect(bodyReady({ ...f!, ...addSure(f!, bodyKey(f!, 'inseam')) })).toBe(true)
  })
})

describe('only the saddle', () => {
  const bare: Form = { ...EMPTY_FORM, owns: true, bars: false, v: { ...EMPTY_FORM.v, height: '1750', inseam: '840' } }
  it('needs the two measurements and nothing else', () => {
    expect(bikeReady(bare)).toBe(true)
    expect(toInput(bare)).toBeNull()
    expect(ownerInput(bare)!.body.inseam).toBe(840)
  })
  it('is not held up by an arm length typed for the bars', () => {
    expect(bikeReady(body({ arm: '3' }, bare))).toBe(true)
  })
  it('asks for the bike once the bars are wanted', () => {
    expect(ownerInput({ ...bare, bars: true })).toBeNull()
  })
})
