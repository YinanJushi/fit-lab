import { useMemo, useState } from 'react'
import { sizeLabel } from './sizeLabel'
import { BIKES, useBikes, type Bike, type BikeSize, type BikeType } from '../data/bikes'
import { evaluateSizes, matchBikes, sizeFlips, type RiderInput, type SizeFlip, type SizeRow, type SizeVerdict } from '../engine/sizes'
import type { FitInput, FitResult } from '../engine/types'
import { useT, type Key } from '../i18n'
import { type AdaptForm } from './form'
import { LenInput, useUnits } from './units'

const REPO = 'https://github.com/YinanJushi/fit-lab'

/** Optional "my body works differently" panel on the goal step. */
export function AdaptPanel({ value, onChange }: { value: AdaptForm; onChange: (a: AdaptForm) => void }) {
  const t = useT()
  const u = useUnits()
  const toggles: { k: 'flexion' | 'back' | 'upper' | 'prosthesis' | 'stability'; label: Key }[] = [
    { k: 'flexion', label: 'adapt.flexion' },
    { k: 'back', label: 'adapt.back' },
    { k: 'upper', label: 'adapt.upper' },
    { k: 'prosthesis', label: 'adapt.prosthesis' },
    { k: 'stability', label: 'adapt.stability' },
  ]
  const active = Object.values(value).some((v) => v === true || (typeof v === 'string' && v !== ''))
  return (
    <details className="optional adapt" open={active}>
      <summary>
        {t('adapt.title')}
        <small>{t('adapt.sub')}</small>
      </summary>
      <label className="field">
        <span className="lbl">{t('adapt.legdiff')}</span>
        <span className="how">{t('adapt.legdiff.how')}</span>
        <span className="inp">
          <LenInput min={0} value={value.legDiff} onValue={(legDiff) => onChange({ ...value, legDiff })} />
          <i>{u.label}</i>
        </span>
      </label>
      {toggles.map(({ k, label }) => (
        <label className="check" key={k}>
          <input type="checkbox" checked={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.checked })} />
          <span>{t(label)}</span>
        </label>
      ))}
      <p className="muted small">{t('adapt.disclaimer')}</p>
    </details>
  )
}

export const VERDICT_KEY: Record<SizeVerdict, Key> = {
  best: 'sizes.best',
  good: 'sizes.good',
  stretch: 'sizes.stretch',
  too_small: 'sizes.too_small',
  too_large: 'sizes.too_large',
}

/** Every size of the chosen model, rated for this rider. */
export function SizeTable({ bike, rider }: { bike: Bike; rider: RiderInput }) {
  const t = useT()
  const u = useUnits()
  const rows = useMemo(() => evaluateSizes(bike.sizes, rider), [bike, rider])
  const fromRef = rider.handsTarget !== undefined
  const flips = useMemo(() => sizeFlips(bike.sizes, rider), [bike, rider])
  const best = rows.find((r) => r.verdict === 'best')
  const close = rows.filter((r) => r.close)
  /** stem, angle and spacers this size needs, for the picks only */
  const cockpit = (r: SizeRow) => t('sizes.cockpit', { stem: u.len(r.stemLength), angle: `${r.stemAngle > 0 ? '+' : ''}${r.stemAngle}°`, spacers: u.len(r.spacers) })
  return (
    <section className="group sizes">
      <h3>{t('sizes.title')}</h3>
      <p className="muted small">{t('sizes.sub', { bike: `${bike.brand} ${bike.model}` })}</p>
      <p className="calib-note" role="note">{t(fromRef ? 'sizes.fromRef' : 'sizes.calib')}</p>
      <div className="rows">
        {rows.map((r) => (
          <div className={`row size-row v-${r.verdict}`} key={r.label}>
            <span className="k">
              <strong>{sizeLabel(r.label)}</strong> <small>{t('sizes.col.stack')} {u.len(r.stack)} · {t('sizes.col.reach')} {u.len(r.reach)}</small>
              {(r.verdict === 'best' || r.close) && <><br /><small>{cockpit(r)}</small></>}
            </span>
            <span className={`pill ${r.close ? 'best' : r.verdict}`}>{t(r.close ? 'sizes.close' : r.verdict === 'best' && fromRef ? 'sizes.bestRef' : VERDICT_KEY[r.verdict])}</span>
          </div>
        ))}
      </div>
      {best && close.length > 0 && (
        <p className="tip" role="note">
          {t('sizes.between', { a: sizeLabel(best.label), b: close.map((c) => sizeLabel(c.label)).join(t('fc.join')) })}{' '}
          {t('sizes.between.how', { small: sizeLabel([best, ...close].reduce((a, b) => (b.stack < a.stack ? b : a)).label) })}
        </p>
      )}
      {best && flips.length > 0 && <FlipNote flips={flips} order={bike.sizes.map((x) => x.label)} />}
      <p className="muted small">{t('sizes.tip')}</p>
      {bike.source && <p className="muted small"><a href={bike.source} target="_blank" rel="noreferrer">{t('sizes.maker')}</a></p>}
    </section>
  )
}

