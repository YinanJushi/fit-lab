import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { trackEvent } from './analytics'
import { findBike, loadBikes, useBikesReady, type Bike, type BikeSize } from './data/bikes'
import { computeFit } from './engine/fit'
import { afresh, checkIn, cockpitAtLimit, hurts, settled, tuneOf, typed, type TuneKey } from './ui/tune'
import { LangContext, makeT } from './i18n'
import { MINE } from './ui/BikePicker'
import { BikeMeasure, type Mark } from './ui/BikeSide'
import { PickBike, SizeScreen } from './ui/BuyScreen'
import { CheckIn, Feel } from './ui/Feel'
import { FullReport } from './ui/FullReport'
import { bikeReady, bodyReady, EMPTY_FORM, exampleForm, feetReady, frameReady, ownerInput, ownsBike, setOwns, syncSavedBike, toInput, toRider, twiceProblem, wantsBars, type Form } from './ui/form'
import { numbersOf, useHistory } from './ui/history'
import { MyFits } from './ui/MyFits'
import { Measure, MeasurePicture, type MeasureWhat } from './ui/Measure'
import { BikeStep, BodyStep, FeetStep, Home, NowStep, RideStep } from './ui/Steps'
import { mendForm, reopened } from './ui/mend'
import { read, save } from './ui/storage'
import { targetReady, transferred, transferReady, TransferBike, TransferDrawing, TransferReport, TransferResult } from './ui/Transfer'
import { askLook } from './ui/shopLook'
import { BackButton, FixScreen, PlanScreen, Stage } from './ui/TuneScreen'
import { makeUnits, UnitsContext } from './ui/units'
import { Cover, leaveCover } from './ui/Cover'
import { arriveFrom, Look, World } from './ui/World'

const STORAGE_KEY = 'fitlab.v1'

/** Values of Form.step. */
const HOME = 0, BODY = 1, RIDE = 2, BIKE = 3, NOW = 4, RESULT = 5, FEET = 6

/** Screens beside the main flow, and the two behind the result. */
type Side = '' | 'photo' | 'transfer' | 'transfer-bike' | 'transfer-result' | 'saves' | 'report' | 'feel' | 'check' | 'fix'
interface View { step: number; side: Side }

/** The furthest screen the answers so far allow, so a saved or shared state never shows an empty page. */
function reachable(step: number, f: Form): number {
  const owns = ownsBike(f)
  if (step <= HOME || owns === null) return HOME
  if (step === BODY || !bodyReady(f)) return BODY
  if (step === FEET) return owns ? FEET : RIDE
  // only the saddle: its height follows from the legs, so the riding style and the bike are not asked
  if (owns && !wantsBars(f)) return step === RESULT && bikeReady(f) ? RESULT : NOW
  // torso and arm are typed on a later page: half a number there must not throw the rider back here
  if (step < BIKE || !toRider({ ...f, v: { ...f.v, torso: '', arm: '', shoulderWidth: '' } })) return RIDE
  if (owns) return step === BIKE || !frameReady(f) ? BIKE : step === RESULT && bikeReady(f) ? RESULT : NOW
  return step === RESULT ? RESULT : RIDE
}

