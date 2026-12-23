// "My fits": saved results and photo checks on this device, with changes against the current fit.
import { useState } from 'react'
import { useT, type Key } from '../i18n'
import type { Form } from './form'
import { useHistory, type FitNumbers, type HistoryEntry } from './history'
import type { NextStep } from '../engine/owner'
import { PART } from './Feel'
import { CheckRow } from './CheckRow'
import { useUnits } from './units'

const FIELDS: { k: Exclude<keyof FitNumbers, 'cockpitHidden' | 'saddleOnly'>; label: Key; deg?: boolean; cockpit?: boolean }[] = [
  { k: 'saddleHeight', label: 'r.saddleHeight' },
  { k: 'stemLength', label: 'r.stem', cockpit: true },
  { k: 'spacers', label: 'r.spacers', cockpit: true },
  { k: 'barWidth', label: 'r.barWidth' },
  { k: 'crankLength', label: 'r.crank' },
  { k: 'torsoAngle', label: 'r.torso', deg: true },
]

type T = ReturnType<typeof useT>
type U = ReturnType<typeof useUnits>

/** The step in words, with numbers where the set-up is known. Entries from before the after-ride question. */
function stepText(s: NextStep, t: T, u: U): string {
  const deg = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}°`
  const bar = (b?: { x: number; y: number }) =>
    b ? ' ' + t('step.bar', {
      y: t(b.y >= 0 ? 'step.up' : 'step.down', { n: u.len(Math.abs(b.y)) }),
      x: t(b.x >= 0 ? 'step.fwd' : 'step.back', { n: u.len(Math.abs(b.x)) }),
    }) : ''
  const known = s.from !== undefined && s.to !== undefined
  switch (s.kind) {
    case 'conflict': return t('sym.conflict')
    case 'saddle_up':
    case 'saddle_down':
      return known
        ? t(s.kind === 'saddle_up' ? 'step.saddle_up' : 'step.saddle_down', { from: u.len(s.from!), to: u.len(s.to!) })
        : t(s.kind === 'saddle_up' ? 'step.saddle_up.any' : 'step.saddle_down.any')
    case 'saddle_back': return t('step.saddle_back')
    case 'saddle_fwd': return t('step.saddle_fwd')
    case 'flip_stem':
      return t('step.flip', { from: deg(s.from!), to: deg(s.to!) }) + bar(s.bar)
    case 'spacers_up':
      return (known ? t('step.spacers', { from: u.len(s.from!), to: u.len(s.to!) }) : t('step.spacers.any')) + bar(s.bar) + ' ' + t('step.spacers.room')
    case 'stem_shorter':
      return (known ? t('step.stem', { from: u.len(s.from!), to: u.len(s.to!) }) : t('step.stem.any')) + bar(s.bar)
  }
}

export function MyFits({ current, onOpen }: { current?: FitNumbers; onOpen?: (form: Form) => void }) {
  const t = useT()
  const u = useUnits()
  const { list, remove, restore } = useHistory()
  const [open, setOpen] = useState<string | null>(null)
  const [gone, setGone] = useState<HistoryEntry | null>(null)
  const undo = gone && <p className="note undo" role="status">{t('hist.gone')} <button className="link" onClick={() => { restore(gone); setGone(null) }}>{t('hist.undo')}</button></p>
  if (list.length === 0) return <section className="group myfits"><h2 tabIndex={-1}>{t('s.saves.none')}</h2>{undo}</section>
  const day = (iso: string) => new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  const val = (f: (typeof FIELDS)[number], v: number) => (f.deg ? `${Math.round(v * 10) / 10}°` : u.len(v))
  const diff = (f: (typeof FIELDS)[number], a: number, b: number) => {
    const d = b - a
    if (Math.abs(d) < 0.5) return null
    return `${d > 0 ? '+' : '−'}${f.deg ? `${Math.round(Math.abs(d) * 10) / 10}°` : u.len(Math.abs(d))}`
  }

  return (
    <section className="group myfits">
      <h2 tabIndex={-1}>{t('hist.title')}</h2>
      <p className="muted small">{t('hist.sub')}</p>
      {undo}
      <ol className="timeline">
        {list.map((e: HistoryEntry) => {
          const ok = e.kind === 'check' || e.kind === 'ride' ? e.checks.filter((c) => c.status === 'ok').length : 0
          // the ride video before this one, for the change between them
          const prevRide = e.kind === 'ride' ? list.slice(list.indexOf(e) + 1).find((x) => x.kind === 'ride') : undefined
          const expanded = open === e.id
          return (
            <li key={e.id} className={`tl-${e.kind}`}>
              <div className="tl-head">
                <span className="tl-dot" aria-hidden="true" />
                <div className="tl-text">
                  {e.kind === 'fit' ? (
                    <>
                      <strong>{e.bike || t('cmp2.yours')}</strong>
                      <small>{day(e.date)} · {t(`goal.${e.goal}` as Key)}</small>
                      <b className="tl-big">{u.len(e.numbers.saddleHeight)}<small>{t('r.saddleHeight')}</small></b>
                    </>
                  ) : (
                    <>
                      <strong>{t(e.kind === 'ride' ? 'hist.ride' : e.kind === 'adjust' || e.kind === 'trial' ? 'hist.adjust' : 'hist.check')}</strong>
                      <small>{day(e.date)} · {t(`goal.${e.goal}` as Key)}{e.bike ? ` · ${e.bike}` : ''}</small>
                      {e.kind === 'adjust' ? (
                        <small>{e.symptoms.map((s) => t(`sym.${s}` as Key)).join(t('fc.join'))}{e.step ? ` → ${stepText(e.step, t, u)}` : ''}</small>
                      ) : e.kind === 'trial' ? (
                        <small>{e.symptom ? `${t(`sym.${e.symptom}` as Key)} → ` : ''}{e.part === 'care' ? t(`do.${e.fix}` as Key) : t(PART[e.part])}{e.move ? ` ${e.move}` : ''} · {e.where?.length ? e.where.map((s) => t(`sym.${s}` as Key)).join(t('fc.join')) : e.symptom ? t(`s.check.${e.answer}` as Key) : t('s.check.fine')}</small>
                      ) : e.kind === 'ride' ? (
                        <small>{t('hist.rideSummary', { knee: Math.round(e.checks.find((c) => c.key === 'knee')?.value ?? 0), rpm: e.ride.cadence })}</small>
                      ) : (
                        <small>{t('hist.checkSummary', { ok, n: e.checks.length })}</small>
                      )}
                    </>
                  )}
                </div>
                <span className="tl-btns">
                  {e.kind === 'fit' && onOpen && <button className="chip ink" onClick={() => onOpen(e.form)}>{t('hist.open')}</button>}
                  {e.kind !== 'adjust' && e.kind !== 'trial' && (
                    <button className="link" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : e.id)}>
                      {expanded ? t('hist.hide') : t('hist.details')}
                    </button>
                  )}
                  <button className="link" onClick={() => { remove(e.id); setGone(e) }}>{t('hist.delete')}</button>
                </span>
              </div>
              {expanded && e.kind === 'fit' && (
                <table className="tl-table">
                  <thead>
                    <tr><th /><th>{t('hist.then')}</th>{current && <th>{t('hist.now')}</th>}{current && <th>{t('cmp2.diff')}</th>}</tr>
                  </thead>
                  <tbody>
                    {FIELDS.filter((f) => !e.numbers.saddleOnly || f.k === 'saddleHeight').map((f) => (
                      <tr key={f.k}>
                        <th scope="row">{t(f.label)}</th>
                        <td>{f.cockpit && e.numbers.cockpitHidden ? t('r.keep') : val(f, e.numbers[f.k])}</td>
                        {current && <td>{f.cockpit && current.cockpitHidden ? t('r.keep') : val(f, current[f.k])}</td>}
                        {current && <td className="d">{f.cockpit && (e.numbers.cockpitHidden || current.cockpitHidden) ? '' : diff(f, e.numbers[f.k], current[f.k]) ?? '='}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {expanded && e.kind === 'check' && <div className="tl-checks">{e.checks.map((c) => <CheckRow key={c.key} c={c} />)}</div>}
              {expanded && e.kind === 'ride' && <RideDetails entry={e} prev={prevRide?.kind === 'ride' ? prevRide : undefined} />}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

type RideEntry = Extract<HistoryEntry, { kind: 'ride' }>

/** A saved riding video: its checks, and each angle against the video before it. Markerless
 *  angles share most of their error between two videos filmed the same way, so the change between
 *  them says more than either reading alone. */
export function RideDetails({ entry, prev }: { entry: RideEntry; prev?: RideEntry }) {
  const t = useT()
  const rows: { label: Key; now: number; then?: number }[] = [
    ...entry.checks.filter((c) => c.key !== 'kops').map((c) => ({ label: `pc.k.${c.key}` as Key, now: c.value, then: prev?.checks.find((p) => p.key === c.key)?.value })),
    { label: 'rv.kneeTop', now: entry.ride.kneeTop, then: prev?.ride.kneeTop },
    { label: 'rv.ankle', now: entry.ride.ankle, then: prev?.ride.ankle },
    { label: 'rv.hip', now: entry.ride.hipClosed, then: prev?.ride.hipClosed },
  ]
  const deg = (v: number) => (Number.isFinite(v) ? `${Math.round(v)}°` : '—')
  return (
    <div className="tl-checks">
      {entry.checks.map((c) => <CheckRow key={c.key} c={c} />)}
      <table className="tl-table">
        <thead><tr><th />{prev && <th>{t('rv.prev')}</th>}<th>{t('rv.this')}</th>{prev && <th>{t('cmp2.diff')}</th>}</tr></thead>
        <tbody>
          {rows.map((r) => {
            const d = r.then !== undefined && Number.isFinite(r.then) && Number.isFinite(r.now) ? Math.round(r.now - r.then) : null
            return (
              <tr key={r.label}>
                <th scope="row">{t(r.label)}</th>
                {prev && <td>{r.then !== undefined ? deg(r.then) : '—'}</td>}
                <td>{deg(r.now)}</td>
                {prev && <td className="d">{d === null ? '' : d === 0 ? '=' : `${d > 0 ? '+' : '−'}${Math.abs(d)}°`}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
