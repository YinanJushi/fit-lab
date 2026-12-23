// Every figure in one place, for a shop or a fitter: a drawing, what to set, and the measurements.
// The page and the PDF are the same sheet; the browser's "Save as PDF" prints it.
import { useMemo, useState, type ReactNode } from 'react'
import type { Bike } from '../data/bikes'
import { cleatCheck } from '../engine/cleat'
import { hoodCheck, tiltCheck } from '../engine/details'
import { computeFit } from '../engine/fit'
import { proReport, type ProKey } from '../engine/report'
import { foreCheck } from '../engine/owner'
import { evaluateSizes } from '../engine/sizes'
import { recommendTires, type BikeKind } from '../engine/tires'
import type { FitInput, FitResult, WarningCode } from '../engine/types'
import { termNote, useT, type Key } from '../i18n'
import { Drawing } from './BikeSide'
import { Compare } from './Compare'
import { REPO, SizeTable } from './Extras'
import { estimatedFields, num, wantsBars, type Form, type CurKey } from './form'
import { useHistory } from './history'
import { planOf } from './plan'
import { sizeLabel } from './sizeLabel'
import { hoodWord, tiltWord } from './TuneScreen'
import { itemsOf, modeOf, noseThen, tuneOf } from './tune'
import { Sources } from './Sources'
import { clearAll } from './storage'
import { useUnits } from './units'

/** Warning parameters that are lengths get printed in the rider's unit. */
const LEN_PARAMS: Partial<Record<WarningCode, string[]>> = {
  saddle_change_large: ['change'],
  rail_out_of_range: ['rail'],
  rail_out_no_post: ['rail'],
  flexibility_limited: ['drop'],
  drop_capped: ['drop'],
}
function lenParams(w: { code: WarningCode; params?: Record<string, number | string> }, u: ReturnType<typeof useUnits>) {
  if (!w.params) return undefined
  const keys = LEN_PARAMS[w.code] ?? []
  return Object.fromEntries(Object.entries(w.params).map(([k, v]) => [k, keys.includes(k) ? u.len(Number(v)) : v]))
}

/** Lines of the measurement table that depend on the stem, angle and spacers. */
const COCKPIT: ProKey[] = ['handlebarReach', 'handlebarDrop', 'gripReach', 'gripDrop', 'bbToGrip', 'barStackReach']
/** Letters tie the drawing to the tables. */
const MARK: Partial<Record<ProKey, string>> = { saddleHeight: 'A', handlebarReach: 'D', handlebarDrop: 'E' }

/** One line of the main table. No `change`: nothing to compare with. */
interface Line { id?: string; k: string; note?: string; now?: string; to: string; change?: string; hot?: boolean }

/** A line of the plain tables: a name and a figure. */
interface Cell { id?: string; k: string; note?: string; v: string; tag?: string }

