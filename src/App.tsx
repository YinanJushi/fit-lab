import { checkHeight, checkProportion, type ProportionCheck } from './engine/proportions'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import type { Flexibility, Goal } from './engine/types'
import { analyticsOn, trackEvent } from './analytics'
import { LangContext, makeT, type Key } from './i18n'
import { BikePicker, MINE, PartsNow, SaveBike } from './ui/BikePicker'
import { AdaptPanel } from './ui/Extras'
import { LenInput, makeUnits, UnitsContext, useUnits } from './ui/units'
import type { Bike, BikeSize } from './data/bikes'
import { computeFit } from './engine/fit'
import { BIKE_TYPES, findBike, loadBikes, useBikesReady } from './data/bikes'
import { BodyDiagram, FrameDiagram, PostureIcon, ResultDiagram } from './ui/Diagrams'
import {
  BODY_FIELDS, CUR_FIELDS, EMPTY_FORM, EXAMPLE, FRAME_FIELDS, RANGES, complete, fieldHow, fieldLabel,
  exampleForm, isAngle, num, ownsBike, status, syncSavedBike, toInput, toRider, validField, type FieldKey, type Form,
  setOwns,
} from './ui/form'
import { Result, Shop } from './ui/Result'
import { MyFits } from './ui/MyFits'
import { QuickPhoto } from './ui/QuickPhoto'
import { Transfer } from './ui/Transfer'
import type { PoseMeasurements } from './engine/bodyFromPose'

const CameraMeasure = lazy(() => import('./ui/CameraMeasure'))
const Rider3D = lazy(() => import('./ui/Rider3D'))

/** Welcome drawing: the flat drawing first, swapped for the turning 3D blueprint once the page is
 *  idle. three.js (~600 KB) is not fetched with the first screen, and never on devices that ask to
 *  save data, have little memory or a slow connection, or when motion is reduced. */
function HeroArt() {
  const [use3d, setUse3d] = useState(false)
  useEffect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number }
    const lowEnd = nav.connection?.saveData || /(^|-)2g|3g/.test(nav.connection?.effectiveType ?? '') || (nav.deviceMemory ?? 8) < 4
    if (lowEnd || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const go = () => setUse3d(true)
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(go, { timeout: 3000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(go, 1500)
    return () => window.clearTimeout(id)
  }, [])
  const drawing = <ResultDiagram input={DEMO.input} result={DEMO.result} compact />
  if (!use3d) return drawing
  return (
    <Suspense fallback={drawing}>
      <Rider3D input={DEMO.input} result={DEMO.result} hero onFail={() => setUse3d(false)} />
    </Suspense>
  )
}
import { load, save } from './ui/storage'

const STORAGE_KEY = 'fitlab.v1'

// Real computed example used for the welcome illustration.
const DEMO = (() => {
  const input = toInput({ ...EMPTY_FORM, ...EXAMPLE })!
  return { input, result: computeFit(input) }
})()
const STEPS: Key[] = ['step.body', 'step.flex', 'step.goal', 'step.frame', 'step.result']
const GOALS: Goal[] = ['comfort', 'endurance', 'race', 'aero']
const FLEX: Flexibility[] = [0, 1, 2, 3]

