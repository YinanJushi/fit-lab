// One photo-check measurement against its target band, like a fitter's report.
import type { Check } from '../engine/photoCheck'
import { useT, type Key } from '../i18n'
import { useUnits } from './units'

const UNIT: Record<Check['key'], 'deg' | 'mm'> = { knee: 'deg', torso: 'deg', shoulder: 'deg', elbow: 'deg', kops: 'mm' }

export function CheckRow({ c }: { c: Check }) {
  const t = useT()
  const u = useUnits()
  const fmt = (v: number) => (UNIT[c.key] === 'deg' ? `${Math.round(v)}°` : `${v > 0 ? '+' : v < 0 ? '−' : ''}${u.len(Math.abs(Math.round(v)))}`)
  const [lo, hi] = c.range
  const pad = Math.max(10, (hi - lo) * 1.2)
  const min = Math.min(lo - pad, c.value - 4)
  const max = Math.max(hi + pad, c.value + 4)
  const pct = (v: number) => `${((v - min) / (max - min)) * 100}%`
  return (
    <div className={`pcheck s-${c.status}`}>
      <div className="check-head">
        <span className="check-name">{t(`pc.k.${c.key}` as Key)}</span>
        <span className="check-val">{fmt(c.value)}</span>
        <span className={`pill ${c.status === 'ok' ? 'good' : 'stretch'}`}>{t(`pc.s.${c.status === 'ok' ? 'ok' : c.key === 'kops' ? (c.status === 'high' ? 'ahead' : 'behind') : c.status}` as Key)}</span>
      </div>
      <div className="range-bar" role="img" aria-label={t('pc.range', { lo: fmt(lo), hi: fmt(hi) })}>
        <span className="band" style={{ left: pct(lo), width: `calc(${pct(hi)} - ${pct(lo)})` }} />
        <span className="mark" style={{ left: pct(c.value) }} />
        <small style={{ left: pct(lo) }}>{fmt(lo)}</small>
        <small style={{ left: pct(hi) }}>{fmt(hi)}</small>
      </div>
      {c.advice && (
        <p className="check-advice">
          {t(`pc.a.${c.advice}` as Key, {
            n: c.amount !== undefined ? u.len(c.amount) : '',
            total: c.total !== undefined ? u.len(c.total) : '',
          })}
          {c.total !== undefined && c.amount !== undefined && c.total > c.amount && ` ${t('pc.a.staged', { total: u.len(c.total) })}`}
        </p>
      )}
    </div>
  )
}