export default function App() {
  const [form, setForm] = useState<Form>(() => mendForm(read(STORAGE_KEY), { ...EMPTY_FORM, lang: /^zh/i.test(navigator.language) ? 'zh' : 'en' }))
  const [side, setSide] = useState<Side>('')
  const [dir, setDir] = useState<'' | 'fwd' | 'bak'>('')
  /** Continue was pressed with something missing: the screen shows what */
  const [tried, setTried] = useState(false)
  const [savedAs, setSavedAs] = useState('')
  /** the number being typed; the picture beside it shows where it is measured */
  const [focus, setFocus] = useState('')
  /** what the camera page is measuring */
  const [what, setWhat] = useState<MeasureWhat>('')
  const main = useRef<HTMLElement>(null)
  /** 3D cannot run here: still pictures do the job */
  const [flat, setFlat] = useState(false)
  /** the first question is reached on the wind from the cover: its sheet waits for the camera */
  const [flown, setFlown] = useState(false)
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
  /** the owner's own bike: also there when only the saddle is being set and the frame is unknown */
  const mine = useMemo(() => ownerInput(form), [form])
  const rider = useMemo(() => toRider(form), [form])
  /** the pages the 3D workshop stands behind; the cover keeps its own picture while the workshop loads */
  const world = (side === '' && step !== HOME) || side === 'feel' || side === 'check' || side === 'fix'
  const shown = side || (step === RESULT && !owns && !input ? 'pick' : String(step))

  // ---- moving between screens; the browser's own Back works too ----
  const depth = useRef<number>((window.history.state as { n?: number } | null)?.n ?? 0)
  const show = useCallback((v: View, n: number) => {
    setDir(n < depth.current ? 'bak' : 'fwd')
    depth.current = n
    setTried(false)
    setFocus('')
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
    if (to !== BODY || side || step !== HOME) setFlown(false)
    const v = { step: to, side: toSide }
    window.history.pushState({ v, n: depth.current + 1 }, '')
    show(v, depth.current + 1)
  }
  const back = () => {
    if (depth.current > 0) { window.history.back(); return }
    // opened on this screen: nothing to go back to, so step to the one before it
    const v: View = { step: side ? step : step === RESULT ? (owns ? NOW : RIDE) : step === NOW ? (wantsBars(form) ? BIKE : FEET) : step === BIKE ? RIDE : step === RIDE && owns ? FEET : step === RIDE || step === FEET ? BODY : HOME, side: '' }
    window.history.replaceState({ v, n: 0 }, '')
    show(v, 0)
    setDir('bak')
  }

  useEffect(() => save(STORAGE_KEY, form), [form])
  useEffect(() => { if (step === RESULT) trackEvent('fit-result') }, [step])
  useEffect(() => { document.documentElement.lang = form.lang === 'zh' ? 'zh-CN' : 'en' }, [form.lang])
  const first = useRef(true)
  useEffect(() => {
    document.documentElement.dataset.view = shown === '0' ? 'home' : ''
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', shown === '0' ? '#ff6a2b' : world ? '#c6c5c2' : '#ffffff')
    window.scrollTo(0, 0)
    if (first.current) { first.current = false; return }
    main.current?.querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true })
  }, [shown])

  // the text sheet glides from where the last screen had it to where this one has it
  const lastTop = useRef<number | null>(null)
  useLayoutEffect(() => {
    const top = matchMedia('(min-width: 860px)').matches ? 0 : main.current?.querySelector<HTMLElement>('[data-stage]')?.offsetHeight ?? 0
    main.current?.style.setProperty('--from', `${lastTop.current === null ? 0 : lastTop.current - top}px`)
    lastTop.current = top
  }, [shown])

  // swipe right to go back; starts away from the edge, which belongs to the browser's own gesture
  const touch = useRef<{ x: number; y: number } | null>(null)
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      const p = e.touches[0]
      const own = (e.target as Element).closest('input, select, canvas, .chips, table')
      touch.current = e.touches.length > 1 || own || p.clientX < 28 || step === HOME ? null : { x: p.clientX, y: p.clientY }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = touch.current, p = e.changedTouches[0]
      touch.current = null
      if (s && p.clientX - s.x > 80 && Math.abs(p.clientY - s.y) < (p.clientX - s.x) / 2) back()
    },
  }

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))
  /** figures on the bike typed by hand: the list no longer starts where it did */
  const put = (patch: Partial<Form>) => setForm((f) => ({ ...(patch.cur ? typed(f, patch.cur) : f), ...patch, ...(patch.cur ? { cur: typed(f, patch.cur).cur } : {}) }))
  const pickBike = (b: Bike, s: BikeSize) =>
    set({
      bike: { type: b.type, brand: b.brand, model: b.model, year: b.year, size: s.label },
      v: { ...form.v, stack: String(s.stack), reach: String(s.reach), hta: String(s.hta), sta: String(s.sta) },
    })
  /** shopping: drop the picked bike and go back to the list */
  const unpick = () => set({ bike: { ...form.bike, brand: '', model: '', year: undefined, size: '' }, v: { ...form.v, stack: '', reach: '', hta: '', sta: '' } })
  const start = (own: boolean) => {
    const on = () => { setForm((f) => { const g = setOwns(f, own); return own ? afresh(g) : g }); go(BODY) }
    // the wind takes the cover first; the first question comes up once it is on its way
    const spot = shown === '0' ? leaveCover() : null
    arriveFrom(spot)
    if (!spot) { on(); return }
    setFlown(true)
    window.setTimeout(on, 240)
  }
  const open = (f: Form) => { setForm(reopened(f, form)); go(RESULT) }

  /** the same place in the browser's history, another screen */
  const swap = (v: View) => { window.history.replaceState({ v, n: depth.current }, ''); show(v, depth.current) }
  /** how the last change rides: it decides what comes next */
  const answered = (a: Parameters<typeof checkIn>[1], where: Parameters<typeof checkIn>[2]) => {
    const tr = form.trial
    if (tr && mine) {
      const moved = Object.entries(tr.before).filter(([k, v]) => v !== '' && v !== form.cur[k as keyof Form['cur']])
      const say = (v: string, k: string) => (/^(stemAngle|saddleTilt|hoodTurn)$/.test(k) ? `${v}°` : units.len(Number(v)).replace('-', '−'))
      add({ kind: 'trial', goal: mine.goal, bike: bikeName, part: tr.key, symptom: tr.symptom, fix: tr.fix, answer: a, where,
        move: tr.key === 'hoods' ? undefined : moved.map(([k, v]) => `${say(v, k)} → ${say(form.cur[k as keyof Form['cur']], k)}`).join(', ') || undefined })
    }
    setForm((f) => checkIn(f, a, where))
    swap({ step: RESULT, side: '' })
  }

  const next = () => {
    const ok = side === 'transfer' ? transferReady(form) : side === 'transfer-bike' ? targetReady(form)
      : step === FEET ? feetReady(form) : step === BODY ? bodyReady(form) && (!owns || twiceProblem(form, 'inseam') === null) : step === RIDE ? rider !== null : step === BIKE ? frameReady(form) : bikeReady(form) && twiceProblem(form, 'saddleHeight') === null
    if (!ok) {
      setTried(true)
      // after the messages are in: bring the first one into view
      requestAnimationFrame(() => main.current?.querySelector('.msg')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
      return
    }
    if (side) { go(HOME, side === 'transfer' ? 'transfer-bike' : 'transfer-result'); return }
    // nothing changed since the list was made: what is ticked off stays ticked off
    if (step === NOW) setForm((f) => { const t = tuneOf(f), g = t === f.tune ? f : settled(f); return { ...g, tune: tuneOf(g) } })
    go(step === BODY && owns ? FEET : step === BODY ? RIDE : step === FEET ? (wantsBars(form) ? RIDE : NOW) : step === RIDE && owns ? BIKE : step === BIKE ? NOW : RESULT)
  }

  const bike = form.bike.model && form.bike.brand ? findBike(form.bike.type, form.bike.brand, form.bike.model, form.bike.year) : undefined
  const bikeName = bike ? `${bike.brand} ${bike.model}` : ''
  const saveKey = JSON.stringify([form.v, form.cur, form.bars, form.goal, form.flex, form.bike])
  const saved = savedAs === saveKey
  const saveFit = () => {
    const of = owns ? mine : input
    if (!of) return
    const r = computeFit(of)
    const hidden = owns ? !input || cockpitAtLimit(of) : r.frameMismatch !== null && !r.reachable
    add({ kind: 'fit', goal: of.goal, bike: bikeName ? `${bikeName}${form.bike.size ? ` ${form.bike.size}` : ''}` : '', form, numbers: numbersOf(r, hidden, owns === true && !input) })
    setSavedAs(saveKey)
  }

  /** from the list to one part of it */
  const openPart = (k: TuneKey) => { setForm((f) => ({ ...f, tune: { ...tuneOf(f), at: k } })); go(RESULT, 'fix') }

  const measure = (w: MeasureWhat) => { setWhat(w); go(step, 'photo') }

  const steps: (number | Side)[] = side ? ['transfer', 'transfer-bike'] : owns ? (wantsBars(form) ? [BODY, FEET, RIDE, BIKE, NOW] : [BODY, FEET, NOW]) : [BODY, RIDE]
  const at = steps.indexOf(side || step) + 1
  const bar = (
        <div className="bar" role="progressbar" aria-label={t('step.of', { n: at, total: steps.length })} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={at}>
          <i style={{ transform: `scaleX(${at / steps.length})` }} />
        </div>
  )
  const top = (withBar: boolean) => <div className="top"><BackButton onClick={back} />{withBar && bar}</div>

  /** On a laptop a picture stands beside the questions. */
  const duo = (picture: ReactNode, page: ReactNode, look = '') => (
    <div className="duo"><div className={`side ${look}`} aria-hidden="true">{picture}</div>{page}</div>
  )
  const mark = (focus || 'saddleHeight') as Mark
  /** Enter in a number box goes on, as the button does */
  const enter = (e: React.KeyboardEvent) => {
    const el = e.target as Element
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !(el instanceof HTMLInputElement) || !/^(text|number)$/.test(el.type) || el.closest('.save-bike')) return
    e.preventDefault()
    next()
  }
  /** a step in front of the workshop: the open stage, then the sheet with the words */
  const flow = (look: Parameters<typeof askLook>[0], page: ReactNode, kind = '') => (
    <div className={`flow ${kind}`}><Stage onBack={back}>{(look === 'ride' || look === 'ache' || look === 'feet') && !flat && <small className="tag">{t('s.sketch')}</small>}</Stage>{page}<Look look={askLook(look, form, focus)} /></div>
  )
  const step3d = (look: Parameters<typeof askLook>[0], page: ReactNode, label: string) => flow(look,
    <div className="wrap" onKeyDown={enter}>{!side && bar}
      <div className="body">{page}</div>
      <div className="foot"><button className="primary" onClick={next}>{label}</button></div>
    </div>, look === 'ride' || look === 'ache' || look === 'now' ? 'ask watch' : 'ask')
  const ask = (page: ReactNode, label: string) => (
    <div className="wrap" onKeyDown={enter}>{top(true)}
      <div className="body">{page}</div>
      <div className="foot"><button className="primary" onClick={next}>{label}</button></div>
    </div>
  )

  const screen = () => {
    if (side === 'photo') return duo(<MeasurePicture what={what} />,
      <div className="wrap">{top(false)}
        <Measure
          what={what} onWhat={setWhat} known={step === RESULT} bikeName={step === RESULT ? bikeName : ''}
          height={form.v.height} goal={form.goal ?? (step === RESULT ? mine?.goal ?? null : null)}
          onHeight={(height) => set({ v: { ...form.v, height } })}
          onGoal={(goal) => set({ goal })} onTune={() => start(true)} onShop={() => start(false)}
          onBody={(m) => {
            const v = { ...form.v, inseam: String(m.inseam), ...Object.fromEntries((['torso', 'arm', 'shoulderWidth'] as const).filter((k) => m[k] > 0).map((k) => [k, String(m[k])])) }
            // an estimate: the legs are still to be measured once with a tape, as after any first reading
            set({ v, twice: { ...form.twice, inseam: [v.inseam, ''] } })
            if (step !== BODY) return false
            back()
            return true
          }}
        />
        <p className="by"><a href="https://unsplash.com/photos/LFv9vVBLmwM" target="_blank" rel="noreferrer">{t('s.credit')}</a></p>
      </div>, 'hot')
    if (side === 'transfer') return duo(<BikeMeasure active={mark} />, ask(<TransferReport form={form} set={set} tried={tried} focus={mark} setFocus={setFocus} />, t('next')))
    if (side === 'transfer-bike') return duo(<BikeMeasure active={null} />, ask(<TransferBike form={form} set={set} tried={tried} />, t('s.see.fix')))
    if (side === 'transfer-result') {
      const res = transferred(form)
      return duo(res ? <TransferDrawing res={res} /> : <BikeMeasure active={null} />, (
        <div className="wrap">{top(false)}
          <div className="body">{res ? <TransferResult form={form} res={res} /> : <h2 tabIndex={-1}>{t('tr.need.report')}</h2>}</div>
          <div className="foot"><button className="primary" onClick={() => go(HOME)}>{t('s.tohome')}</button></div>
        </div>
      ))
    }
    if (side === 'saves') return <div className="wrap">{top(false)}<MyFits onOpen={open} current={undefined} /></div>
    if (side === 'report' && input) return (
      <div className="wrap wide">{top(false)}
        <FullReport owner={owns !== false} input={input} kind={form.bike.type} maxTire={bike?.maxTire} bike={bike} size={form.bike.size} form={form} />
      </div>
    )
    if (side === 'feel' && mine) return flow('ache', <div className="wrap"><Feel form={form} onDone={(where) => { setForm((f) => hurts(f, where)); back() }} /></div>, 'ask watch')
    if (side === 'check' && mine && form.trial) return flow('ache', <div className="wrap"><CheckIn form={form} onAnswer={answered} /></div>, 'ask watch')
    if (step === HOME) return (
      <Home form={form} set={set} onOwn={() => start(true)} onBuy={() => start(false)} onPhoto={() => measure('')}
        onTransfer={() => go(HOME, 'transfer')} onSaves={() => go(HOME, 'saves')}
        onCheck={owns && form.trial && bikeReady(form) ? () => go(RESULT, 'check') : undefined}
        onLast={(owns ? bikeReady(form) : owns === false && input) ? () => go(RESULT) : undefined} />
    )
    const at = form.tune?.at
    if (side === 'fix' && owns && mine && at) return <FixScreen form={form} input={mine} at={at} update={setForm} onBack={back} flat={flat} />
    if (step === RESULT && owns && mine) return (
      <PlanScreen form={form} input={mine} onBack={back} onOpen={openPart} onReport={() => go(RESULT, 'report')} onFeel={() => go(RESULT, 'feel')} onCheck={() => go(RESULT, 'check')} onLook={() => measure('ride')} onRule={() => setForm((f) => ({ ...settled(f), byRule: true }))}
        onHome={() => go(HOME)} onBars={() => { set({ bars: true }); go(rider && frameReady(form) ? NOW : RIDE); if (rider && frameReady(form)) setFocus('stemLength') }} onSave={saveFit} saved={saved} flat={flat} />
    )
    // a saved bike that is not in the database (typed in by hand) cannot be compared by size: choose again
    const b = form.bike
    const known = input && (!bikesReady || findBike(b.type, b.brand, b.model, b.year))
    if (step === RESULT && rider) return flow('size',
      <div className="wrap">
        <div className="body">
          {known ? <SizeScreen rider={rider} input={input} form={form} set={set} onPick={pickBike} /> : <PickBike rider={rider} form={form} set={set} onPick={pickBike} />}
        </div>
        {known && (
          <div className="foot">
            <button className="primary" disabled={!bikesReady} onClick={() => go(RESULT, 'report')}>{t('s.buy.report')}</button>
            <div className="links">
              <button className="link" onClick={unpick}>{t('s.buy.other')}</button>
              <button className="link" disabled={saved} onClick={saveFit}>{t(saved ? 'hist.saved' : 'hist.save')}</button>
              <button className="link" onClick={() => go(HOME)}>{t('s.tohome')}</button>
            </div>
          </div>
        )}
      </div>, 'ask')
    if (step === FEET) return step3d('feet', <FeetStep form={form} set={put} tried={tried} />, t('next'))
    if (step === BODY) return step3d('body',
      <BodyStep owner={owns !== false} form={form} set={set} tried={tried} focus={focus || 'height'} setFocus={setFocus}
        onMeasure={() => measure('body')}
        onExample={() => setForm((f) => ({ ...exampleForm(f), owns: f.owns, step: BODY }))} />, t('next'))
    if (step === RIDE) return step3d('ride', <RideStep form={form} set={set} tried={tried} />, t(owns ? 'next' : 's.see.bikes'))
    if (step === BIKE) return step3d('bike', <BikeStep form={form} set={set} tried={tried} />, t('next'))
    return step3d('now', <NowStep form={form} set={put} tried={tried} focus={mark} setFocus={setFocus} flat={flat} />, t('s.see.fix'))
  }

  return (
    <LangContext.Provider value={t}>
      <UnitsContext.Provider value={units}>
        <World start={askLook('home', form, '')} on={world} onFlat={() => setFlat(true)} />
        <Cover on={shown === '0'} />
        <main className={`screen ${world ? 'over' : 'plain'} ${dir}${flown && shown === '1' ? ' flown' : ''}`} key={shown} ref={main} {...swipe}>{screen()}</main>
      </UnitsContext.Provider>
    </LangContext.Provider>
  )
}