export default function App() {
  const [form, setForm] = useState<Form>(() => load(STORAGE_KEY, EMPTY_FORM))
  const bikesReady = useBikesReady()
  // the bike database is fetched apart from the page: at once when a saved bike needs it,
  // otherwise when the browser is idle, so it is in before the bike step
  useEffect(() => {
    if (form.bike.model) { void loadBikes().catch(() => {}); return }
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 1500))
    idle(() => { void loadBikes().catch(() => {}) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // once it is in, bring a saved bike's numbers up to date with the database
  useEffect(() => {
    if (bikesReady) setForm((f) => syncSavedBike(f, (b) => findBike(b.type, b.brand, b.model, b.year), MINE))
  }, [bikesReady])
  const [focus, setFocus] = useState<FieldKey | undefined>()
  const [camOpen, setCamOpen] = useState(false)
  /** photo-first path: skips the body and frame steps */
  const [quick, setQuick] = useState(false)
  /** pro-report path: move a measured fit onto another bike, no body measurements */
  const [transfer, setTransfer] = useState(false)
  const side = quick || transfer
  const t = useMemo(() => makeT(form.lang), [form.lang])
  const units = useMemo(() => makeUnits(form.units, t(form.units === 'in' ? 'unit.in' : 'unit.mm')), [form.units, t])

  useEffect(() => save(STORAGE_KEY, form), [form])
  useEffect(() => {
    if (form.step === 5) trackEvent('fit-result')
  }, [form.step])
  useEffect(() => {
    document.documentElement.lang = form.lang === 'zh' ? 'zh-CN' : 'en'
    window.scrollTo(0, 0)
  }, [form.lang, form.step, quick, transfer])

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))
  const go = (step: number) => set({ step })
  const step = Math.min(Math.max(form.step, 0), STEPS.length)
  const input = useMemo(() => toInput(form), [form])
  const rider = useMemo(() => toRider(form), [form])
  const owns = ownsBike(form)

  const chosenBike = form.bike.model && form.bike.brand
    ? findBike(form.bike.type, form.bike.brand, form.bike.model, form.bike.year)
    : undefined
  const pickBike = (b: Bike, s: BikeSize) =>
    set({
      bike: { type: b.type, brand: b.brand, model: b.model, year: b.year, size: s.label },
      v: { ...form.v, stack: String(s.stack), reach: String(s.reach), hta: String(s.hta), sta: String(s.sta) },
    })
  /** shopping: drop the picked bike and go back to the list */
  const unpickBike = () =>
    set({
      bike: { ...form.bike, brand: '', model: '', year: undefined, size: '' },
      v: { ...form.v, stack: '', reach: '', hta: '', sta: '' },
    })

  const canNext =
    step === 1 ? complete(form, BODY_FIELDS)
    : step === 2 ? form.flex !== null
    : step === 3 ? form.goal !== null
    : step === 4 ? (owns === true ? complete(form, FRAME_FIELDS) : owns === false)
    : true

  return (
    <LangContext.Provider value={t}>
      <UnitsContext.Provider value={units}>
      <div className="app">
        <header className="topbar">
          <button
            className="brand brand-home" aria-label={t('home')}
            onClick={() => { setQuick(false); setTransfer(false); go(0); window.scrollTo(0, 0) }}
          >
            {t('app.title')}
          </button>
          <span className="top-actions">
            <button
              className="ghost-btn" aria-label={t('units.switch')}
              onClick={() => set({ units: form.units === 'mm' ? 'in' : 'mm' })}
            >
              {t(form.units === 'mm' ? 'units.to_in' : 'units.to_mm')}
            </button>
            <button className="ghost-btn" onClick={() => set({ lang: form.lang === 'zh' ? 'en' : 'zh' })}>
              {t('lang.switch')}
            </button>
          </span>
        </header>

        {step > 0 && !side && (
          <nav className="progress" aria-label={t('step.of', { n: step, total: STEPS.length })}>
            <div className="bar"><div style={{ width: `${(step / STEPS.length) * 100}%` }} /></div>
            <p>
              <span>{t('step.of', { n: step, total: STEPS.length })}</span>
              <strong>{t(STEPS[step - 1])}</strong>
            </p>
          </nav>
        )}

        <main className="screen" key={quick ? 'quick' : transfer ? 'transfer' : step}>
          {transfer && <Transfer form={form} set={set} />}
          {quick && (
            <QuickPhoto
              height={form.v.height}
              goal={form.goal}
              onHeight={(height) => set({ v: { ...form.v, height } })}
              shoulder={form.v.shoulderWidth}
              onShoulder={(shoulderWidth) => set({ v: { ...form.v, shoulderWidth } })}
              onGoal={(goal) => set({ goal })}
              onFullFit={() => { setQuick(false); go(1) }}
              sample={DEMO}
            />
          )}
          {!side && step === 0 && (
            <section className="intro">
              <div className="hero">
                <p className="kicker">{t('hero.kicker')}</p>
                <h1>{t('app.tagline')}</h1>
                <div className="hero-art"><HeroArt /></div>
                <ul className="perks">
                  <li>{t('perk.time')}</li><li>{t('perk.private')}</li><li>{t('perk.offline')}</li>
                </ul>
              </div>
              <p className="lede">{t('intro.body')}</p>
              <button className="primary" onClick={() => go(1)}>{t('start')}</button>
              <button
                className="secondary"
                onClick={() => setForm(exampleForm(form))}
              >
                {t('example')}
              </button>
              <button className="quick-cta" onClick={() => setQuick(true)}>
                <strong>{t('quick.cta')}</strong>
                <span>{t('quick.cta.d')}</span>
              </button>
              <button className="quick-cta" onClick={() => setTransfer(true)}>
                <strong>{t('tr.cta')}</strong>
                <span>{t('tr.cta.d')}</span>
              </button>
              <h2 className="how-title">{t('how.title')}</h2>
              <ol className="how">
                {[1, 2, 3].map((n) => (
                  <li key={n}>
                    <span className="num">{n}</span>
                    <strong>{t(`how.${n}.t` as Key)}</strong>
                    <p>{t(`how.${n}.d` as Key)}</p>
                  </li>
                ))}
              </ol>
              <MyFits onOpen={(f) => setForm({ ...f, lang: form.lang, units: form.units, step: 5 })} />
            </section>
          )}

          {!side && step === 1 && (
            <FieldsStep
              form={form} set={set} keys={BODY_FIELDS} focus={focus} setFocus={setFocus}
              visual={<BodyDiagram active={focus ?? 'height'} />} tip
              extra={
                <>
                  <button className="secondary measure-btn" onClick={() => setCamOpen(true)} disabled={!validField('height', form.v.height)}>
                    {t('cam.open')}
                  </button>
                  {!validField('height', form.v.height) && <p className="muted small">{t('cam.need')}</p>}
                </>
              }
            />
          )}

          {!side && step === 2 && (
            <section>
              <h2>{t('flex.title')}</h2>
              <p className="muted">{t('flex.how')}</p>
              <div className="choices">
                {FLEX.map((f) => (
                  <button key={f} className={`choice ${form.flex === f ? 'sel' : ''}`} aria-pressed={form.flex === f}
                    onClick={() => set({ flex: f })}>
                    <span className="dots" aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} className={i <= f ? 'on' : ''} />)}</span>
                    {t(`flex.${f}` as Key)}
                  </button>
                ))}
              </div>
            </section>
          )}

          {!side && step === 3 && (
            <section>
              <h2>{t('goal.title')}</h2>
              <p className="tip">{t('goal.tip')}</p>
              <div className="choices">
                {GOALS.map((g) => (
                  <button key={g} className={`choice goal ${form.goal === g ? 'sel' : ''}`} aria-pressed={form.goal === g}
                    onClick={() => set({ goal: g })}>
                    <PostureIcon goal={g} />
                    <strong>{t(`goal.${g}` as Key)}</strong>
                    <span>{t(`goal.${g}.d` as Key)}</span>
                  </button>
                ))}
              </div>
              <AdaptPanel value={form.adapt} onChange={(adapt) => set({ adapt })} />
            </section>
          )}

          {!side && step === 4 && (
            <section className="owns-step">
              <h2>{t('owns.title')}</h2>
              <div className="choices owns">
                <button className={`choice owns-card ${owns === true ? 'sel' : ''}`} aria-pressed={owns === true} onClick={() => setForm((f) => setOwns(f, true))}>
                  <strong>{t('owns.yes')}</strong>
                  <span>{t('owns.yes.d')}</span>
                </button>
                <button
                  className={`choice owns-card ${owns === false ? 'sel' : ''}`} aria-pressed={owns === false}
                  onClick={() => setForm((f) => setOwns(f, false))}
                >
                  <strong>{t('owns.no')}</strong>
                  <span>{t('owns.no.d')}</span>
                </button>
              </div>
            </section>
          )}
          {!side && step === 4 && owns === false && (
            <section className="picker">
              <p className="muted">{t('owns.type')}</p>
              <div className="chips" role="group">
                {BIKE_TYPES.map((k) => (
                  <button key={k} className={`chip ${form.bike.type === k ? 'on' : ''}`} aria-pressed={form.bike.type === k}
                    onClick={() => set({ bike: { ...form.bike, type: k } })}>
                    {t(`bike.type.${k}` as Key)}
                  </button>
                ))}
              </div>
            </section>
          )}
          {!side && step === 4 && owns === true && (
            <div className="frame-step">
              <BikePicker form={form} set={set} />
              <div className="frame-fields">
              <FieldsStep
                form={form} set={set} keys={FRAME_FIELDS} focus={focus} setFocus={setFocus}
                visual={<FrameDiagram active={focus ?? 'stack'} />}
              />
              <SaveBike form={form} set={set} />
              <PartsNow form={form} set={set} />
              <section className="group cur-now">
                <h3>{t('cur.title')}</h3>
                <p className="muted small">{t('cur.why')}</p>
                {CUR_FIELDS.map((k) => (
                  <label className="field" key={k}>
                    <span className="lbl">{t(`cur.${k}` as Key)}</span>
                    <span className="how">{t(`cur.${k}.how` as Key)}</span>
                    <span className="inp">
                      {k === 'stemAngle' ? (
                        <input type="number" inputMode="decimal" value={form.cur[k]}
                          onChange={(e) => set({ cur: { ...form.cur, [k]: e.target.value } })} />
                      ) : (
                        <LenInput value={form.cur[k]} onValue={(v) => set({ cur: { ...form.cur, [k]: v } })} />
                      )}
                      <i>{k === 'stemAngle' ? '°' : units.label}</i>
                    </span>
                  </label>
                ))}
                {CUR_FIELDS.some((k) => form.cur[k].trim() === '') && <p className="tip">{t('cur.missing')}</p>}
              </section>
              </div>
            </div>
          )}

          {!side && step === 5 && owns === false && !input && (rider ? (
            <Shop rider={rider} kind={form.bike.type} onPick={pickBike} form={form} set={set} />
          ) : <p>{t('err.empty')}</p>)}
          {!side && step === 5 && (owns !== false || input) && (input ? (
            <Result
              owner={owns !== false}
              onUnpick={owns === false ? unpickBike : undefined}
              input={input}
              kind={form.bike.type}
              maxTire={chosenBike?.maxTire}
              bike={chosenBike}
              size={form.bike.size}
              onPick={pickBike}
              form={form}
              set={set}
              onOpen={(f) => setForm({ ...f, lang: form.lang, units: form.units, step: 5 })}
            />
          ) : <p>{t('err.empty')}</p>)}
        </main>

        <div className="bottom">
        {side && (
          <div className="actions">
            <button className="secondary" onClick={() => { setQuick(false); setTransfer(false) }}>{t('back')}</button>
          </div>
        )}
        {step > 0 && !side && (
          <div className="actions">
            <button className="secondary" onClick={() => go(step - 1)}>{t('back')}</button>
            {step < STEPS.length ? (
              <button className="primary" disabled={!canNext} onClick={() => go(step + 1)}>{t('next')}</button>
            ) : (
              <button className="primary" onClick={() => go(0)}>{t('restart')}</button>
            )}
          </div>
        )}

        {camOpen && (
          <Suspense fallback={null}>
            <CameraMeasure
              heightMm={num(form.v.height) ?? 1750}
              onClose={() => setCamOpen(false)}
              onApply={(m: PoseMeasurements) =>
                set({
                  v: {
                    ...form.v,
                    inseam: String(m.inseam),
                    torso: String(m.torso),
                    shoulderWidth: String(m.shoulderWidth),
                    ...(m.arm > 0 ? { arm: String(m.arm) } : {}),
                  },
                })
              }
            />
          </Suspense>
        )}
        </div>
        {/* in the page, not in the sticky bar: on a phone it would cover a fifth of the screen */}
        <footer className="disclaimer">
          {t('disclaimer')}
          {analyticsOn() && <span className="count-note"> {t('analytics.note')}</span>}
        </footer>
      </div>
      </UnitsContext.Provider>
    </LangContext.Provider>
  )
}

