// Every professional figure in one place: for a shop or a fitter, or to save as a PDF.
import { lazy, Suspense, useMemo, useState } from 'react'
import type { Bike } from '../data/bikes'
import { LEMOND_FACTOR } from '../engine/constants'
import { computeFit } from '../engine/fit'
import { currentCockpit } from '../engine/owner'
import { evaluateSizes } from '../engine/sizes'
import { recommendTires, type BikeKind } from '../engine/tires'
import type { FitInput, FitResult, WarningCode } from '../engine/types'
import { useT, type Key } from '../i18n'
import { Compare } from './Compare'
import { PartsDiagram, PartsSvg, ResultDiagram, type PartId } from './Diagrams'
import { ShareBar, SizeTable } from './Extras'
import { estimatedFields, type Form } from './form'
import { OwnerCheck } from './OwnerCheck'
import { ProReport, type CockpitView } from './ProReport'
import { Report } from './Report'
import { sizeLabel } from './sizeLabel'
import { Sources } from './Sources'
import { clearAll } from './storage'
import { useUnits } from './units'

const Rider3D = lazy(() => import('./Rider3D'))

const fmt = (n: number) => (Math.round(n * 10) / 10).toString()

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

const CMP_LABEL: Record<string, Key> = {
  saddleHeight: 'r.saddleHeight',
  stemLength: 'r.stem',
  stemAngle: 'r.stemAngle',
  spacers: 'r.spacers',
  crankLength: 'r.crank',
}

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
  const r: FitResult = useMemo(() => computeFit(input), [input])
  const tires = recommendTires(kind, input.goal, maxTire)
  const estimated = estimatedFields(form)
  const { frame: _frame, ...rider } = input
  const [view, setView] = useState<'2d' | '3d'>('2d')

  const setback = Math.round(r.saddleSetback)
  const rail = Math.round(r.railOffset)
  /** after a suggested seatpost swap, the rail figure for the new post is the one to set */
  const railShown = r.railWithSuggested !== null ? Math.round(r.railWithSuggested) : rail
  const railText = (n: number) => (n === 0 ? t('r.rail.mid') : t(n > 0 ? 'r.rail.back' : 'r.rail.fwd', { n: u.len(Math.abs(n)) }))
  const cv = (key: string, v: number) => (key === 'stemAngle' ? fmt(v) : u.num(v))
  const cvSign = (key: string, v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + cv(key, Math.abs(v))
  const warnKey = (c: WarningCode) => `warn.${c}` as Key
  const bikeName = bike ? `${bike.brand} ${bike.model}` : ''
  const misfit = r.frameMismatch !== null
  /** stem figures hidden only when no stock cockpit gets close; at the edge they are shown.
   *  An owner always gets the closest set-up their own bike allows. */
  const hideStem = misfit && !r.reachable && !owner
  /** An owner's result that needs the cockpit at its limits is more likely a model error than a
   *  reason to buy parts, so the cockpit figures are withheld and they keep what they have. */
  const ownLimit = owner && (misfit || Math.abs(r.stemAngle) >= 17)
  const cockpitHidden = hideStem || ownLimit
  /** pro-report lines: an owner told to keep their cockpit sees none; a shopper sees them marked */
  const proCockpit: CockpitView = ownLimit ? 'hidden' : hideStem ? 'limit' : 'shown'
  /** bar centre height minus saddle top, as set up (minus = bar lower, the pro-report convention),
   *  so it is always exactly BAR_TOP below the pro report's drop to the bar top. Withheld with the
   *  cockpit for an owner at the limits. */
  const dropNow = ownLimit ? null : Math.round(r.geometry.stemClamp.y - r.geometry.saddle.y)
  const COCKPIT_CMP = ['stemLength', 'stemAngle', 'spacers']
  /** rows the keep-or-change check already covers are not repeated as model figures */
  const cmpRows = r.comparison.filter((c) => owner && !((
    (c.key === 'saddleHeight' && input.current?.saddleHeight !== undefined)
    || (COCKPIT_CMP.includes(c.key) && currentCockpit(input) !== null && !input.handsTarget))))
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
  // saddle range: the two formulas, widened by a 1 cm inseam error (LeMond slope 0.883 -> ~9 mm)
  const spread = LEMOND_FACTOR * 10
  const sMin = Math.round(Math.min(r.saddleHeight, r.saddleHeightHamley) - spread)
  const sMax = Math.round(Math.max(r.saddleHeight, r.saddleHeightHamley) + spread)

  /** the keep-or-change section already says how far, and by which step, to move the saddle */
  const warnings = r.warnings.filter((w) => !(owner && w.code === 'saddle_change_large'))
  const warningsEl = (warnings.length > 0 || misfit || ownLimit) && (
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

  return (
    <div className="result">
      <h2 tabIndex={-1}>{t('s.report')}</h2>
      <p className="muted">{t('s.report.d')}</p>
      <div className="acts no-print">
        <button className="primary" onClick={() => window.print()}>{t('rep.pdf')}</button>
      </div>
      {warningsEl}
      <Group title={t('result.saddle')}>
        <Row k={t('s.range')} v={`${u.num(sMin)}–${u.len(sMax)}`} />
        <Row part="A" k={t('r.saddleHeight')} v={u.len(r.saddleHeight)} />
        <Row part="A" k={t('r.saddleHamley')} v={u.len(r.saddleHeightHamley)} />
        <Row
          part="1" k={t('r.rail')}
          v={railText(railShown)}
        />
        <p className="coords-note">{r.railWithSuggested !== null
          ? t('r.rail.swapped', { n: u.len(r.seatpostSuggested!), now: railText(rail) })
          : t(r.seatpostOwn ? 'r.rail.own' : 'r.rail.assumed', { n: u.len(r.seatpostSetback) })}</p>
        <Row
          part="2" k={t('r.seatpost')}
          v={!r.seatpostOwn ? t('r.seatpost.pick', { n: u.len(r.seatpostSetback) })
            : r.seatpostSuggested !== null ? t('r.seatpost.swap', { n: u.len(r.seatpostSuggested) })
            : t('r.seatpost.keep', { n: u.len(r.seatpostSetback) })}
        />
        <Row
          part="D" k={t('r.setback.check')}
          v={t(setback >= 0 ? 'r.setback.back' : 'r.setback.fwd', { n: u.len(Math.abs(setback)) })}
        />
        <p className="coords-note">{t('r.setback.how')}</p>
        <Row part="3" k={t('r.kops')} v={`${r.kopsSta}°`} />
      </Group>

      <Group title={t('result.cockpit')}>
        <Row part="9" k={t('r.stem')} v={ownLimit ? t('r.keep') : hideStem ? t('r.changeSize') : u.len(r.stemLength) + (misfit ? ` (${t('r.atLimit')})` : '')} />
        <Row part="9" k={t('r.stemAngle')} v={ownLimit ? t('r.keep') : hideStem ? '—' : `${r.stemAngle > 0 ? '+' : ''}${r.stemAngle}°`} />
        <Row part="8" k={t('r.spacers')} v={ownLimit ? t('r.keep') : hideStem ? '—' : u.len(r.spacers)} />
        {ownLimit && <p className="coords-note">{t('r.keep.d')}</p>}
      </Group>

      <Group title={t('result.other')}>
        <Row part="10" k={t('r.barWidth')} v={u.len(r.barWidth)} />
        <p className="coords-note">{t('r.barWidth.d')}</p>
        {owner && (
          <Row part="12" k={t('r.crank.yours')} v={r.crankGiven ? t('r.crank.used', { n: u.len(r.crankUsed) }) : t('r.crank.assumed', { n: u.len(r.crankUsed) })} />
        )}
        <Row part="12" k={t('r.crank.ref')} v={u.len(r.crankLength)} />
        <p className="coords-note">{t(owner ? 'r.crank.d' : 'r.crank.shop')}</p>
        <Row k={t('r.torso')} v={`${fmt(r.torsoAngle)}°`} />
        <Row part="E" k={t('r.drop')} v={dropNow === null ? t('r.keep') : (dropNow < 0 ? '−' : '') + u.len(Math.abs(dropNow)) + (hideStem ? ` (${t('pro.tag.limit')})` : '')} />
      </Group>
      <Group title={t('rep.rider')}>
        {(['height', 'inseam', 'torso', 'arm', 'shoulderWidth'] as const).map((k) => (
          <Row key={k} k={t(`f.${k}`)} v={(k !== 'height' && k !== 'inseam' && estimated.includes(k) ? `${t('s.est')} ` : '') + u.len(input.body[k])} />
        ))}
        {estimated.length > 0 && <p className="coords-note">{t('s.est.d')}</p>}
        <Row k={`${t('sizes.col.stack')} / ${t('sizes.col.reach')}`} v={`${u.num(input.frame.stack)} / ${u.len(input.frame.reach)}`} />
        {bike && <p className="coords-note">{t(bike.verified ? 'bike.official' : 'bike.check')} <a href={bike.source} target="_blank" rel="noreferrer">{t('bike.source')}</a></p>}
      </Group>
      <ProReport input={input} result={r} cockpit={proCockpit} />
      {owner && <OwnerCheck input={input} />}
      {!owner && bike && <SizeTable bike={bike} rider={rider} />}
      {cmpRows.length > 0 && (
        <Group title={t('cmp.title')}>
          {cmpRows.map((c) => (
            <div className="row cmp" key={c.key}>
              <span className="k">{t(CMP_LABEL[c.key])}</span>
              <span className="v">
                {cockpitHidden && COCKPIT_CMP.includes(c.key) ? (
                  <>{cv(c.key, c.current)} → <strong>{t('r.keep')}</strong></>
                ) : (
                  <>
                    {cv(c.key, c.current)} → <strong>{cv(c.key, c.recommended)}</strong>
                    <em className={c.delta === 0 ? 'zero' : ''}>{cvSign(c.key, c.delta)}</em>
                  </>
                )}
              </span>
            </div>
          ))}
        </Group>
      )}

      <ul className="notes">
        {r.notes.map((n) => (
          <li key={n}>{t(`note.${n}` as Key, { knee: r.kneeFlexion })}</li>
        ))}
      </ul>

      <div className="folds no-print">
        <Fold title={t('diagram.title')}>
          <div className="chips" role="group">
            {(['2d', '3d'] as const).map((k) => (
              <button key={k} className={`chip ${view === k ? 'on' : ''}`} aria-pressed={view === k} onClick={() => setView(k)}>{t(`diagram.view${k}`)}</button>
            ))}
          </div>
          {view === '2d' ? <ResultDiagram input={input} result={r} stemShown={!cockpitHidden} /> : (
            <Suspense fallback={<p className="muted">{t('3d.loading')}</p>}>
              <Rider3D input={input} result={r} stemShown={!cockpitHidden} onFail={() => setView('2d')} />
            </Suspense>
          )}
        </Fold>
        <Fold title={t('parts.title')}><PartsDiagram /></Fold>
        <Fold title={t('result.tires')}>
        <div className="tire-card">
          <strong>{tires.min === tires.max ? t('tire.single', { n: tires.max }) : t('tire.range', { min: tires.min, max: tires.max })}</strong>
          <p>{tires.frameMax !== null ? t('tire.frame', { n: tires.frameMax }) : t('tire.noframe')}</p>
          {tires.frameLimited && <p className="tire-warn">{t('tire.limited')}</p>}
          <small>{t('tire.tip')}</small>
        </div>
        </Fold>
        {!owner && <Fold title={t('s.compare')}><Compare rider={rider} kind={kind} current={{ name: bikeName || t('cmp2.yours'), size: size ?? '', frame: input.frame }} /></Fold>}
        <Sources />
      </div>
      <ShareBar input={input} result={r} bike={bike} size={size} cockpitShown={!cockpitHidden} />
      <p className="coords-note no-print">{t('disclaimer')}</p>
      <p className="no-print clear-data">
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
      </p>
      <Report input={input} result={r} bikeName={bikeName} size={size} cockpit={proCockpit} estimated={estimated}>{warningsEl}</Report>
    </div>
  )
}

/** Built only once opened: the 3D view and the comparison are heavy. */
function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="fold" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && children}
    </details>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="group">
      <h3>{title}</h3>
      <div className="rows">{children}</div>
    </section>
  )
}

/** A result line; with `part`, the ⓘ shows where that part is. */
function Row({ k, v, part }: { k: string; v: string; part?: PartId }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="row">
        <span className="k">
          {k}
          {part && <button className="part-info no-print" aria-expanded={open} aria-label={t('parts.where', { k })} onClick={() => setOpen((o) => !o)}>i</button>}
        </span>
        <span className="v">{v}</span>
      </div>
      {open && part && <div className="row-part"><PartsSvg active={part} label={t('parts.where', { k })} /></div>}
    </>
  )
}
