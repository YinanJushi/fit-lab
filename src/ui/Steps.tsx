// The screens before the result: welcome, two measurements, how you ride, your bike.
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { analyticsOn } from '../analytics'
import { checkHeight, checkProportion, type ProportionCheck } from '../engine/proportions'
import type { Flexibility, Goal } from '../engine/types'
import { useT, type Key } from '../i18n'
import { AdaptPanel } from './Extras'
import { BikePicker, PartsNow } from './BikePicker'
import {
  BODY_OPTIONAL, BODY_REQUIRED, RANGES, fieldHow, fieldLabel, num, status, validField, type CurKey, type FieldKey, type Form,
} from './form'
import { useHistory } from './history'
import { BodyFigure, RiderHero } from './RiderPhoto'
import { bodyNum, LenInput, useUnits } from './units'

const CameraMeasure = lazy(() => import('./CameraMeasure'))

type Set = (p: Partial<Form>) => void

export function Home({ form, set, onOwn, onBuy, onPhoto, onTransfer, onSaves }: {
  form: Form; set: Set; onOwn: () => void; onBuy: () => void; onPhoto: () => void; onTransfer: () => void; onSaves: () => void
}) {
  const t = useT()
  const { list } = useHistory()
  return (
    <section className="home">
      <div className="head">
        <div className="home-top">
          <span className="brand">{t('app.title')}</span>
          <span>
            <button className="link" aria-label={t('units.switch')} onClick={() => set({ units: form.units === 'mm' ? 'in' : 'mm' })}>
              {t(form.units === 'mm' ? 'units.to_in' : 'units.to_mm')}
            </button>
            <button className="link" onClick={() => set({ lang: form.lang === 'zh' ? 'en' : 'zh' })}>{t('lang.switch')}</button>
          </span>
        </div>
        <h1 tabIndex={-1}><span>{t('s.home.1')}</span> <span>{t('s.home.2')}</span></h1>
        <p>{t('s.home.sub')}</p>
      </div>
      <div className="photo"><RiderHero /></div>
      <div className="cta">
        <button className="primary" onClick={onOwn}>{t('s.home.own')}</button>
        <button className="secondary" onClick={onBuy}>{t('s.home.buy')}</button>
        <div className="links">
          <button className="link" onClick={onPhoto}>{t('s.home.photo')}</button>
          <button className="link" onClick={onTransfer}>{t('s.home.transfer')}</button>
          {list.length > 0 && <button className="link" onClick={onSaves}>{t('s.home.saves')}</button>}
        </div>
      </div>
      <p className="credit">
        <a href="https://unsplash.com/photos/LFv9vVBLmwM" target="_blank" rel="noreferrer">{t('s.credit')}</a>
        {' '}{t('s.private')}{analyticsOn() && ` ${t('analytics.note')}`}
      </p>
    </section>
  )
}

/** Proportion check against ANSUR II for a body field, once height is known; null when fine. */
function proportionOf(k: FieldKey, form: Form): ProportionCheck | null {
  const v = num(form.v[k])
  if (v === null || v <= 0) return null
  if (k === 'height') {
    const c = checkHeight(v)
    return c.kind === 'ok' ? null : c
  }
  if (k !== 'inseam' && k !== 'torso' && k !== 'arm' && k !== 'shoulderWidth') return null
  const h = num(form.v.height)
  if (h === null || checkHeight(h).kind !== 'ok' || h < 1000) return null
  const c = checkProportion(k, v, h)
  return c.kind === 'ok' ? null : c
}

/** One big number. `tried`: Continue was pressed, so an empty required box says so. */
function BodyField({ k, form, set, onFocus, tried, optional }: { k: FieldKey; form: Form; set: Set; onFocus: () => void; tried: boolean; optional?: boolean }) {
  const t = useT()
  const u = useUnits()
  const unit = t(u.units === 'in' ? 'unit.in' : 'unit.cm')
  const st = status(k, form.v[k])
  const pc = proportionOf(k, form)
  const put = (v: string) => set({ v: { ...form.v, [k]: v } })
  const [lo, hi] = RANGES[k]
  const msg = st.kind === 'invalid' ? t('err.positive')
    : st.kind === 'empty' ? (tried && !optional ? t('err.empty') : '')
    : pc?.kind === 'unit' ? t('s.err.unit', { v: `${bodyNum(u, pc.mm)} ${unit}` })
    : pc?.kind === 'odd' ? t('s.err.odd', { lo: bodyNum(u, pc.lo), hi: `${bodyNum(u, pc.hi)} ${unit}` })
    : st.kind === 'range' ? t('err.range', { min: bodyNum(u, lo), max: `${bodyNum(u, hi)} ${unit}` })
    : ''
  return (
    <div className={`num ${msg ? 'warn' : ''}`}>
      <label>
        <span className="lbl">{t(fieldLabel(k))}</span>
        {k !== 'height' && <small>{t(fieldHow(k))}</small>}
        <span className="inp">
          <LenInput cm value={form.v[k]} onValue={put} onFocus={onFocus} step="any" id={`f-${k}`}
            placeholder={optional ? t('s.auto') : undefined}
            aria-invalid={msg !== '' && st.kind !== 'range' && st.kind !== 'ok'} aria-describedby={msg ? `e-${k}` : undefined} />
          <i>{unit}</i>
        </span>
      </label>
      {msg && (
        <p className="msg" id={`e-${k}`} role="alert">
          {msg}
          {pc?.kind === 'unit' && <> <button type="button" className="link" onClick={() => put(String(pc.mm))}>{t('s.err.unit.fix')}</button></>}
        </p>
      )}
    </div>
  )
}

