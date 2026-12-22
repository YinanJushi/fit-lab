import { proReport } from '../engine/report'
// Printable fit sheet (browser "Save as PDF"). Laid out like a workshop drawing: a title block,
// the side drawing with dimensions, the numbers, and the latest photo check. Hidden on screen.
import type { EstimatedKey } from '../engine/proportions'
import type { FitInput, FitResult } from '../engine/types'
import { termNote, useT, type Key } from '../i18n'
import { ResultDiagram } from './Diagrams'
import type { CockpitView } from './ProReport'
import { useHistory } from './history'
import { useUnits } from './units'

const PRO_COCKPIT = ['handlebarReach', 'handlebarDrop', 'gripReach', 'gripDrop', 'bbToGrip', 'barStackReach']

export function Report({ input, result: r, bikeName, size, cockpit, estimated, children }: { estimated: EstimatedKey[]; input: FitInput; result: FitResult; bikeName: string; size?: string; cockpit: CockpitView; children?: React.ReactNode }) {
  const shown = cockpit === 'shown'
  const t = useT()
  const u = useUnits()
  const { list } = useHistory()
  const check = list.find((e) => e.kind === 'check')
  const b = input.body
  const date = new Date().toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'long', day: 'numeric' })
  const lenSigned = (n: number) => (n < 0 ? '−' : '') + u.len(Math.abs(Math.round(n)))
  const rail = Math.round(r.railOffset)
  const keep = t('r.keepOrChange')
  const railText = (n: number) => (n === 0 ? t('r.rail.mid') : t(n > 0 ? 'r.rail.back' : 'r.rail.fwd', { n: u.len(Math.abs(n)) }))
  const saddle: [string, string, string?][] = [
    [t('r.saddleHeight'), u.len(r.saddleHeight)],
    [t('r.saddleHamley'), u.len(r.saddleHeightHamley)],
    [t('r.rail'), railText(r.railWithSuggested !== null ? Math.round(r.railWithSuggested) : rail),
      r.railWithSuggested !== null ? t('r.rail.swapped', { n: u.len(r.seatpostSuggested!), now: railText(rail) })
        : t(r.seatpostOwn ? 'r.rail.own' : 'r.rail.assumed', { n: u.len(r.seatpostSetback) })],
    [t('r.seatpost'), !r.seatpostOwn ? t('r.seatpost.pick', { n: u.len(r.seatpostSetback) })
      : r.seatpostSuggested !== null ? t('r.seatpost.swap', { n: u.len(r.seatpostSuggested) }) : t('r.seatpost.keep', { n: u.len(r.seatpostSetback) })],
    [t('r.setback.check'), t(r.saddleSetback >= 0 ? 'r.setback.back' : 'r.setback.fwd', { n: u.len(Math.abs(Math.round(r.saddleSetback))) })],
    [t('r.kops'), `${r.kopsSta}°`],
  ]
  const cockpitRows: [string, string, string?][] = [
    [t('r.stem'), shown ? u.len(r.stemLength) : keep],
    [t('r.stemAngle'), shown ? `${r.stemAngle > 0 ? '+' : ''}${r.stemAngle}°` : keep],
    [t('r.spacers'), shown ? u.len(r.spacers) : keep, shown ? undefined : t('r.keep.d')],
  ]
  const other: [string, string, string?][] = [
    [t('r.barWidth'), u.len(r.barWidth)],
    [t('r.crank.yours'), r.crankGiven ? t('r.crank.used', { n: u.len(r.crankUsed) }) : t('r.crank.assumed', { n: u.len(r.crankUsed) })],
    [t('r.crank.ref'), u.len(r.crankLength)],
    [t('r.torso'), `${Math.round(r.torsoAngle * 10) / 10}°`],
    // same convention and point as the pro report: as set up, minus = bar below the saddle
    [t('r.drop'), cockpit === 'hidden' ? keep : lenSigned(r.geometry.stemClamp.y - r.geometry.saddle.y) + (cockpit === 'limit' ? ` (${t('pro.tag.limit')})` : '')],
  ]
  const pro = proReport(input, r).rows.map((p) => {
    const hid = cockpit === 'hidden' && PRO_COCKPIT.includes(p.key)
    const v = hid ? t('pro.hidden') : p.value === null ? '—'
      : Array.isArray(p.value) ? <><span className="rep-line">{t('pro.stack', { n: u.len(p.value[0]) })}</span><span className="rep-line">{t('pro.reach', { n: u.len(p.value[1]) })}</span></>
      : p.unit === 'deg' ? `${p.value}°` : lenSigned(p.value)
    return { key: p.key, name: t(`pro.${p.key}` as Key), en: termNote(t, `pro.${p.key}.en` as Key), v, tag: hid ? '' : [cockpit === 'limit' && PRO_COCKPIT.includes(p.key) ? t('pro.tag.limit') : '', p.status === 'calc' ? '' : t(`pro.tag.${p.status}` as Key)].filter(Boolean).join(' · ') }
  })
  const half = Math.ceil(pro.length / 2)
  const table = (rows: [string, string, string?][]) => (
    <table>
      <tbody>{rows.map(([k, v, note]) => (
        <tr key={k}><th>{k}{note && <small className="rep-note">{note}</small>}</th><td>{v}</td></tr>
      ))}</tbody>
    </table>
  )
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
      <ResultDiagram input={input} result={r} stemShown={shown} />
      {children && <section className="rep-warnings">{children}</section>}
      <div className="report-cols">
        <section>
          <h4>{t('result.saddle')}</h4>
          {table(saddle)}
          <h4>{t('result.cockpit')}</h4>
          {table(cockpitRows)}
        </section>
        <section>
          <h4>{t('result.other')}</h4>
          {table(other)}
          <h4>{t('rep.rider')}</h4>
          <table>
            <tbody>
              <tr><th>{t('f.height')}</th><td>{u.len(b.height)}</td></tr>
              <tr><th>{t('f.inseam')}</th><td>{u.len(b.inseam)}</td></tr>
              <tr><th>{t('f.torso')}</th><td>{estimated.includes('torso') && `${t('s.est')} `}{u.len(b.torso)}</td></tr>
              <tr><th>{t('f.arm')}</th><td>{estimated.includes('arm') && `${t('s.est')} `}{u.len(b.arm)}</td></tr>
              <tr><th>{t('f.shoulderWidth')}</th><td>{estimated.includes('shoulderWidth') && `${t('s.est')} `}{u.len(b.shoulderWidth)}</td></tr>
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
      <section className="rep-pro">
        <h4>{t('pro.title')}</h4>
        <p className="rep-model">{t('pro.model')} {t('pro.sub')}{cockpit !== 'shown' && <strong> {t(cockpit === 'limit' ? 'pro.limit' : 'pro.withheld')}</strong>}</p>
        <div className="rep-pro-cols">
          {[pro.slice(0, half), pro.slice(half)].map((col, i) => (
            <table key={i}>
              <tbody>{col.map((p) => (
                <tr key={p.key}>
                  <th>{p.name}<small className="rep-note">{p.en}</small></th>
                  <td>{p.v}{p.tag && <small> ({p.tag})</small>}</td>
                </tr>
              ))}</tbody>
            </table>
          ))}
        </div>
      </section>
      <footer>{t('disclaimer')} {t('rep.url')}</footer>
    </article>
  )
}
