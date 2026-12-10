// "My fits": saved results and photo checks on this device, with changes against the current fit.
import { useState } from 'react'
import { useT, type Key } from '../i18n'
import type { Form } from './form'
import { useHistory, type FitNumbers, type HistoryEntry } from './history'
import { CheckRow } from './CheckRow'
import { useUnits } from './units'

const FIELDS: { k: keyof FitNumbers; label: Key; deg?: boolean }[] = [
  { k: 'saddleHeight', label: 'r.saddleHeight' },
  { k: 'stemLength', label: 'r.stem' },
  { k: 'spacers', label: 'r.spacers' },
  { k: 'barWidth', label: 'r.barWidth' },
  { k: 'crankLength', label: 'r.crank' },
  { k: 'torsoAngle', label: 'r.torso', deg: true },
]

export function MyFits({ current, onOpen }: { current?: FitNumbers; onOpen?: (form: Form) => void }) {
  const t = useT()
  const u = useUnits()
  const { list, remove } = useHistory()
  const [open, setOpen] = useState<string | null>(null)
  if (list.length === 0) return null
  const day = (iso: string) => new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  const val = (f: (typeof FIELDS)[number], v: number) => (f.deg ? `${Math.round(v * 10) / 10}°` : u.len(v))
  const diff = (f: (typeof FIELDS)[number], a: number, b: number) => {
    const d = b - a
    if (Math.abs(d) < 0.5) return null
    return `${d > 0 ? '+' : '−'}${f.deg ? `${Math.round(Math.abs(d) * 10) / 10}°` : u.len(Math.abs(d))}`
  }

  return (
    <section className="group myfits">
      <h3>{t('hist.title')}</h3>
      <p className="muted small">{t('hist.sub')}</p>
      <ol className="timeline">
        {list.map((e: HistoryEntry) => {
          const ok = e.kind === 'check' ? e.checks.filter((c) => c.status === 'ok').length : 0
          const expanded = open === e.id
          return (
            <li key={e.id} className={`tl-${e.kind}`}>
              <div className="tl-head">
                <span className="tl-dot" aria-hidden="true" />
                <div className="tl-text">
                  <strong>{e.kind === 'fit' ? t('hist.fit') : t('hist.check')}</strong>
                  <small>{day(e.date)} · {t(`goal.${e.goal}` as Key)}{e.bike ? ` · ${e.bike}` : ''}</small>
                  {e.kind === 'fit' ? (
                    <small>{t('r.saddleHeight')} {u.len(e.numbers.saddleHeight)} · {t('r.stem')} {u.len(e.numbers.stemLength)}</small>
                  ) : (
                    <small>{t('hist.checkSummary', { ok, n: e.checks.length })}</small>
                  )}
                </div>
                <span className="tl-btns">
                  <button className="chip" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : e.id)}>
                    {expanded ? t('hist.hide') : t('hist.details')}
                  </button>
                  {e.kind === 'fit' && onOpen && <button className="chip" onClick={() => onOpen(e.form)}>{t('hist.open')}</button>}
                  <button className="chip" aria-label={t('hist.delete')} onClick={() => remove(e.id)}>✕</button>
                </span>
              </div>
              {expanded && e.kind === 'fit' && (
                <table className="tl-table">
                  <thead>
                    <tr><th /><th>{t('hist.then')}</th>{current && <th>{t('hist.now')}</th>}{current && <th>{t('cmp2.diff')}</th>}</tr>
                  </thead>
                  <tbody>
                    {FIELDS.map((f) => (
                      <tr key={f.k}>
                        <th scope="row">{t(f.label)}</th>
                        <td>{val(f, e.numbers[f.k])}</td>
                        {current && <td>{val(f, current[f.k])}</td>}
                        {current && <td className="d">{diff(f, e.numbers[f.k], current[f.k]) ?? '='}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {expanded && e.kind === 'check' && <div className="tl-checks">{e.checks.map((c) => <CheckRow key={c.key} c={c} />)}</div>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
