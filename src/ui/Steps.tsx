// The screens before the result: welcome, two measurements, how you ride, your bike.
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { analyticsOn } from '../analytics'
import { PART_LIMITS, unitFix } from '../engine/limits'
import type { Flexibility, Goal } from '../engine/types'
import { useT, type Key } from '../i18n'
import { AdaptPanel } from './Extras'
import { BikeMeasure, MARKS, type Mark } from './BikeSide'
import { BikePicker, PartsNow } from './BikePicker'
import {
  BAR_FIELDS, HOOD_PICKS, BODY_OPTIONAL, BODY_REQUIRED, RANGES, addSure, barProblem, bodyDoubt, bodyKey, fieldHow, fieldLabel, num, saddleProblem, status, sureKey, validField, wantsBars, type CurKey, type FieldKey, type Form,
} from './form'
import { useHistory } from './history'
import { hoodWord, tiltWord } from './TuneScreen'
import { BodyFigure, RiderHero } from './RiderPhoto'
import { bodyNum, LenInput, useUnits } from './units'

const CameraMeasure = lazy(() => import('./CameraMeasure'))

type Set = (p: Partial<Form>) => void

export function Home({ form, set, onOwn, onBuy, onPhoto, onTransfer, onSaves, onLast }: {
  form: Form; set: Set; onOwn: () => void; onBuy: () => void; onPhoto: () => void; onTransfer: () => void; onSaves: () => void
  /** the answers for a result are still here */
  onLast?: () => void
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
          {onLast && <button className="link" onClick={onLast}>{t('s.home.last')}</button>}
          {list.length > 0 && <button className="link" onClick={onSaves}>{t('s.home.saves')}</button>}
          <button className="link" onClick={onPhoto}>{t('s.home.photo')}</button>
          <button className="link" onClick={onTransfer}>{t('s.home.transfer')}</button>
        </div>
      </div>
      <p className="credit">
        <a href="https://unsplash.com/photos/LFv9vVBLmwM" target="_blank" rel="noreferrer">{t('s.credit')}</a>
        {' '}{t('s.private')}{analyticsOn() && ` ${t('analytics.note')}`}
      </p>
    </section>
  )
}

/** One big number. `tried`: Continue was pressed, so an empty required box says so. */
function BodyField({ k, form, set, onFocus, tried, optional, use }: { k: FieldKey; form: Form; set: Set; onFocus?: () => void; tried: boolean; optional?: boolean; use?: Key }) {
  const t = useT()
  const u = useUnits()
  const unit = t(u.units === 'in' ? 'unit.in' : 'unit.cm')
  const st = status(k, form.v[k])
  const d = bodyDoubt(form, k)
  const put = (v: string) => set({ v: { ...form.v, [k]: v } })
  const [lo, hi] = RANGES[k]
  const msg = st.kind === 'invalid' ? t('err.positive')
    : st.kind === 'empty' ? (tried && !optional ? t('err.empty', { f: t(fieldLabel(k)) }) : '')
    : d?.kind === 'unit' ? t('s.err.unit', { v: `${bodyNum(u, d.mm)} ${unit}` })
    : d ? t('s.err.odd', { lo: bodyNum(u, d.lo), hi: `${bodyNum(u, d.hi)} ${unit}` })
    : k === 'height' && st.kind === 'range' ? t('err.range', { min: bodyNum(u, lo), max: `${bodyNum(u, hi)} ${unit}` })
    : ''
  return (
    <div className={`num ${msg ? 'warn' : ''}`}>
      <label>
        <span className="lbl">{t(fieldLabel(k))}</span>
        {k !== 'height' && <small>{t(fieldHow(k))}{use && <><br />{t(use)}</>}</small>}
        <span className="inp">
          <LenInput cm value={form.v[k]} onValue={put} onFocus={onFocus} step="any" id={`f-${k}`}
            placeholder={optional ? t('s.auto') : undefined}
            aria-invalid={msg !== ''} aria-describedby={msg ? `e-${k}` : undefined} />
          <i>{unit}</i>
        </span>
      </label>
      {msg && (
        <p className="msg" id={`e-${k}`} role="alert">
          {msg}
          {d?.kind === 'unit' && <> <button type="button" className="link" onClick={() => put(String(d.mm))}>{t('s.err.unit.fix')}</button></>}
          {d?.kind === 'odd' && <> <button type="button" className="link" onClick={() => set(addSure(form, bodyKey(form, k)))}>{t('s.err.sure')}</button></>}
        </p>
      )}
    </div>
  )
}

