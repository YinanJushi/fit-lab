import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { trackEvent } from './analytics'
import { findBike, loadBikes, useBikesReady, type Bike, type BikeSize } from './data/bikes'
import { computeFit } from './engine/fit'
import { cockpitAtLimit, startTune } from './ui/tune'
import { LangContext, makeT } from './i18n'
import { MINE } from './ui/BikePicker'
import { PickBike, SizeScreen } from './ui/BuyScreen'
import { Feel } from './ui/Feel'
import { FullReport } from './ui/FullReport'
import { bodyReady, EMPTY_FORM, EXAMPLE, exampleForm, ownsBike, setOwns, syncSavedBike, toInput, toRider, type Form } from './ui/form'
import { numbersOf, useHistory } from './ui/history'
import { MyFits } from './ui/MyFits'
import { QuickPhoto } from './ui/QuickPhoto'
import { warmShop } from './ui/ShopStage'
import { BikeStep, BodyStep, Home, RideStep } from './ui/Steps'
import { load, save } from './ui/storage'
import { Transfer } from './ui/Transfer'
import { BackButton, TuneScreen } from './ui/TuneScreen'
import { makeUnits, UnitsContext } from './ui/units'

const STORAGE_KEY = 'fitlab.v1'

/** Values of Form.step. 3 was the separate goal step; saved forms may still hold it. */
const HOME = 0, BODY = 1, RIDE = 2, BIKE = 4, RESULT = 5

/** Computed example rider, drawn as the "how to take the photo" picture. */
const DEMO = (() => {
  const input = toInput({ ...EMPTY_FORM, ...EXAMPLE })!
  return { input, result: computeFit(input) }
})()

/** Screens beside the main flow, and the two behind the result. */
type Side = '' | 'photo' | 'transfer' | 'saves' | 'report' | 'feel'
interface View { step: number; side: Side }

/** The furthest screen the answers so far allow, so a saved or shared state never shows an empty page. */
function reachable(step: number, f: Form): number {
  const owns = ownsBike(f)
  if (step <= HOME || owns === null) return HOME
  if (step === BODY || !bodyReady(f)) return BODY
  if (step < BIKE || !toRider(f)) return RIDE
  if (owns) return step === RESULT && toInput(f) ? RESULT : BIKE
  return step === BIKE ? RIDE : RESULT
}