function FieldsStep(props: {
  form: Form
  set: (p: Partial<Form>) => void
  keys: FieldKey[]
  focus?: FieldKey
  setFocus: (k: FieldKey | undefined) => void
  visual: React.ReactNode
  title?: string
  intro?: string
  tip?: boolean
  extra?: React.ReactNode
}) {
  const { form, set, keys, setFocus } = props
  const t = useMemo(() => makeT(form.lang), [form.lang])
  const u = useUnits()
  return (
    <section className="fields-step">
      {props.title && <h2>{props.title}</h2>}
      {props.intro && <p className="muted">{props.intro}</p>}
      {props.tip && <p className="tip">{t('measure.tip')}</p>}
      {props.extra}
      <div className="visual">{props.visual}</div>
      {keys.map((k) => {
        const st = status(k, form.v[k])
        const [min, max] = RANGES[k]
        const pc = proportionOf(k, form)
        return (
          <label className={`field ${st.kind === 'range' || st.kind === 'invalid' || pc ? 'warn' : ''}`} key={k}>
            <span className="lbl">{t(fieldLabel(k))}</span>
            <span className="how">{t(fieldHow(k))}</span>
            <span className="inp">
              {(() => {
                const common = {
                  placeholder: isAngle(k) ? String(Math.round((min + max) / 2)) : u.num(Math.round((min + max) / 2)),
                  'aria-invalid': st.kind === 'invalid',
                  'aria-describedby': st.kind === 'invalid' || st.kind === 'range' ? `error-${k}` : undefined,
                  onFocus: () => setFocus(k),
                }
                const change = (v: string) => set({
                  v: { ...form.v, [k]: v },
                  ...(FRAME_FIELDS.includes(k) ? { bike: { type: form.bike.type, brand: '', model: '', size: '' } } : {}),
                })
                return isAngle(k) ? (
                  <input {...common} type="number" inputMode="decimal" step={0.5} value={form.v[k]}
                    onChange={(e) => change(e.target.value)} />
                ) : (
                  <LenInput {...common} step={u.units === 'in' ? 0.1 : 1} value={form.v[k]} onValue={change} />
                )
              })()}
              <i>{isAngle(k) ? '°' : u.label}</i>
            </span>
            {st.kind === 'invalid' && <span className="msg" id={`error-${k}`} role="alert">{t(isAngle(k) ? 'err.angle' : 'err.positive')}</span>}
            {pc && pc.kind === 'unit' && (
              <span className="msg" id={`error-${k}`} role="alert">
                {t(pc.unit === 'cm' ? 'err.unit.cm' : 'err.unit.in', { v: form.v[k], mm: u.len(pc.mm) })}{' '}
                <button type="button" className="link" onClick={() => set({ v: { ...form.v, [k]: String(pc.mm) } })}>{t('err.unit.fix', { mm: u.len(pc.mm) })}</button>
              </span>
            )}
            {pc && pc.kind === 'odd' && (
              <span className="msg" id={`error-${k}`}>{t(pc.off > 0 ? 'err.odd.long' : 'err.odd.short', { lo: u.num(pc.lo), hi: `${u.num(pc.hi)} ${u.label}`, n: u.len(Math.abs(pc.off)) })}</span>
            )}
            {!pc && st.kind === 'range' && <span className="msg" id={`error-${k}`}>{t('err.range', isAngle(k) ? { min: st.min, max: st.max } : { min: u.num(st.min), max: `${u.num(st.max)} ${u.label}` })}</span>}
          </label>
        )
      })}
    </section>
  )
}

/** Proportion check against ANSUR II for a body field, once height is known; null when fine. */
function proportionOf(k: FieldKey, form: Form): ProportionCheck | null {
  const v = num(form.v[k])
  if (v === null || v <= 0) return null
  if (k === 'height') {
    const c = checkHeight(v)
    return c.kind === 'ok' ? null : c
  }
  if (k !== 'inseam' && k !== 'torso' && k !== 'arm' && k !== 'shoulderWidth') return null
  const h = num(form.v.height)
  if (h === null || checkHeight(h).kind !== 'ok' || h < 1000) return null
  const c = checkProportion(k, v, h)
  return c.kind === 'ok' ? null : c
}
