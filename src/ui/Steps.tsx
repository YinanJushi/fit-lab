// The screens before the result: welcome, two measurements, how you ride, your bike.
import { useState, type ReactNode } from 'react'
import { analyticsOn } from '../analytics'
import { CLEAT_TABLE } from '../engine/cleat'
import { PART_LIMITS, unitFix } from '../engine/limits'
import type { Flexibility, Goal } from '../engine/types'
import { useT, type Key } from '../i18n'
import { AdaptPanel } from './Extras'
import { BikeMeasure, MARKS, type Mark } from './BikeSide'
import { BikePicker, PartsNow } from './BikePicker'
import {
  BAR_FIELDS, HOOD_PICKS, BODY_OPTIONAL, BODY_REQUIRED, RANGES, addSure, barProblem, bodyDoubt, bodyKey, fieldHow, fieldLabel, num, putTake, saddleProblem, status, sureKey, sureOnce, takes, twiceProblem, wantsBars, type CurKey, type FieldKey, type Form, type TwiceKey,
} from './form'
import { useHistory } from './history'
import { hoodWord, tiltWord } from './TuneScreen'
import { BodyFigure, RiderHero } from './RiderPhoto'
import { bodyNum, feetTyped, LenInput, signedText, useUnits } from './units'

type Set = (p: Partial<Form>) => void

