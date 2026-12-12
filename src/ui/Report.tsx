import { proReport } from '../engine/report'
// Printable fit sheet (browser "Save as PDF"). Laid out like a workshop drawing: a title block,
// the side drawing with dimensions, the numbers, and the latest photo check. Hidden on screen.
import type { FitInput, FitResult } from '../engine/types'
import { useT, type Key } from '../i18n'
import { ResultDiagram } from './Diagrams'
import { useHistory } from './history'
import { useUnits } from './units'

const PRO_COCKPIT = ['handlebarReach', 'handlebarDrop', 'gripReach', 'gripDrop', 'bbToGrip', 'barStackReach']

export function Report({ input, result: r, bikeName, size, cockpitShown }: { input: FitInput; result: FitResult; bikeName: string; size?: string; cockpitShown: boolean }) {
  const shown = cockpitShown
  const t = useT()
  const u = useUnits()
  const { list } = useHistory()
  const check = list.find((e) => e.kind === 'check')
  const b = input.body
  const date = new Date().toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'long', day: 'numeric' })
  const rows: [Key, string][] = [
    ['r.saddleHeight', u.len(r.saddleHeight)],
    ['r.rail', (() => { const v = Math.round(r.railOffset); return v === 0 ? t('r.rail.mid') : t(v > 0 ? 'r.rail.back' : 'r.rail.fwd', { n: u.len(Math.abs(v)) }) })() + ' · ' + t(r.seatpostOwn ? 'r.rail.own' : 'r.rail.assumed', { n: u.len(r.seatpostSetback) })],
    ['r.setback.check', t(r.saddleSetback >= 0 ? 'r.setback.back' : 'r.setback.fwd', { n: u.len(Math.abs(Math.round(r.saddleSetback))) })],
    ['r.stem', !shown ? t('r.keepOrChange') : `${u.len(r.stemLength)}, ${r.stemAngle > 0 ? '+' : ''}${r.stemAngle}°`],
    ['r.spacers', !shown ? '—' : u.len(r.spacers)],
    ['r.barWidth', u.len(r.barWidth)],
    ['r.crank.yours', r.crankGiven ? t('r.crank.used', { n: u.len(r.crankUsed) }) : t('r.crank.assumed', { n: u.len(r.crankUsed) })],
    ['r.crank.ref', u.len(r.crankLength)],
    ['r.torso', `${Math.round(r.torsoAngle * 10) / 10}°`],
    ['r.drop', u.len(r.drop)],
    // pro-report terms, so a fitter can read the sheet in the words of their own report
    ...proReport(input, r).rows
      .filter((p) => p.value !== null && !['saddleHeight', 'gripWidth', 'effSta', 'saddleAngle'].includes(p.key))
      .map<[Key, string]>((p) => [`pro.${p.key}` as Key,
        !shown && PRO_COCKPIT.includes(p.key) ? '—'
        : Array.isArray(p.value) ? t('pro.pair', { s: u.len(p.value[0]), r: u.len(p.value[1]) })
        : (p.value! < 0 ? '−' : '') + u.len(Math.abs(p.value!)) + (p.status === 'estimated' ? ` (${t('pro.tag.estimated')})` : '')]),
  ]
  return (
    <article className="report" aria-hidden="true">
      <header className="report-title">
        <div>
          <strong>{t('app.title')}</strong>
          <span>{t('rep.title')}</span>
        </div>
        <dl>
          <div><dt>{t('rep.date')}</dt><dd>{date}</dd></div>
          <div><dt>{t('rep.goal')}</dt><dd>{t(`goal.${input.goal}` as Key)}</dd></div>
          <div><dt>{t('rep.bike')}</dt><dd>{bikeName || t('cmp2.yours')}{size ? ` ${size}` : ''}</dd></div>
        </dl>
      </header>
      <ResultDiagram input={input} result={r} />
      <div className="report-cols">
        <section>
          <h4>{t('rep.numbers')}</h4>
          <table>
            <tbody>{rows.map(([k, v]) => <tr key={k}><th>{t(k)}</th><td>{v}</td></tr>)}</tbody>
          </table>
        </section>
        <section>
          <h4>{t('rep.rider')}</h4>
          <table>
            <tbody>
              <tr><th>{t('f.height')}</th><td>{u.len(b.height)}</td></tr>
              <tr><th>{t('f.inseam')}</th><td>{u.len(b.inseam)}</td></tr>
              <tr><th>{t('f.torso')}</th><td>{u.len(b.torso)}</td></tr>
              <tr><th>{t('f.arm')}</th><td>{u.len(b.arm)}</td></tr>
              <tr><th>{t('f.shoulderWidth')}</th><td>{u.len(b.shoulderWidth)}</td></tr>
              <tr><th>{t('sizes.col.stack')} / {t('sizes.col.reach')}</th><td>{u.len(input.frame.stack)} / {u.len(input.frame.reach)}</td></tr>
            </tbody>
          </table>
          {check && check.kind === 'check' && (
            <>
              <h4>{t('rep.check')}</h4>
              <table>
                <tbody>
                  {check.checks.map((c) => (
                    <tr key={c.key}>
                      <th>{t(`pc.k.${c.key}` as Key)}</th>
                      <td>{c.key === 'kops' ? `${c.value > 0 ? '+' : c.value < 0 ? '−' : ''}${u.len(Math.abs(Math.round(c.value)))}` : `${Math.round(c.value)}°`} <small>({c.key === 'kops' ? `±${u.len(c.range[1])}` : `${c.range[0]}–${c.range[1]}°`})</small></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      </div>
      <footer>{t('disclaimer')} {t('rep.url')}</footer>
    </article>
  )
}