export function BodyStep({ form, set, tried, onExample }: { form: Form; set: Set; tried: boolean; onExample: () => void }) {
  const t = useT()
  const [focus, setFocus] = useState<FieldKey>('height')
  const [cam, setCam] = useState(false)
  const [more, setMore] = useState(() => BODY_OPTIONAL.some((k) => form.v[k] !== ''))
  const field = (k: FieldKey, optional?: boolean) => (
    <BodyField key={k} k={k} form={form} set={set} onFocus={() => setFocus(k)} tried={tried} optional={optional} />
  )
  return (
    <>
      <h2 tabIndex={-1}>{t('s.body')}</h2>
      <div className="measure">
        <BodyFigure active={focus} />
        <div>
          {BODY_REQUIRED.map((k) => field(k))}
        </div>
      </div>
      <details className="fold" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
        <summary>{t('s.body.more')}</summary>
        {BODY_OPTIONAL.map((k) => field(k, true))}
        <button className="link" onClick={() => setCam(true)} disabled={!validField('height', form.v.height)}>{t('cam.open')}</button>
      </details>
      {form.v.height === '' && <button className="link" onClick={onExample}>{t('example')}</button>}
      {cam && (
        <Suspense fallback={null}>
          <CameraMeasure
            heightMm={num(form.v.height) ?? 1750}
            onClose={() => setCam(false)}
            onApply={(m) => set({
              v: {
                ...form.v,
                inseam: String(m.inseam), torso: String(m.torso), shoulderWidth: String(m.shoulderWidth),
                ...(m.arm > 0 ? { arm: String(m.arm) } : {}),
              },
            })}
          />
        </Suspense>
      )}
    </>
  )
}

const FLEX: Flexibility[] = [0, 1, 2, 3]
const GOALS: Goal[] = ['comfort', 'endurance', 'race', 'aero']

export function RideStep({ form, set, tried }: { form: Form; set: Set; tried: boolean }) {
  const t = useT()
  return (
    <>
      <h2 tabIndex={-1}>{t('s.ride')}</h2>
      <p className="q" id="q-flex">{t('s.flex')}</p>
      <div className="opts" role="group" aria-labelledby="q-flex">
        {FLEX.map((f) => (
          <button key={f} aria-pressed={form.flex === f} onClick={() => set({ flex: f })}>{t(`s.flex.${f}` as Key)}</button>
        ))}
      </div>
      {tried && form.flex === null && <p className="msg" role="alert">{t('s.pick')}</p>}
      <p className="q" id="q-goal">{t('s.goal')}</p>
      <div className="opts" role="group" aria-labelledby="q-goal">
        {GOALS.map((g) => (
          <button key={g} aria-pressed={form.goal === g} onClick={() => set({ goal: g })}>
            {t(`goal.${g}` as Key)}<small>{t(`goal.${g}.d` as Key)}</small>
          </button>
        ))}
      </div>
      {tried && form.goal === null && <p className="msg" role="alert">{t('s.pick')}</p>}
      <AdaptPanel value={form.adapt} onChange={(adapt) => set({ adapt })} />
    </>
  )
}

const BARS: CurKey[] = ['stemLength', 'stemAngle', 'spacers']

export function BikeStep({ form, set, tried }: { form: Form; set: Set; tried: boolean }) {
  const t = useT()
  const u = useUnits()
  const given = BARS.filter((k) => form.cur[k].trim() !== '').length
  const [bars] = useState(given > 0)
  const cur = (k: CurKey): ReactNode => (
    <div className="num" key={k}>
      <label>
        <span className="lbl">{t(`cur.${k}` as Key)}</span>
        <small>{t(`cur.${k}.how` as Key)}</small>
        <span className="inp">
          {k === 'stemAngle' ? (
            // text keyboard: phone number pads often have no minus key
            <input type="text" inputMode="text" autoComplete="off" placeholder="-6" value={form.cur[k]}
              onChange={(e) => set({ cur: { ...form.cur, [k]: e.target.value.replace(/[−–—]/g, '-').replace(/[^\d.+-]/g, '') } })} />
          ) : (
            <LenInput value={form.cur[k]} placeholder={k === 'saddleHeight' ? t('s.optional') : undefined} onValue={(v) => set({ cur: { ...form.cur, [k]: v } })} />
          )}
          <i>{k === 'stemAngle' ? '°' : u.label}</i>
        </span>
      </label>
    </div>
  )
  return (
    <>
      <h2 tabIndex={-1}>{t('s.bike')}</h2>
      <BikePicker form={form} set={set} tried={tried} />
      {cur('saddleHeight')}
      <details className="fold" open={bars}>
        <summary>{t('s.bars')}</summary>
        {BARS.map((k) => cur(k))}
        {given > 0 && given < 3 && <p className="msg">{t('s.bars.missing')}</p>}
      </details>
      <details className="fold">
        <summary>{t('s.parts')}</summary>
        <PartsNow form={form} set={set} />
      </details>
    </>
  )
}