export function Home({ form, set, onOwn, onBuy, onPhoto, onTransfer, onSaves, onLast, onCheck }: {
  form: Form; set: Set; onOwn: () => void; onBuy: () => void; onPhoto: () => void; onTransfer: () => void; onSaves: () => void
  /** the answers for a result are still here */
  onLast?: () => void
  /** a change is waiting for the rider's word on how it rides */
  onCheck?: () => void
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
      <div className="photo" data-art><RiderHero /></div>
      <div className="cta">
        {onCheck && <button className="primary" onClick={onCheck}>{t('s.home.check')}</button>}
        <button className={onCheck ? 'secondary' : 'primary'} onClick={onOwn}>{t('s.home.own')}</button>
        {!onCheck && <button className="secondary" onClick={onBuy}>{t('s.home.buy')}</button>}
        <div className="links">
          {onCheck && <button className="link" onClick={onBuy}>{t('s.home.buy')}</button>}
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

/** The second reading of a figure that everything rests on, in the same row as the first. */
function Again({ k, form, set, err }: { k: TwiceKey; form: Form; set: Set; err: boolean }) {
  const t = useT()
  const [a, b] = takes(form, k)
  if ((num(a) ?? 0) < 300) return null
  return <LenInput cm={k === 'inseam'} step="any" className="again" value={b} onValue={(v) => set(putTake(form, k, 1, v))} placeholder={t('s.twice')} aria-label={`${t(k === 'inseam' ? 'f.inseam' : 'cur.saddleHeight')}, ${t('s.twice')}`} aria-invalid={err} />
}
/** What to say about the two readings; nothing while the second is still being typed. */
function useTwice(form: Form, k: TwiceKey, tried: boolean) {
  const t = useT(), u = useUnits()
  const p = twiceProblem(form, k), [a, b] = takes(form, k).map(num)
  if (p === 'again') return tried ? t(k === 'inseam' ? 's.twice.inseam' : 's.twice.saddle') : ''
  if (p !== 'apart' || (!tried && b! < a! * 0.7)) return ''
  return t('s.twice.apart', { n: k === 'inseam' ? `${bodyNum(u, Math.abs(a! - b!))} ${t(u.units === 'in' ? 'unit.in' : 'unit.cm')}` : u.len(Math.abs(a! - b!)) })
}

/** One big number. `tried`: Continue was pressed, so an empty required box says so. */
function BodyField({ k, form, set, onFocus, tried, optional, use, twice }: { /** asked for two readings */ twice?: boolean; k: FieldKey; form: Form; set: Set; onFocus?: () => void; tried: boolean; optional?: boolean; use?: Key }) {
  const t = useT()
  const u = useUnits()
  const unit = t(u.units === 'in' ? 'unit.in' : 'unit.cm')
  const st = status(k, form.v[k])
  const d = bodyDoubt(form, k)
  const put = (v: string) => set(twice ? putTake(form, 'inseam', 0, v) : { v: { ...form.v, [k]: v } })
  const second = useTwice(form, 'inseam', tried)
  const [lo, hi] = RANGES[k]
  // 5.9 in an inch box is five foot nine
  const feet = k === 'height' && u.units === 'in' && st.kind === 'range' ? feetTyped(Number(form.v[k])) : null
  const msg = feet ? t('s.err.feet', feet.mm === null ? { ft: 5, in: 9, v: 69 } : { ft: feet.ft, in: feet.in, v: feet.ft * 12 + feet.in })
    : st.kind === 'invalid' ? t('err.positive')
    : st.kind === 'empty' ? (tried && !optional ? t('err.empty', { f: t(fieldLabel(k)) }) : '')
    : d?.kind === 'unit' ? t('s.err.unit', { v: `${bodyNum(u, d.mm)} ${unit}` })
    : d ? t('s.err.odd', { lo: bodyNum(u, d.lo), hi: `${bodyNum(u, d.hi)} ${unit}` })
    : k === 'height' && st.kind === 'range' ? t('err.range', { min: bodyNum(u, lo), max: `${bodyNum(u, hi)} ${unit}` })
    : twice ? second : ''
  return (
    <div className={`num ${msg ? 'warn' : ''}`}>
      <label>
        <span className="lbl">{t(fieldLabel(k))}</span>
        {k !== 'height' && <small>{t(fieldHow(k))}{use && <><br />{t(use)}</>}</small>}
        <span className="inp">
          <LenInput cm value={twice ? takes(form, 'inseam')[0] : form.v[k]} onValue={put} onFocus={onFocus} step="any" id={`f-${k}`}
            placeholder={optional ? t('s.auto') : undefined}
            aria-invalid={msg !== ''} aria-describedby={msg ? `e-${k}` : undefined} />
          {twice && <Again k="inseam" form={form} set={set} err={msg !== ''} />}
          <i>{unit}</i>
        </span>
      </label>
      {msg && (
        <p className="msg" id={`e-${k}`} role="alert">
          {msg}
          {(feet ? feet.mm !== null : d?.kind === 'unit') && <> <button type="button" className="link" onClick={() => put(String(feet ? feet.mm : d?.kind === 'unit' ? d.mm : ''))}>{t('s.err.unit.fix')}</button></>}
          {d?.kind === 'odd' && <> <button type="button" className="link" onClick={() => set(addSure(form, bodyKey(form, k)))}>{t('s.err.sure')}</button></>}
          {twice && !d && msg === second && twiceProblem(form, 'inseam') === 'again' && <> <button type="button" className="link" onClick={() => set(sureOnce(form, 'inseam'))}>{t('s.twice.once')}</button></>}
        </p>
      )}
    </div>
  )
}

/** Owners give two numbers; torso and arm are asked with the bars, where they count. Shoppers can add them here. */
export function BodyStep({ form, set, tried, onExample, onMeasure, owner, focus, setFocus }: { owner: boolean; focus: string; setFocus: (k: string) => void; form: Form; set: Set; tried: boolean; onExample: () => void; onMeasure: () => void }) {
  const t = useT()
  const [more, setMore] = useState(() => BODY_OPTIONAL.some((k) => form.v[k] !== ''))
  const field = (k: FieldKey, use?: Key) => (
    <BodyField key={k} k={k} form={form} set={set} onFocus={() => setFocus(k)} tried={tried} optional={use !== undefined} use={use} twice={owner && k === 'inseam'} />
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
        <button className="link" onClick={onMeasure}>{t('s.home.photo')}</button>
        {form.v.height === '' && <button className="link" onClick={onExample}>{t('example')}</button>}
      </div>
    </>
  )
}

/** Clipped in or not, what size of shoe, and where the pedal sits under it now. */
export function FeetStep({ form, set, tried }: { form: Form; set: Set; tried: boolean }) {
  const t = useT(), u = useUnits()
  const ball = form.cur.ball ?? '', [lo, hi] = PART_LIMITS.ball
  const bad = barProblem('ball', ball) === 'invalid' ? t('err.range', { min: u.num(lo), max: u.len(hi) }) : ''
  return (
    <>
      <h2 tabIndex={-1} id="q-clip">{t('s.clip')}</h2>
      <div className="opts" role="group" aria-labelledby="q-clip">
        {[true, false].map((c) => (
          <button key={String(c)} aria-pressed={form.clip === c} onClick={() => set({ clip: c })}>{t(c ? 's.clip.yes' : 's.clip.no')}<small>{t(c ? 's.clip.yes.d' : 's.clip.no.d')}</small></button>
        ))}
      </div>
      {tried && form.clip === undefined && <p className="msg" role="alert">{t('s.pick')}</p>}
      {form.clip && (
        <div className="reveal">
          <p className="q" id="q-shoe">{t('s.shoe')} <small>{t('s.shoe.d')}</small></p>
          <div className="chips" role="group" aria-labelledby="q-shoe">
            {[...CLEAT_TABLE.map(({ sizes: [a, b] }) => [String(a), `${a}–${b}`]), ['', t('s.shoe.none')]].map(([v, name]) => (
              <button key={v} type="button" className={`chip ${form.shoe === v ? 'on' : ''}`} aria-pressed={form.shoe === v} onClick={() => set({ shoe: v })}>{name}</button>
            ))}
          </div>
          {tried && form.shoe === undefined && <p className="msg" role="alert">{t('s.pick')}</p>}
          <div className={`num ${bad ? 'warn' : ''}`}>
            <label>
              <span className="lbl">{t('cur.ball')}</span>
              <small>{t('cur.ball.how')}</small>
              <span className="inp">
                <LenInput signed value={ball} placeholder={t('s.optional')} onValue={(v) => set({ cur: { ...form.cur, ball: v } })} aria-invalid={bad !== ''} aria-describedby={bad ? 'e-ball' : undefined} />
                <i>{u.label}</i>
              </span>
            </label>
            {bad && <p className="msg" id="e-ball" role="alert">{bad}</p>}
          </div>
        </div>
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
  const second = useTwice(form, 'saddleHeight', tried)
  const cur = (k: CurKey & Mark, needed?: boolean): ReactNode => {
    const two = k === 'saddleHeight'
    const bad = needed || k === 'saddleBack' ? barProblem(k, form.cur[k] ?? '') : null
    const n = num(form.cur[k] ?? ''), cm = k === 'stemLength' && bad === 'invalid' && n !== null ? unitFix(n, PART_LIMITS.stemLength) : null
    const d = cm !== null ? { kind: 'unit' as const, mm: cm } : k === 'saddleHeight' && !seat?.sure ? seat?.doubt : undefined
    // an empty box, or a minus sign still waiting for its number, only complains once Continue was pressed
    const blank = !bad || !needed || (!tried && (bad === 'empty' || k === 'stemAngle')) ? '' : k === 'spacers' && bad === 'empty' ? t('s.bars.zero') : bad === 'empty' ? t('err.empty', { f: t(`cur.${k}` as Key) }) : ''
    const [lo, hi] = PART_LIMITS[k as 'stemLength' | 'stemAngle' | 'spacers' | 'saddleBack'] ?? [0, 0]
    const limit = bad === 'invalid' && n !== null && (tried || k !== 'stemAngle' || Math.abs(n) >= 45) ? t('err.range', k === 'stemAngle' ? { min: `${lo}°`, max: `${hi}°` } : { min: u.num(lo), max: u.len(hi) }) : ''
    const msg = d ? (d.kind === 'unit' ? t('s.err.unit', { v: u.len(d.mm) }) : t(d.kind === 'no' ? 's.err.seat' : 's.err.seat.far', usual!)) : limit || blank || (two ? second : '')
    const put = (v: string) => set(two ? putTake(form, 'saddleHeight', 0, v) : { cur: { ...form.cur, [k]: v } })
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
                onChange={(e) => set({ cur: { ...form.cur, [k]: signedText(e.target.value) } })} />
            ) : (
              <LenInput signed={k === 'saddleBack'} value={two ? takes(form, 'saddleHeight')[0] : form.cur[k] ?? ''} placeholder={needed ? undefined : t('s.optional')} onValue={put} {...err} />
            )}
            {two && <Again k="saddleHeight" form={form} set={set} err={msg !== ''} />}
            <i>{k === 'stemAngle' ? '°' : u.label}</i>
          </span>
        </label>
        {msg && (
          <p className="msg" id={`e-${k}`} role="alert">
            {msg}
            {d?.kind === 'unit' && <> <button type="button" className="link" onClick={() => put(String(d.mm))}>{t('s.err.unit.fix')}</button></>}
            {d?.kind === 'far' && <> <button type="button" className="link" onClick={() => set(addSure(form, sureKey(form)))}>{t('s.err.sure')}</button></>}
            {two && !d && msg === second && twiceProblem(form, 'saddleHeight') === 'again' && <> <button type="button" className="link" onClick={() => set(sureOnce(form, 'saddleHeight'))}>{t('s.twice.once')}</button></>}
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
        {cur('saddleBack')}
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
