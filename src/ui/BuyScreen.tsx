// The shopper's result: pick a bike, then see which size.
import { useMemo, useState } from 'react'
import { BIKE_TYPES, BIKES, findBike, searchBikes, useBikes, type Bike, type BikeSize } from '../data/bikes'
import { computeFit } from '../engine/fit'
import { evaluateSizes, matchBikes, sizeFlips, type RiderInput, type SizeRow, type SizeVerdict } from '../engine/sizes'
import type { FitInput } from '../engine/types'
import { useT, type Key } from '../i18n'
import { latestOnly, Loading, sameFrameOnce } from './Extras'
import { estimatedFields, type Form } from './form'
import { ReferenceBike } from './ReferenceBike'
import { shortSize } from './sizeLabel'
import { useUnits } from './units'

type Set = (p: Partial<Form>) => void
type Pick = (b: Bike, s: BikeSize) => void

/** The recommended size, or the least bad one when none works. */
function choose(b: Bike, rider: RiderInput): BikeSize {
  const rows = evaluateSizes(b.sizes, rider)
  const row = rows.find((r) => r.verdict === 'best') ?? rows.reduce((a, c) => (c.error < a.error ? c : a))
  return b.sizes.find((s) => s.label === row.label)!
}

export function PickBike({ rider, form, set, onPick }: { rider: RiderInput; form: Form; set: Set; onPick: Pick }) {
  const t = useT()
  const ready = useBikes()
  const [q, setQ] = useState('')
  const [n, setN] = useState(5)
  const type = form.bike.type
  const found = useMemo(
    () => (ready ? sameFrameOnce(matchBikes(latestOnly(BIKES.filter((b) => b.type === type)), rider, 400)).slice(0, 20) : []),
    [ready, type, rider],
  )
  const searching = q.trim().length >= 2
  const hits = searching ? searchBikes(null, q) : []
  return (
    <>
      <h2 tabIndex={-1}>{t('s.buy')}</h2>
      <div className="search">
        <input type="search" value={q} placeholder={t('bike.search')} aria-label={t('bike.search')} onChange={(e) => setQ(e.target.value)} />
      </div>
      {searching ? (
        <ul className="bikes">
          {hits.map((b) => (
            <li key={`${b.type}|${b.brand}|${b.model}|${b.year}`}>
              <button onClick={() => onPick(b, choose(b, rider))}><span>{b.brand} {b.model}</span><small>{b.year}</small></button>
            </li>
          ))}
          {hits.length === 0 && <li className="msg">{ready ? t('s.bike.nohit') : <Loading />}</li>}
        </ul>
      ) : (
        <>
          <p className="q">{t('s.buy.fit')}</p>
          <div className="chips" role="group">
            {BIKE_TYPES.map((k) => (
              <button key={k} className={`chip ${type === k ? 'on' : ''}`} aria-pressed={type === k}
                onClick={() => { setN(5); set({ bike: { ...form.bike, type: k } }) }}>{t(`bike.type.${k}`)}</button>
            ))}
          </div>
          {!ready && <Loading />}
          {ready && found.length === 0 && <p className="muted">{t('finder.none', { type: t(`bike.type.${type}`) })}</p>}
          {found.length > 0 && <p className="cols"><span>{t('s.buy.bike')}</span><span>{t('s.buy.size')}</span></p>}
          <ul className="bikes">
            {found.slice(0, n).map(({ bike, size }) => (
              <li key={`${bike.brand}|${bike.model}|${bike.year}`}>
                <button onClick={() => onPick(bike, bike.sizes.find((s) => s.label === size.label)!)}>
                  <span>{bike.brand} {bike.model}</span><b>{shortSize(size.label)}</b>
                </button>
              </li>
            ))}
          </ul>
          {found.length > n && <button className="link" onClick={() => setN(20)}>{t('s.buy.more')}</button>}
        </>
      )}
    </>
  )
}

const SHORT: Record<SizeVerdict, Key> = { best: 's.v.best', good: 's.v.ok', stretch: 'sizes.stretch', too_small: 's.v.small', too_large: 's.v.large' }

export function SizeScreen({ rider, input, form, set, onPick }: { rider: RiderInput; input: FitInput; form: Form; set: Set; onPick: Pick }) {
  const t = useT()
  const u = useUnits()
  const b = form.bike
  const bike = findBike(b.type, b.brand, b.model, b.year)
  const rows = useMemo(() => (bike ? evaluateSizes(bike.sizes, rider) : []), [bike, rider])
  const flips = useMemo(() => (bike ? sizeFlips(bike.sizes, rider) : []), [bike, rider])
  const r = useMemo(() => computeFit(input), [input])
  if (!bike) return <Loading />
  const at = rows.findIndex((x) => x.verdict === 'best')
  const best: SizeRow | undefined = rows[at]
  const close = rows.filter((x) => x.close)
  // two sizes away and more only works with parts at their limit: say which way it is off
  const word = (x: SizeRow, i: number): Key => x.close ? 's.v.ok' : x.verdict === 'stretch' && at >= 0 && Math.abs(i - at) > 1 ? (i < at ? 's.v.small' : 's.v.large') : SHORT[x.verdict]
  const others = [...new Set(flips.map((f) => f.size))].filter((s): s is string => s !== null).map(shortSize)
  const note = !best ? t('s.size.none.d')
    : close.length ? t('s.size.between', { a: shortSize(best.label), b: close.map((c) => shortSize(c.label)).join(t('fc.join')) })
    : others.length ? t(estimatedFields(form).length ? 's.size.flip.guess' : 's.size.flip', { sizes: others.join(t('fc.join')) })
    : t(rider.handsTarget ? 's.size.ref' : 's.size.try')
  const noFit = r.frameMismatch !== null && !r.reachable
  return (
    <>
      <h2 tabIndex={-1}>{bike.brand} {bike.model}<span className="big">{best ? t('s.size.pick', { s: shortSize(best.label) }) : t('s.size.none')}</span></h2>
      <div className={`sz ${rows.length > 5 ? 'many' : ''}`} role="group" aria-label={t('bike.size')}>
        {rows.map((x, i) => (
          <button key={x.label} className={x === best ? 'best' : ''} aria-pressed={x.label === b.size}
            onClick={() => onPick(bike, bike.sizes.find((s) => s.label === x.label)!)}>
            <span className={shortSize(x.label).length > 4 ? 'long' : undefined}>{shortSize(x.label)}</span><small>{t(word(x, i))}</small>
          </button>
        ))}
      </div>
      <p className="note">{note}</p>
      <ul className="list">
        <li><span>{t('r.saddleHeight')}</span><b>{u.len(r.saddleHeight)}</b></li>
        <li><span>{t('r.stem')}</span><b>{noFit ? t('r.changeSize') : u.len(r.stemLength)}</b></li>
      </ul>
      <details className="fold" open={form.ref?.on ?? false}>
        <summary>{t('s.ref')}</summary>
        <ReferenceBike form={form} set={set} />
      </details>
    </>
  )
}