export default function App() {
  const [form, setForm] = useState<Form>(() => load(STORAGE_KEY, EMPTY_FORM))
  const [side, setSide] = useState<Side>('')
  const [dir, setDir] = useState<'' | 'fwd' | 'bak'>('')
  /** Continue was pressed with something missing: the screen shows what */
  const [tried, setTried] = useState(false)
  const [savedAs, setSavedAs] = useState('')
  const main = useRef<HTMLElement>(null)
  const { add } = useHistory()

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

  const t = useMemo(() => makeT(form.lang), [form.lang])
  const units = useMemo(() => makeUnits(form.units, t(form.units === 'in' ? 'unit.in' : 'unit.mm')), [form.units, t])
  const owns = ownsBike(form)
  const step = reachable(form.step, form)
  const input = useMemo(() => toInput(form), [form])
  const rider = useMemo(() => toRider(form), [form])
  const shown = side || (step === RESULT && !owns && !input ? 'pick' : String(step))

  // ---- moving between screens; the browser's own Back works too ----
  const depth = useRef<number>((window.history.state as { n?: number } | null)?.n ?? 0)
  const show = useCallback((v: View, n: number) => {
    setDir(n < depth.current ? 'bak' : 'fwd')
    depth.current = n
    setTried(false)
    setSide(v.side)
    setForm((f) => ({ ...f, step: v.step }))
  }, [])
  useEffect(() => {
    window.history.replaceState({ v: { step: form.step, side: '' }, n: depth.current }, '')
    const pop = (e: PopStateEvent) => {
      const s = e.state as { v?: View; n?: number } | null
      if (s?.v) show(s.v, s.n ?? 0)
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show])
  const go = (to: number, toSide: Side = '') => {
    const v = { step: to, side: toSide }
    window.history.pushState({ v, n: depth.current + 1 }, '')
    show(v, depth.current + 1)
  }
  const back = () => {
    if (depth.current > 0) { window.history.back(); return }
    // opened on this screen: nothing to go back to, so step to the one before it
    const v: View = { step: side ? step : step === RESULT ? (owns ? BIKE : RIDE) : step === BIKE ? RIDE : step === RIDE ? BODY : HOME, side: '' }
    window.history.replaceState({ v, n: 0 }, '')
    show(v, 0)
    setDir('bak')
  }

  useEffect(() => save(STORAGE_KEY, form), [form])
  useEffect(() => { if (step === RESULT) trackEvent('fit-result') }, [step])
  // the last question before the 3D result: load it while the rider types
  useEffect(() => { if (step === BIKE) warmShop() }, [step])
  useEffect(() => { document.documentElement.lang = form.lang === 'zh' ? 'zh-CN' : 'en' }, [form.lang])
  const first = useRef(true)
  useEffect(() => {
    document.documentElement.dataset.view = shown === '0' ? 'home' : ''
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', shown === '0' ? '#ff6a2b' : '#ffffff')
    window.scrollTo(0, 0)
    if (first.current) { first.current = false; return }
    main.current?.querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true })
  }, [shown])

  // swipe right to go back; starts away from the edge, which belongs to the browser's own gesture
  const touch = useRef<{ x: number; y: number } | null>(null)
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      const p = e.touches[0]
      const own = (e.target as Element).closest('input, select, canvas, .modal, .chips, table')
      touch.current = e.touches.length > 1 || own || p.clientX < 28 || step === HOME ? null : { x: p.clientX, y: p.clientY }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = touch.current, p = e.changedTouches[0]
      touch.current = null
      if (s && p.clientX - s.x > 80 && Math.abs(p.clientY - s.y) < (p.clientX - s.x) / 2) back()
    },
  }

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))
  const pickBike = (b: Bike, s: BikeSize) =>
    set({
      bike: { type: b.type, brand: b.brand, model: b.model, year: b.year, size: s.label },
      v: { ...form.v, stack: String(s.stack), reach: String(s.reach), hta: String(s.hta), sta: String(s.sta) },
    })
  /** shopping: drop the picked bike and go back to the list */
  const unpick = () => set({ bike: { ...form.bike, brand: '', model: '', year: undefined, size: '' }, v: { ...form.v, stack: '', reach: '', hta: '', sta: '' } })
  const start = (own: boolean) => { setForm((f) => setOwns(f, own)); go(BODY) }
  const open = (f: Form) => { setForm({ ...f, lang: form.lang, units: form.units }); go(RESULT) }

  const next = () => {
    const ok = step === BODY ? bodyReady(form) : step === RIDE ? rider !== null : input !== null
    if (!ok) {
      setTried(true)
      // after the messages are in: bring the first one into view
      requestAnimationFrame(() => main.current?.querySelector('.msg')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
      return
    }
    if (step === BIKE) set({ tune: startTune(form) })
    go(step === BODY ? RIDE : step === RIDE && owns ? BIKE : RESULT)
  }

  const bike = form.bike.model && form.bike.brand ? findBike(form.bike.type, form.bike.brand, form.bike.model, form.bike.year) : undefined
  const bikeName = bike ? `${bike.brand} ${bike.model}` : ''
  const saveKey = JSON.stringify([form.v, form.cur, form.goal, form.flex, form.bike])
  const saved = savedAs === saveKey
  const saveFit = () => {
    if (!input) return
    const r = computeFit(input)
    const hidden = owns ? cockpitAtLimit(input) : r.frameMismatch !== null && !r.reachable
    add({ kind: 'fit', goal: input.goal, bike: bikeName ? `${bikeName}${form.bike.size ? ` ${form.bike.size}` : ''}` : '', form, numbers: numbersOf(r, hidden) })
    setSavedAs(saveKey)
  }

  const steps = owns ? [BODY, RIDE, BIKE] : [BODY, RIDE]
  const at = steps.indexOf(step) + 1
  const top = (bar: boolean) => (
    <div className="top">
      <BackButton onClick={back} />
      {bar && (
        <div className="bar" role="progressbar" aria-label={t('step.of', { n: at, total: steps.length })} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={at}>
          <i style={{ transform: `scaleX(${at / steps.length})` }} />
        </div>
      )}
    </div>
  )

  const screen = () => {
    if (side === 'photo') return (
      <div className="wrap wide">{top(false)}
        <QuickPhoto
          height={form.v.height} goal={form.goal} shoulder={form.v.shoulderWidth}
          onHeight={(height) => set({ v: { ...form.v, height } })}
          onShoulder={(shoulderWidth) => set({ v: { ...form.v, shoulderWidth } })}
          onGoal={(goal) => set({ goal })} onFullFit={() => start(true)} sample={DEMO}
        />
      </div>
    )
    if (side === 'transfer') return <div className="wrap">{top(false)}<Transfer form={form} set={set} /></div>
    if (side === 'saves') return <div className="wrap">{top(false)}<MyFits onOpen={open} current={undefined} /></div>
    if (side === 'report' && input) return (
      <div className="wrap wide">{top(false)}
        <FullReport owner={owns !== false} input={input} kind={form.bike.type} maxTire={bike?.maxTire} bike={bike} size={form.bike.size} form={form} />
      </div>
    )
    if (side === 'feel' && input) return <div className="wrap">{top(false)}<Feel input={input} bikeName={bikeName} size={form.bike.size} /></div>
    if (step === HOME) return (
      <Home form={form} set={set} onOwn={() => start(true)} onBuy={() => start(false)} onPhoto={() => go(HOME, 'photo')}
        onTransfer={() => go(HOME, 'transfer')} onSaves={() => go(HOME, 'saves')} />
    )
    if (step === RESULT && owns && input) return (
      <TuneScreen form={form} input={input} update={setForm} onBack={back} onReport={() => go(RESULT, 'report')} onFeel={() => go(RESULT, 'feel')}
        onHome={() => go(HOME)} onBike={() => go(BIKE)} onSave={saveFit} saved={saved} />
    )
    if (step === RESULT && rider) return (
      <div className="wrap">{top(false)}
        <div className="body">
          {input ? <SizeScreen rider={rider} input={input} form={form} set={set} onPick={pickBike} /> : <PickBike rider={rider} form={form} set={set} onPick={pickBike} />}
        </div>
        {input && (
          <div className="foot">
            <button className="primary" onClick={() => go(RESULT, 'report')}>{t('s.buy.report')}</button>
            <div className="links">
              <button className="link" onClick={unpick}>{t('s.buy.other')}</button>
              <button className="link" disabled={saved} onClick={saveFit}>{t(saved ? 'hist.saved' : 'hist.save')}</button>
              <button className="link" onClick={() => go(HOME)}>{t('s.tohome')}</button>
            </div>
          </div>
        )}
      </div>
    )
    return (
      <div className="wrap">{top(true)}
        <div className="body">
          {step === BODY && <BodyStep form={form} set={set} tried={tried} onExample={() => setForm((f) => ({ ...exampleForm(f), owns: f.owns, step: BODY }))} />}
          {step === RIDE && <RideStep form={form} set={set} tried={tried} />}
          {step === BIKE && <BikeStep form={form} set={set} tried={tried} />}
        </div>
        <div className="foot"><button className="primary" onClick={next}>{t(step === BIKE ? 's.see.fix' : step === RIDE && !owns ? 's.see.bikes' : 'next')}</button></div>
      </div>
    )
  }

  return (
    <LangContext.Provider value={t}>
      <UnitsContext.Provider value={units}>
        <main className={`screen ${dir}`} key={shown} ref={main} {...swipe}>{screen()}</main>
      </UnitsContext.Provider>
    </LangContext.Provider>
  )
}