/** The pick changes within ordinary measuring error: which answers it hinges on, and what it could become. */
function FlipNote({ flips, order }: { flips: SizeFlip[]; order: string[] }) {
  const t = useT()
  const keys = [...new Set(flips.map((f) => f.key))]
  const fields = keys.map((k) => t(k === 'flexibility' ? 'sizes.flip.flex' : (`f.${k}` as Key))).join(t('fc.join'))
  const sizes = [...new Set(flips.map((f) => f.size))]
    .sort((a, b) => (a === null ? 1 : b === null ? -1 : order.indexOf(a) - order.indexOf(b)))
    .map((s) => (s === null ? t('sizes.flip.none') : sizeLabel(s)))
    .join(t('fc.join'))
  const measured = keys.some((k) => k !== 'flexibility')
  return (
    <p className="calib-note flip-note" role="note">
      {t('sizes.flip', { fields, sizes })} {t(measured ? 'sizes.flip.do' : 'sizes.flip.doFlex')}
    </p>
  )
}

/** Newest year of each brand+model, so the list is not full of the same bike. */
/** Builds and sister models often share one frame: list it once, naming the others alongside. */
function sameFrameOnce<M extends { bike: Bike }>(found: M[]): (M & { same: string[] })[] {
  const geo = (b: Bike) => b.brand + '|' + b.sizes.map((s) => [s.stack, s.reach, s.hta, s.sta].join('/')).sort().join(',')
  const seen = new Map<string, M & { same: string[] }>()
  for (const m of found) {
    const key = geo(m.bike)
    const first = seen.get(key)
    if (first) {
      if (m.bike.model !== first.bike.model && !first.same.includes(m.bike.model)) first.same.push(m.bike.model)
    } else seen.set(key, { ...m, same: [] })
  }
  return [...seen.values()]
}

function latestOnly(bikes: Bike[]): Bike[] {
  const best = new Map<string, Bike>()
  for (const b of bikes) {
    const k = `${b.brand}|${b.model}`
    const cur = best.get(k)
    if (!cur || b.year > cur.year) best.set(k, b)
  }
  return [...best.values()]
}

const TYPES: BikeType[] = ['road', 'gravel', 'cyclocross', 'touring']

