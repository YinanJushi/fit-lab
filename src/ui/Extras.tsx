import { LEG_DIFF_LIMIT, within } from '../engine/limits'
import { useMemo, useState } from 'react'
import { sizeLabel } from './sizeLabel'
import { useBikes, useBikesFailed, type Bike } from '../data/bikes'
import { computeFit } from '../engine/fit'
import { evaluateSizes, sizeFlips, type RiderInput, type SizeFlip, type SizeRow, type SizeVerdict } from '../engine/sizes'
import { useT, type Key } from '../i18n'
import { type AdaptForm } from './form'
import { LenInput, useUnits } from './units'

export const REPO = 'https://github.com/YinanJushi/fit-lab'

/** The list of bikes is on its way, or it did not come: then it is tried again by itself, and a reload is offered. */
export function Loading() {
  const t = useT(), failed = useBikesFailed()
  useBikes()
  return <span className="muted" role="status">{t(failed ? 'bike.failed' : 'bike.loading')}{failed && <> <button type="button" className="link" onClick={() => window.location.reload()}>{t('oops.reload')}</button></>}</span>
}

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
  // only the first render decides: ticking a box must not fight the rider's own open/close
  const [wasActive] = useState(Object.values(value).some((v) => v === true || (typeof v === 'string' && v !== '')))
  return (
    <details className="fold" open={wasActive}>
      <summary>{t('adapt.title')}</summary>
      <p className="muted small">{t('adapt.sub')}</p>
      <label className="field">
        <span className="lbl">{t('adapt.legdiff')}</span>
        <span className="how">{t('adapt.legdiff.how')}</span>
        <span className="inp">
          <LenInput min={0} value={value.legDiff} onValue={(legDiff) => onChange({ ...value, legDiff })} />
          <i>{u.label}</i>
        </span>
        {value.legDiff.trim() !== '' && !within(Number(value.legDiff), LEG_DIFF_LIMIT) && <span className="msg">{t('err.range', { min: u.num(LEG_DIFF_LIMIT[0]), max: u.len(LEG_DIFF_LIMIT[1]) })}</span>}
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
  const cockpit = (row: SizeRow) => {
    // the very sums of the rest of the report: the ranking works with an evened-out rider (sizing.ts)
    const r = computeFit({ ...rider, frame: bike.sizes.find((s) => s.label === row.label)! })
    return t('sizes.cockpit', { stem: u.len(r.stemLength), angle: `${r.stemAngle > 0 ? '+' : ''}${r.stemAngle}°`, spacers: u.len(r.spacers) })
  }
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
            <span className={`pill ${r.close ? 'close' : r.verdict}`}>{t(r.close ? 'sizes.close' : r.verdict === 'best' && fromRef ? 'sizes.bestRef' : VERDICT_KEY[r.verdict])}</span>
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
  const fields = keys.map((k) => t(`f.${k}` as Key)).join(t('fc.join'))
  const sizes = [...new Set(flips.map((f) => f.size))]
    .sort((a, b) => (a === null ? 1 : b === null ? -1 : order.indexOf(a) - order.indexOf(b)))
    .map((s) => (s === null ? t('sizes.flip.none') : sizeLabel(s)))
    .join(t('fc.join'))
  return (
    <p className="calib-note flip-note" role="note">
      {t('sizes.flip', { fields, sizes })} {t('sizes.flip.do')}
    </p>
  )
}

/** Builds and sister models often share one frame: list it once, naming the others alongside. */
export function sameFrameOnce<M extends { bike: Bike }>(found: M[]): (M & { same: string[] })[] {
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

/** Newest year of each brand+model, so the list is not full of the same bike. */
export function latestOnly(bikes: Bike[]): Bike[] {
  const best = new Map<string, Bike>()
  for (const b of bikes) {
    const k = `${b.brand}|${b.model}`
    const cur = best.get(k)
    if (!cur || b.year > cur.year) best.set(k, b)
  }
  return [...best.values()]
}