export function FullReport({ input, kind, maxTire, bike, size, form, owner }: {
  /** true: they ride this bike, so only say how to set it up; false: they are choosing one */
  owner: boolean
  form: Form
  input: FitInput
  kind: BikeKind
  maxTire?: number
  bike?: Bike
  size?: string
}) {
  const t = useT()
  const u = useUnits()
  const { list } = useHistory()
  const r: FitResult = useMemo(() => computeFit(input), [input])
  /** what is still to do, when the list was made from how the bike feels */
  const todo = useMemo(() => {
    if (!owner || modeOf(form) === 'rule') return null
    const l = tuneOf(form)
    return itemsOf(form, l).filter((i) => !l.did.includes(i.key))
  }, [form, owner])
  const nose = useMemo(() => (owner ? noseThen(form) : null), [form, owner])
  const plan = useMemo(() => {
    const seat = todo?.find((i) => i.key === 'saddle'), front = todo?.find((i) => i.key === 'cockpit')
    // the saddle goes along with the cleats: in range before and after, so the check alone would leave it
    const follow = owner && !todo ? itemsOf(form, tuneOf(form)).find((i) => i.key === 'saddle' && !tuneOf(form).did.includes('saddle')) : undefined
    return planOf(input, r, owner, todo ? { saddle: seat?.key === 'saddle' ? seat.to : undefined, bars: front?.key === 'cockpit' ? front.to : undefined } : undefined, nose ?? undefined, follow?.key === 'saddle' && follow.follows ? follow.to : undefined)
  }, [input, r, owner, todo, nose, form])
  const pro = useMemo(() => proReport(input, plan.fit), [input, plan])
  const tires = recommendTires(kind, input.goal, maxTire)
  const estimated = estimatedFields(form)
  const { frame: _frame, ...rider } = input
  const bikeName = bike ? `${bike.brand} ${bike.model}` : ''
  const warnKey = (c: WarningCode) => `warn.${c}` as Key
  const misfit = r.frameMismatch !== null
  const { saddle, bars } = plan
  const hideStem = bars.state === 'size'
  /** An owner's result that needs the cockpit at its limits is more likely a model error than a
   *  reason to buy parts, so they keep what they have. (Someone who only sets the saddle has
   *  given no stem or spacers, so there is nothing to tell them about.) */
  const ownLimit = bars.state === 'leave'
  const fc = r.frameChange
  const parts = [
    Math.abs(fc.reach) >= 5 ? t(fc.reach > 0 ? 'fc.reach.more' : 'fc.reach.less', { n: u.len(Math.abs(fc.reach)) }) : '',
    Math.abs(fc.stack) >= 5 ? t(fc.stack > 0 ? 'fc.stack.more' : 'fc.stack.less', { n: u.len(Math.abs(fc.stack)) }) : '',
  ].filter(Boolean).join(t('fc.join'))
  // same sign on both = a different size of this bike; opposite signs = a different geometry
  // (a stem change absorbs a small reach difference, so geometry advice needs both to be clearly off)
  const opposite = Math.abs(fc.reach) >= 15 && Math.abs(fc.stack) >= 15 && fc.reach > 0 !== fc.stack > 0
  const main = Math.abs(fc.stack) >= Math.abs(fc.reach) ? fc.stack : fc.reach
  const advice = opposite ? (fc.stack > 0 ? 'fc.geo.taller' : 'fc.geo.lower') : main > 0 ? 'fc.size.up' : 'fc.size.down'
  const sizeTip = useMemo(() => {
    if (!misfit || !bike || owner) return null
    const best = evaluateSizes(bike.sizes, rider).find((row) => row.verdict === 'best')
    if (!best || best.label === size) return { none: true as const }
    const f = bike.sizes.find((s) => s.label === best.label)!
    const alt = computeFit({ ...input, frame: { stack: f.stack, reach: f.reach, hta: f.hta, sta: f.sta } })
    return { none: false as const, size: sizeLabel(best.label), stem: alt.stemLength, stack: f.stack, reach: f.reach, edge: alt.frameMismatch !== null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [misfit, bike, size, input])
  /** the table already says how far, and by which step, to move the saddle */
  const warnings = r.warnings.filter((w) => !(owner && w.code === 'saddle_change_large'))
  const warningsEl = (warnings.length > 0 || (misfit && !(owner && r.reachable)) || ownLimit) && (
        <section className="warnings" aria-label={t('warn.title')}>
          {[...warnings].sort((a, b) => Number(b.code.startsWith('frame_')) - Number(a.code.startsWith('frame_'))).map((w) => (
            <div key={w.code} className={`warning ${w.code.startsWith('frame_') ? 'severe' : ''}`} role="note">
              <span className="warn-icon" aria-hidden="true">!</span>
              <p>{t(warnKey(w.code), lenParams(w, u))}</p>
            </div>
          ))}
          {ownLimit && r.reachable && (
            <div className="warning" role="note">
              <span className="warn-icon" aria-hidden="true">!</span>
              <p>{t('warn.own_keep', { parts: parts || t('fc.none') })}</p>
            </div>
          )}
          {owner && !r.reachable && (
            <div className="warning severe over-limit" role="alert">
              <span className="warn-icon" aria-hidden="true">!</span>
              <p>
                <strong>{t('warn.own_over.title')}</strong>
                {' '}{t(r.frameMismatch === 'too_small' ? 'warn.own_over.small' : 'warn.own_over.large', { n: u.len(Math.round(r.cockpitError / 5) * 5) })}
                {parts ? ' ' + t('warn.own_over.parts', { parts }) : ''}
                {' '}{t('warn.own_over.tail')}
              </p>
            </div>
          )}
          {misfit && !owner && !hideStem && (
            <div className="warning" role="note">
              <span className="warn-icon" aria-hidden="true">!</span>
              <p>
                {t('warn.frame_edge')}{parts ? ' ' + t('warn.frame_edge.parts', { parts }) : ''}
                {sizeTip && bike && !sizeTip.none && ' ' + t('warn.size_tip', { model: `${bike.brand} ${bike.model}`, size: sizeTip.size, stem: u.len(sizeTip.stem), stack: u.len(sizeTip.stack), reach: u.len(sizeTip.reach) }) + ' ' + t(input.handsTarget ? 'sizes.fromRef' : 'sizes.calib')}
              </p>
            </div>
          )}
          {hideStem && !parts && (
            <div className="warning severe" role="note">
              <span className="warn-icon" aria-hidden="true">!</span>
              <p>{t(r.frameMismatch === 'too_small' ? 'warn.frame_too_small' : 'warn.frame_too_large')}</p>
            </div>
          )}
          {hideStem && (parts || null) && (
            <div className="warning severe" role="note">
              <span className="warn-icon" aria-hidden="true">!</span>
              <p>
                {t('warn.frame_change', { parts, advice: sizeTip && !sizeTip.none ? '' : t(advice) })}
                {sizeTip && bike && (sizeTip.none
                  ? ' ' + t('warn.size_none', { model: `${bike.brand} ${bike.model}` })
                  : ' ' + t('warn.size_tip', { model: `${bike.brand} ${bike.model}`, size: sizeTip.size, stem: u.len(sizeTip.stem), stack: u.len(sizeTip.stack), reach: u.len(sizeTip.reach) }) + (sizeTip.edge ? ' ' + t('warn.size_edge') : '') + ' ' + t('sizes.calib'))}
              </p>
            </div>
          )}
        </section>
      )

  // ---- numbers as printed: the unit stands once, in the table's heading ----
  const neg = (n: number, s: string) => (n < 0 ? '−' : '') + s
  const mm = (n: number) => neg(n, u.num(Math.abs(n)))
  const deg = (n: number) => `${n > 0 ? '+' : ''}${neg(n, String(Math.abs(n)))}°`
  const diff = (d: number, f: (n: number) => string = u.num) => (d === 0 ? t('rep.same') : `${d > 0 ? '+' : '−'}${f(Math.abs(d))}`)
  const est = (k: 'torso' | 'arm' | 'shoulderWidth') => estimated.includes(k)

  // changes already made on the one-at-a-time screens: compare with the bike as it was before them
  const tune = tuneOf(form), did = owner && (tune.did.length > 0 || tune.begun) ? tune : null
  const was = (k: CurKey, now: number | undefined) => (did ? num(did.before[k] ?? '') ?? undefined : now)
  const seatWas = was('saddleHeight', saddle.now)

  const lines: Line[] = [{
    id: 'A', k: t('r.saddleHeight'), now: seatWas === undefined ? undefined : mm(seatWas), to: mm(saddle.to),
    note: `${t('rep.band', { lo: u.num(saddle.band[0]), hi: u.num(saddle.band[1]) })}${saddle.step !== 0 && Math.abs(saddle.to - saddle.now!) > Math.abs(saddle.step) ? `${t('rep.steps', { n: u.num(Math.abs(saddle.step)) })}` : ''}`,
    change: seatWas === undefined ? undefined : diff(saddle.to - seatWas), hot: seatWas !== undefined && seatWas !== saddle.to,
  }]
  if (bars.to) {
    const { now, to } = bars
    const part = (k: 'stemLength' | 'stemAngle' | 'spacers', name: Key, f: (n: number) => string, id?: string): Line => {
      const w = wantsBars(form) ? was(k, now?.[k]) : undefined
      const hot = w !== undefined && w !== to[k]
      return {
        id, k: t(name), to: f(to[k]), now: w === undefined ? undefined : f(w), hot,
        change: w === undefined ? undefined : !hot && bars.state === 'leave' ? t('rep.leave')
          : hot && k === 'stemAngle' && to[k] === -w ? t('rep.flip') : diff(to[k] - w, k === 'stemAngle' ? (n) => `${n}°` : u.num),
      }
    }
    lines.push(part('stemLength', 'r.stem', mm, 'B'), part('stemAngle', 'r.stemAngle', deg), part('spacers', 'r.spacers', mm, 'C'))
  } else if (hideStem) lines.push({ k: t('rep.bars'), to: t('r.changeSize') })
  // the fine settings: what the rider has, and the range from fitters' guides (engine/details.ts)
  const detail = (k: 'saddleTilt' | 'hoodTurn', name: Key, word: (n: number) => string, check: typeof tiltCheck, range: string): Line => {
    const w = owner ? was(k, input.current?.[k]) : undefined, c = check(w)
    // it was not put on the list, so it is not to be turned now
    if (w !== undefined && !c.keep && todo && !did?.did.includes(k === 'saddleTilt' ? 'tilt' : 'hoods') && !todo.some((i) => i.key === (k === 'saddleTilt' ? 'tilt' : 'hoods'))) return { k: t(name), to: word(w), now: word(w), change: t('rep.leave') }
    return { k: t(name), to: w !== undefined && c.keep ? word(w) : range, now: w === undefined ? undefined : word(w), change: w === undefined ? undefined : c.keep ? t('rep.same') : t('rep.turn'), hot: w !== undefined && !c.keep }
  }
  const feet = owner ? cleatCheck(input) : null
  if (feet) {
    const w = was('ball', input.current?.ball), [lo, hi] = feet.band, band = `${mm(lo)}–${mm(hi)}`
    const set = cleatCheck({ ...input, current: { ...input.current, ball: w } })!, go = !todo || !!did?.did.includes('cleat')
    lines.push({ k: t('s.part.cleat'), note: `${t('rep.cleat')}${w === undefined ? '' : ` · ${t('rep.band', { lo: mm(lo), hi: mm(hi) })}`}`, to: w === undefined ? band : mm(go ? w + set.by : w), now: w === undefined ? undefined : mm(w), change: w === undefined ? undefined : go ? diff(set.by) : t('rep.leave'), hot: go && w !== undefined && set.by !== 0 })
  }
  if (owner) {
    const w = was('saddleBack', input.current?.saddleBack), [lo, hi] = foreCheck(input).band, moved = todo ? todo.some((i) => i.key === 'fore') || !!did?.did.includes('fore') : w !== undefined && nose !== null && !foreCheck({ ...input, current: { ...input.current, saddleBack: w } }).keep
    lines.push({ k: t('s.part.fore'), note: `${t('rep.fore')}${w === undefined ? '' : ` · ${t('rep.band', { lo: mm(lo), hi: mm(hi) })}`}`, to: w === undefined || nose === null ? `${mm(lo)}–${mm(hi)}` : mm(nose), now: w === undefined ? undefined : mm(w), change: w === undefined || nose === null ? undefined : diff(nose - w), hot: moved && w !== undefined })
  }
  lines.push(detail('saddleTilt', 's.part.tilt', (n) => tiltWord(t, n), tiltCheck, t('s.tilt.range')))
  if (!owner || wantsBars(form)) lines.push(detail('hoodTurn', 's.part.hoods', (n) => t(hoodWord(n)), hoodCheck, t('s.hood.straight')))
  const rail = Math.round(r.railWithSuggested ?? r.railOffset)
  const others: Cell[] = [
    // an owner's own figure stands in the table above
    ...(owner ? [] : [{ k: t('r.rail'), note: t('rep.rail'), v: rail === 0 ? t('r.rail.mid') : t(rail > 0 ? 'rep.back' : 'rep.fwd', { n: u.num(Math.abs(rail)) }) }]),
    {
      k: t('r.seatpost'), v: mm(r.seatpostSuggested ?? r.seatpostSetback),
      note: r.seatpostSuggested !== null ? t('rep.swap', { n: u.num(r.seatpostSetback) }) : r.seatpostOwn ? t('rep.yours') : t('rep.post'),
    },
    { k: t('r.barWidth'), v: mm(r.barWidth), note: est('shoulderWidth') ? t('rep.width.est') : t('rep.width') },
    owner ? { k: t('r.crank'), v: mm(r.crankUsed), note: t(r.crankGiven ? 'rep.yours' : 'rep.crank') } : { k: t('r.crank'), v: mm(r.crankLength), note: t('rep.crank.shop') },
    {
      k: t('result.tires'), v: `${tires.min === tires.max ? tires.max : `${tires.min}–${tires.max}`}${u.units === 'in' ? ' mm' : ''}`,
      note: tires.frameMax !== null ? t(tires.frameLimited ? 'rep.tire.tight' : 'rep.tire', { n: tires.frameMax }) : undefined,
    },
  ]
  /** a table whose rider gave nothing to compare with needs only the one column of figures */
  const compared = owner && lines.some((l) => l.now !== undefined)

  // ---- the fitter's measurements ----
  const given = pro.rows.filter((p) => p.key !== 'saddleAngle' && !(bars.state === 'none' && COCKPIT.includes(p.key)))
  const measures: Cell[] = given.map((p) => {
    const own = nose !== null && (p.key === 'saddleSetback' || p.key === 'handlebarReach')
    const tag = hideStem && COCKPIT.includes(p.key) ? t('rep.limit') : p.status === 'estimated' && !own ? t('s.est') : ''
    const v = p.value === null ? t('rep.feel')
      : Array.isArray(p.value) ? `${mm(p.value[0])} / ${mm(p.value[1])}` : p.unit === 'deg' ? `${p.value}°` : mm(p.value)
    return { id: MARK[p.key], k: t(`pro.${p.key}` as Key), note: termNote(t, `pro.${p.key}.en` as Key), v, tag }
  })
  /** for the drawing: only what the table also shows under that letter */
  const marked = (id: string) => measures.find((m) => m.id === id)?.v ?? null

  // only a photo taken on this very bike; a shopper has none yet
  const check = owner ? list.find((e) => e.kind === 'check' && e.bike === bikeName) : undefined
  const date = new Date().toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'long', day: 'numeric' })
  const name = `${bikeName || t('cmp2.yours')}${size ? ` ${sizeLabel(size)}` : ''}`
  const summary = () => [
    `Fit Lab ${t('rep.title')} · ${name} · ${date}`,
    ...lines.map((l) => `${l.k}: ${l.to}${l.change && l.hot ? ` (${l.change})` : ''}`),
    ...others.map((c) => `${c.k}: ${c.v}`),
    t('rep.unit', { u: u.label }), t('share.line.note'),
  ].join('\n')

  return (
    <article className="sheet">
      <header>
        <h2 tabIndex={-1}>{t('rep.title')}</h2>
        <dl>
          <div><dt>{t('rep.bike')}</dt><dd>{name}</dd></div>
          <div><dt>{t('rep.goal')}</dt><dd>{t(`goal.${input.goal}` as Key)}</dd></div>
          <div><dt>{t('rep.date')}</dt><dd>{date}</dd></div>
        </dl>
      </header>
      <Drawing a={mm(saddle.to)} b={bars.to ? mm(bars.to.stemLength) : null} c={bars.to ? mm(bars.to.spacers) : null}
        d={marked('D')} e={marked('E')} label={t('rep.drawing')} />

      <table className="main">
        <caption>{t(compared ? 'rep.set' : 'rep.set.new')}<small>{t('rep.unit', { u: u.label })}</small></caption>
        <thead>
          <tr>
            <th scope="col">{t('rep.item')}</th>
            {compared && <th scope="col">{t(did ? 'rep.was' : 'rep.now')}</th>}
            <th scope="col">{t('rep.to')}</th>
            {compared && <th scope="col">{t('rep.change')}</th>}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.k} className={l.hot ? 'hot' : undefined}>
              <th scope="row"><b>{l.id}</b>{l.k}{l.note && <small>{l.note}</small>}</th>
              {compared && <td>{l.now ?? '—'}</td>}
              <td className="to">{l.to}</td>
              {compared && <td className="change"><span>{l.change ?? ''}</span></td>}
            </tr>
          ))}
        </tbody>
      </table>
      {todo && <p className="fine">{t('rep.held')}</p>}
      {owner && !bars.now && bars.to && <p className="fine">{t('rep.bars.model')}</p>}
      {warningsEl}

      <section className="block" aria-labelledby="rep-other">
        <h3 id="rep-other">{t('rep.other')}<small>{t('rep.unit', { u: u.label })}</small></h3>
        <Halves rows={others} by="rep-other" />
      </section>

      <section className="block" aria-labelledby="rep-pro">
        <h3 id="rep-pro">{t('rep.pro')}<small>{t('rep.unit', { u: u.label })}</small></h3>
        <p className="fine">{t('rep.pro.d')}{hideStem && ` ${t('pro.limit')}`}{bars.state === 'none' && ` ${t('pro.withheld')}`}</p>
        <Halves rows={measures} by="rep-pro" />
        <Fold title={t('rep.how')}>
          <dl className="how">
            {given.map((p) => <div key={p.key}><dt>{t(`pro.${p.key}` as Key)}</dt><dd>{t(`pro.${p.key}.d` as Key)}</dd></div>)}
          </dl>
        </Fold>
      </section>

      <div className="halves block">
        <table>
          <caption>{t('rep.rider')}<small>{t('rep.unit', { u: u.label })}</small></caption>
          <tbody>
            {(['height', 'inseam', 'torso', 'arm', 'shoulderWidth'] as const).map((k) => (
              <tr key={k}><th scope="row">{t(`f.${k}`)}</th><td>{mm(input.body[k])}{k !== 'height' && k !== 'inseam' && est(k) && <small>{t('s.est')}</small>}</td></tr>
            ))}
          </tbody>
        </table>
        <div>
        <table>
          <caption>{t('rep.frame')}<small>{t('rep.unit', { u: u.label })}</small></caption>
          <tbody>
            <tr><th scope="row">{t('sizes.col.stack')}</th><td>{mm(input.frame.stack)}</td></tr>
            <tr><th scope="row">{t('sizes.col.reach')}</th><td>{mm(input.frame.reach)}</td></tr>
            <tr><th scope="row">{t('f.hta')}</th><td>{input.frame.hta}°</td></tr>
            <tr><th scope="row">{t('f.sta')}</th><td>{input.frame.sta}°</td></tr>
          </tbody>
        </table>
        {bike && <p className="fine">{t(bike.verified ? 'bike.official' : 'bike.check')} <a href={bike.source} target="_blank" rel="noreferrer">{t('bike.source')}</a></p>}
        </div>
      </div>

      {check && check.kind === 'check' && (
        <table className="block">
          <caption>{t('rep.check')}<small>{new Date(check.date).toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</small></caption>
          <tbody>
            {check.checks.map((c) => (
              <tr key={c.key}>
                <th scope="row">{t(`pc.k.${c.key}` as Key)}<small>{t('pc.range', c.key === 'kops' ? { lo: `−${u.len(c.range[1])}`, hi: `+${u.len(c.range[1])}` } : { lo: `${c.range[0]}°`, hi: `${c.range[1]}°` })}</small></th>
                <td>{c.key === 'kops' ? `${c.value > 0 ? '+' : ''}${neg(c.value, u.len(Math.abs(Math.round(c.value))))}` : `${Math.round(c.value)}°`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {!owner && bike && <div className="no-print"><SizeTable bike={bike} rider={rider} /></div>}

      <section className="block notes-block">
        <h3>{t('rep.notes')}</h3>
        <ul>
          <li>{t('rep.model')}</li>
          {r.notes.map((n) => <li key={n}>{t(`note.${n}` as Key)}</li>)}
          <li>{t(pro.saddleGiven ? 'pro.note.saddle.own' : 'pro.note.saddle', { n: u.len(pro.saddleLength) })} {t(pro.barGiven ? 'pro.note.bar.own' : 'pro.note.bar', { n: u.len(pro.barReach) })}</li>
          <li>{t('disclaimer')}</li>
        </ul>
      </section>
      <div className="folds no-print">
        {!owner && <Fold title={t('s.compare')}><Compare rider={rider} kind={kind} current={{ name: bikeName || t('cmp2.yours'), size: size ?? '', frame: input.frame }} /></Fold>}
        <Sources />
      </div>
      <div className="links no-print">
        <a className="link" target="_blank" rel="noopener noreferrer"
          href={`${REPO}/issues/new?title=${encodeURIComponent(`Data check: ${bikeName || 'general'}`)}&body=${encodeURIComponent(`Bike: ${bikeName} ${size ?? ''}\nWhat looks wrong:\n`)}`}>{t('share.wrong')}</a>
        <button
          className="link"
          onClick={() => {
            if (!window.confirm(t('data.clear.confirm'))) return
            clearAll()
            window.location.reload()
          }}
        >
          {t('data.clear')}
        </button>
      </div>
      <footer className="print-only">{t('rep.url')}</footer>
      <div className="foot no-print">
        <div className="acts">
          <button className="primary" onClick={() => window.print()}>{t('rep.pdf')}</button>
          <Copy text={summary} />
        </div>
      </div>
    </article>
  )
}

/** One list of figures, in two columns where there is room. */
function Halves({ rows, by }: { rows: Cell[]; by: string }) {
  const half = Math.ceil(rows.length / 2)
  return (
    <div className="halves">
      {[rows.slice(0, half), rows.slice(half)].map((col, i) => (
        <table key={i} aria-labelledby={by}>
          <tbody>{col.map((c) => (
            <tr key={c.k}>
              <th scope="row">{c.id && <b>{c.id}</b>}{c.k}{c.note && <small>{c.note}</small>}</th>
              <td>{c.v}{c.tag && <small>{c.tag}</small>}</td>
            </tr>
          ))}</tbody>
        </table>
      ))}
    </div>
  )
}

function Copy({ text }: { text: () => string }) {
  const t = useT()
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text())
      setDone(true)
      setTimeout(() => setDone(false), 2000)
    } catch {
      // clipboard blocked: the PDF button still works
    }
  }
  return <button className="secondary" onClick={copy}>{t(done ? 'share.copied' : 'share.copy')}</button>
}

/** Built only once opened: the comparison is heavy. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="fold no-print" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && children}
    </details>
  )
}