/** Searches the whole database for models whose best size suits this rider. */
export function BikeFinder({
  rider, kind, onPick, auto,
}: {
  /** run the search straight away (riders with no bike came here for it) */
  auto?: boolean
  rider: RiderInput
  kind: BikeType
  onPick: (bike: Bike, size: BikeSize) => void
}) {
  const t = useT()
  const u = useUnits()
  const [type, setType] = useState<BikeType>(kind)
  const [run, setRun] = useState(!!auto)
  const [busy, setBusy] = useState(false)
  const ready = useBikes()
  const found = useMemo(
    () => (run && ready ? sameFrameOnce(matchBikes(latestOnly(BIKES.filter((b) => b.type === type)), rider, 400)).slice(0, 20) : []),
    [run, ready, type, rider],
  )
  return (
    <section className="group finder">
      <h3>{t('finder.title')}</h3>
      <p className="muted small">{t('finder.sub')} {t('finder.labels')}</p>
      <p className="calib-note" role="note">{t(rider.handsTarget ? 'sizes.fromRef' : 'sizes.calib')}</p>
      <div className="chips" role="group">
        {TYPES.map((k) => (
          <button key={k} className={`chip ${type === k ? 'on' : ''}`} aria-pressed={type === k} onClick={() => setType(k)}>
            {t(`bike.type.${k}` as Key)}
          </button>
        ))}
      </div>
      {!run ? (
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            // let the button repaint before the (short) calculation blocks the thread
            setTimeout(() => { setRun(true); setBusy(false) }, 30)
          }}
        >
          {busy ? t('finder.working') : t('finder.btn')}
        </button>
      ) : found.length === 0 ? (
        <p className="muted">{t('finder.none', { type: t(`bike.type.${type}` as Key) })}</p>
      ) : (
        <ol className="found">
          {found.map(({ bike, size, same }) => (
            <li key={`${bike.brand}${bike.model}${bike.year}`}>
              <div>
                <strong>{bike.brand} {bike.model}</strong> <small>{bike.year}</small>
                <br />
                {same.length > 0 && <><small className="muted">{t('finder.same', { names: same.join(t('fc.join')) })}</small><br /></>}
                <small>{t('finder.size', { s: sizeLabel(size.label) })} · {t('finder.geo', { stack: u.len(size.stack), reach: u.len(size.reach) })} · {t('finder.stem', { n: u.len(size.stemLength) })}</small>
              </div>
              <button
                className="chip"
                onClick={() => {
                  const s = bike.sizes.find((x) => x.label === size.label)
                  if (s) onPick(bike, s)
                }}
              >
                {t('finder.use')}
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** Copy / print / report buttons. */
export function ShareBar({
  input, result, bike, size, cockpitShown = true,
}: {
  input: FitInput
  result: FitResult
  bike?: Bike
  size?: string
  /** false when the result page withholds the cockpit figures */
  cockpitShown?: boolean
}) {
  const t = useT()
  const u = useUnits()
  const [copied, setCopied] = useState(false)
  const name = bike ? `${bike.brand} ${bike.model} ${bike.year}` : ''
  const summary = () =>
    [
      t('share.title'),
      t('share.line.rider', { h: u.len(input.body.height), i: u.len(input.body.inseam) }),
      ...(bike ? [t('share.line.bike', { bike: name, size: size ?? '-' })] : []),
      t('share.line.goal', { goal: t(`goal.${input.goal}` as Key) }),
      `${t('r.saddleHeight')}: ${u.len(result.saddleHeight)}`,
      ...(cockpitShown
        ? [`${t('r.stem')}: ${u.len(result.stemLength)} / ${result.stemAngle > 0 ? '+' : ''}${result.stemAngle}°`, `${t('r.spacers')}: ${u.len(result.spacers)}`]
        : [`${t('r.stem')} / ${t('r.spacers')}: ${t('r.keepOrChange')}`]),
      `${t('r.barWidth')}: ${u.len(result.barWidth)}`,
      `${t('r.rail')}: ${t(result.railOffset >= 0 ? 'r.rail.back' : 'r.rail.fwd', { n: u.len(Math.abs(Math.round(result.railOffset))) })} (${t(result.seatpostOwn ? 'r.rail.own' : 'r.rail.assumed', { n: u.len(result.seatpostSetback) })})`,
      t('share.line.note'),
    ].join('\n')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary())
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard blocked: the print button still works
    }
  }
  const issue = `${REPO}/issues/new?title=${encodeURIComponent(`Data check: ${name || 'general'}`)}&body=${encodeURIComponent(
    `Bike: ${name} ${size ?? ''}\nWhat looks wrong:\n`,
  )}`
  return (
    <div className="share-bar no-print">
      <button className="chip" onClick={copy}>{copied ? t('share.copied') : t('share.copy')}</button>
      <a className="chip" href={issue} target="_blank" rel="noopener noreferrer">{t('share.wrong')}</a>
    </div>
  )
}