/** Owners give two numbers; torso and arm are asked with the bars, where they count. Shoppers can add them here. */
export function BodyStep({ form, set, tried, onExample, owner, focus, setFocus }: { owner: boolean; focus: string; setFocus: (k: string) => void; form: Form; set: Set; tried: boolean; onExample: () => void }) {
  const t = useT()
  const [cam, setCam] = useState(false)
  /** the camera needs the height first */
  const [asked, setAsked] = useState(false)
  const [more, setMore] = useState(() => BODY_OPTIONAL.some((k) => form.v[k] !== ''))
  const field = (k: FieldKey, use?: Key) => (
    <BodyField key={k} k={k} form={form} set={set} onFocus={() => setFocus(k)} tried={tried || (asked && k === 'height')} optional={use !== undefined} use={use} />
  )
  const camera = (
    <button className="link" onClick={() => {
      if (validField('height', form.v.height)) { setCam(true); return }
      setAsked(true)
      document.getElementById('f-height')?.focus()
    }}>{t('cam.open')}</button>
  )
  return (
    <>
      <h2 tabIndex={-1} id="q-what">{t(owner ? 's.what' : 's.body')}</h2>
      {owner && (
        <div className="opts" role="group" aria-labelledby="q-what">
          {[false, true].map((b) => (
            <button key={String(b)} aria-pressed={wantsBars(form) === b} onClick={() => set({ bars: b })}>
              {t(b ? 's.what.both' : 's.what.saddle')}<small>{t(b ? 's.what.both.d' : 's.what.saddle.d')}</small>
            </button>
          ))}
        </div>
      )}
      <div className="measure">
        <div className="in-page"><BodyFigure active={focus} /></div>
        <div>
          {BODY_REQUIRED.map((k) => field(k))}
        </div>
      </div>
      {!owner && (
        <details className="fold" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary>{t('s.body.more')}<small>{t('s.body.more.d')}</small></summary>
          {BODY_OPTIONAL.map((k) => field(k, k === 'shoulderWidth' ? 's.use.width' : 's.use.size'))}
        </details>
      )}
      <div className="links">
        {camera}
        {form.v.height === '' && <button className="link" onClick={onExample}>{t('example')}</button>}
      </div>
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

export function BikeStep({ form, set, tried }: { form: Form; set: Set; tried: boolean }) {
  const t = useT()
  return (
    <>
      <h2 tabIndex={-1}>{t('s.bike')}</h2>
      <BikePicker form={form} set={set} tried={tried} />
    </>
  )
}

/** A setting picked from a few; the bike behind the page takes it at once. Picking it again clears it. */
function Dial({ label, how, value, picks, onPick, onOpen }: { label: string; how: string; value: string; picks: [string, string][]; onPick: (v: string) => void; onOpen: () => void }) {
  return (
    <div className="dial" role="group" aria-label={label} onFocus={onOpen}>
      <p className="lbl">{label}</p>
      <small>{how}</small>
      <div className="chips">
        {picks.map(([v, name]) => <button key={v} type="button" className={`chip ${value === v ? 'on' : ''}`} aria-pressed={value === v} onClick={() => { onOpen(); onPick(value === v ? '' : v) }}>{name}</button>)}
      </div>
    </div>
  )
}

/** The set-up on the bike now. The picture shows where the number being typed is measured. */
export function NowStep({ form, set, tried, focus, setFocus, flat }: { form: Form; set: Set; tried: boolean; focus: string; setFocus: (k: string) => void; /** no 3D behind the page: draw the picture in it */ flat: boolean }) {
  const t = useT()
  const u = useUnits()
  const bars = wantsBars(form)
  const [more] = useState(form.v.torso !== '' || form.v.arm !== '')
  const seat = saddleProblem(form)
  const usual = seat && { lo: u.num(seat.band[0]), hi: u.len(seat.band[1]) }
  const cur = (k: CurKey & Mark, needed?: boolean): ReactNode => {
    const bad = needed ? barProblem(k, form.cur[k] ?? '') : null
    const n = num(form.cur[k] ?? ''), cm = k === 'stemLength' && bad === 'invalid' && n !== null ? unitFix(n, PART_LIMITS.stemLength) : null
    const d = cm !== null ? { kind: 'unit' as const, mm: cm } : k === 'saddleHeight' && !seat?.sure ? seat?.doubt : undefined
    // an empty box, or a minus sign still waiting for its number, only complains once Continue was pressed
    const blank = !bad || (!tried && (bad === 'empty' || k === 'stemAngle')) ? '' : k === 'spacers' && bad === 'empty' ? t('s.bars.zero') : bad === 'empty' ? t('err.empty', { f: t(`cur.${k}` as Key) }) : ''
    const [lo, hi] = PART_LIMITS[k as 'stemLength' | 'stemAngle' | 'spacers'] ?? [0, 0]
    const limit = bad === 'invalid' && n !== null && (tried || k !== 'stemAngle' || Math.abs(n) >= 45) ? t('err.range', k === 'stemAngle' ? { min: `${lo}°`, max: `${hi}°` } : { min: u.num(lo), max: u.len(hi) }) : ''
    const msg = d ? (d.kind === 'unit' ? t('s.err.unit', { v: u.len(d.mm) }) : t(d.kind === 'no' ? 's.err.seat' : 's.err.seat.far', usual!)) : limit || blank
    const err = msg ? { 'aria-invalid': true, 'aria-describedby': `e-${k}` } : {}
    return (
      <div className={`num ${msg ? 'warn' : ''}`} key={k} onFocus={() => setFocus(k)}>
        <label>
          <span className="lbl">{t(`cur.${k}` as Key)}</span>
          <small>{t(`cur.${k}.how` as Key)}</small>
          <span className="inp">
            {k === 'stemAngle' ? (
              // text keyboard: phone number pads often have no minus key
              <input type="text" inputMode="text" autoComplete="off" placeholder="-6" value={form.cur[k]} {...err}
                onChange={(e) => set({ cur: { ...form.cur, [k]: e.target.value.replace(/[−–—]/g, '-').replace(/[^\d.+-]/g, '') } })} />
            ) : (
              <LenInput value={form.cur[k]} placeholder={needed ? undefined : t('s.optional')} onValue={(v) => set({ cur: { ...form.cur, [k]: v } })} {...err} />
            )}
            <i>{k === 'stemAngle' ? '°' : u.label}</i>
          </span>
        </label>
        {msg && (
          <p className="msg" id={`e-${k}`} role="alert">
            {msg}
            {d?.kind === 'unit' && <> <button type="button" className="link" onClick={() => set({ cur: { ...form.cur, [k]: String(d.mm) } })}>{t('s.err.unit.fix')}</button></>}
            {d?.kind === 'far' && <> <button type="button" className="link" onClick={() => set(addSure(form, sureKey(form)))}>{t('s.err.sure')}</button></>}
          </p>
        )}
      </div>
    )
  }
  return (
    <>
      <h2 tabIndex={-1}>{t('s.now')}</h2>
      {flat && <BikeMeasure active={focus in MARKS ? focus as Mark : null} />}
      <div className={bars ? 'cells' : undefined}>
        {cur('saddleHeight')}
        {bars && (BAR_FIELDS as (CurKey & Mark)[]).map((k) => cur(k, true))}
      </div>
      <details className="fold" open={more}>
        <summary>{t('s.fine.more')}<small>{t(bars ? 's.fine.more.d' : 's.fine.more.seat')}</small></summary>
        <Dial label={t('s.part.tilt')} how={t('s.tilt.ask')} value={form.cur.saddleTilt ?? ''} onOpen={() => setFocus('saddleTilt')} onPick={(v) => set({ cur: { ...form.cur, saddleTilt: v } })}
          picks={[-3, -1, 0, 1, 2, 4, 6].map((n) => [String(n), tiltWord(t, n)])} />
        {bars && <Dial label={t('s.part.hoods')} how={t('s.hood.ask')} value={form.cur.hoodTurn ?? ''} onOpen={() => setFocus('hoodTurn')} onPick={(v) => set({ cur: { ...form.cur, hoodTurn: v } })}
          picks={Object.values(HOOD_PICKS).map((n) => [String(n), t(hoodWord(n))])} />}
        {bars && (['torso', 'arm'] as const).map((k) => <BodyField key={k} k={k} form={form} set={set} tried={tried} optional />)}
        <PartsNow form={form} set={set} />
      </details>
    </>
  )
}
