// Checks the rider's real position from side-on photos taken on the bike. Pose detection runs in
// the browser; the photos are never uploaded or stored.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  assessBottom, assessKops, bottomAngles, facing, kopsOffset, pickSide,
  type Check, type SidePoints,
} from '../engine/photoCheck'
import type { FitInput, FitResult } from '../engine/types'
import { useT, type Key } from '../i18n'
import { ResultDiagram } from './Diagrams'
import { useHistory } from './history'
import { fileToCanvas, loadLandmarker } from './pose'
import { useUnits } from './units'
import { CheckRow } from './CheckRow'

type Slot = 'bottom' | 'level'
type SlotState = { phase: 'empty' | 'working' | 'done' | 'error'; error?: Key; points?: SidePoints }

interface Props {
  input: FitInput
  result: FitResult
  bikeName: string
  onClose: () => void
}

export default function PhotoCheck({ input, result, bikeName, onClose }: Props) {
  const t = useT()
  const u = useUnits()
  const { add } = useHistory()
  const [slots, setSlots] = useState<Record<Slot, SlotState>>({ bottom: { phase: 'empty' }, level: { phase: 'empty' } })
  const [saved, setSaved] = useState(false)
  const canvases = { bottom: useRef<HTMLCanvasElement>(null), level: useRef<HTMLCanvasElement>(null) }

  // start loading the model while the rider sets up
  useEffect(() => {
    loadLandmarker().catch(() => {})
  }, [])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  const setSlot = (s: Slot, v: SlotState) => setSlots((cur) => ({ ...cur, [s]: v }))

  const analyse = async (slot: Slot, file?: File) => {
    const c = canvases[slot].current
    if (!file || !c) return
    setSaved(false)
    setSlot(slot, { phase: 'working' })
    try {
      await fileToCanvas(file, c)
      const lm = await loadLandmarker()
      const pts = lm.detect(c).landmarks[0]
      const side = pts ? pickSide(pts, c.width, c.height) : null
      if (!side) return setSlot(slot, { phase: 'error', error: 'pc.err.joints' })
      setSlot(slot, { phase: 'done', points: side })
    } catch {
      setSlot(slot, { phase: 'error', error: 'pc.err.load' })
    }
  }

  const bottom = slots.bottom.points
  const level = slots.level.points
  const checks: Check[] = [
    ...(bottom ? assessBottom(bottomAngles(bottom), input.goal, input.body.height) : []),
    ...(() => {
      if (!level) return []
      const off = kopsOffset(level, input.body.height)
      return off === null ? [] : [assessKops(off)]
    })(),
  ]

  // annotate the photos once we have the points
  useEffect(() => {
    if (bottom && canvases.bottom.current) annotateBottom(canvases.bottom.current, bottom, checks)
    if (level && canvases.level.current) annotateLevel(canvases.level.current, level, checks.find((c) => c.key === 'kops'), u.len)
    // checks are derived from the points, so the points are the real dependencies
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bottom, level])

  const save = () => {
    add({ kind: 'check', goal: input.goal, bike: bikeName, checks })
    setSaved(true)
  }

  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" aria-label={t('pc.title')}>
      <div className="modal-card wide">
        <header>
          <h2>{t('pc.title')}</h2>
          <button className="ghost-btn" onClick={onClose}>{t('cam.close')}</button>
        </header>
        <p className="muted">{t('pc.intro')}</p>
        <ul className="pc-tips">
          <li>{t('pc.tip.trainer')}</li>
          <li>{t('pc.tip.camera')}</li>
          <li>{t('pc.tip.clothes')}</li>
        </ul>

        <div className="pc-slots">
          {(['bottom', 'level'] as Slot[]).map((slot) => {
            const st = slots[slot]
            return (
              <div className={`pc-slot ${st.phase}`} key={slot}>
                <h3>
                  {t(`pc.slot.${slot}` as Key)}
                  {slot === 'level' && <small className="opt">{t('pc.optional')}</small>}
                </h3>
                <div className="pc-frame">
                  <canvas ref={canvases[slot]} className={st.phase === 'done' ? '' : 'hidden'} />
                  {st.phase !== 'done' && (
                    <div className="pc-guide">
                      <ResultDiagram input={input} result={result} thumb pedalDeg={slot === 'bottom' ? -90 : 0} />
                    </div>
                  )}
                  {st.phase === 'working' && <p className="pc-busy">{t('cam.working')}</p>}
                </div>
                <p className="muted small">{t(`pc.slot.${slot}.d` as Key)}</p>
                {st.phase === 'error' && st.error && <p className="warning">{t(st.error)}</p>}
                <label className={`${st.phase === 'done' ? 'secondary' : 'primary'} file-btn`}>
                  {st.phase === 'done' ? t('pc.replace') : t('pc.choose')}
                  <input
                    type="file" accept="image/*" hidden
                    onChange={(e) => {
                      void analyse(slot, e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
            )
          })}
        </div>
        <p className="pc-privacy">{t('pc.privacy')}</p>

        {checks.length > 0 && (
          <section className="pc-results" aria-live="polite">
            <h3>{t('pc.results')}</h3>
            {checks.map((c) => <CheckRow key={c.key} c={c} />)}
            <p className="muted small">{t('pc.note')}</p>
            <div className="actions-inline">
              <button className="primary" onClick={save} disabled={saved}>{saved ? t('hist.saved') : t('pc.save')}</button>
            </div>
          </section>
        )}
      </div>
    </div>,
    document.body,
  )
}

// ---- drawing on the photo ----
const INK = '#ffffff'
const OK = '#7ee0a6'
const BAD = '#ff6b7a'

function setup(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!
  const s = Math.max(c.width, c.height)
  g.lineWidth = Math.max(3, s / 260)
  g.font = `600 ${Math.round(s / 34)}px "Barlow Condensed", system-ui, sans-serif`
  g.lineCap = 'round'
  return { g, s }
}

function bone(g: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  g.beginPath()
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)))
  g.stroke()
}

function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  const w = g.measureText(text).width
  const h = parseInt(g.font.split(' ')[1], 10)
  g.fillStyle = 'rgba(10, 28, 48, 0.82)'
  g.fillRect(x - 6, y - h, w + 12, h * 1.25)
  g.fillStyle = color
  g.fillText(text, x, y)
}

function arc(g: CanvasRenderingContext2D, at: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }, r: number) {
  const a1 = Math.atan2(a.y - at.y, a.x - at.x)
  const a2 = Math.atan2(b.y - at.y, b.x - at.x)
  let d = a2 - a1
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  g.beginPath()
  g.arc(at.x, at.y, r, a1, a1 + d, d < 0)
  g.stroke()
}

function annotateBottom(c: HTMLCanvasElement, p: SidePoints, checks: Check[]) {
  const { g, s } = setup(c)
  const col = (k: Check['key']) => (checks.find((x) => x.key === k)?.status === 'ok' ? OK : BAD)
  g.strokeStyle = INK
  bone(g, [p.ankle, p.knee, p.hip, p.shoulder, p.elbow, p.wrist])
  // horizontal reference for the torso angle
  g.setLineDash([s / 80, s / 120])
  g.globalAlpha = 0.7
  bone(g, [p.hip, { x: p.hip.x + facing(p) * s / 6, y: p.hip.y }])
  g.setLineDash([])
  g.globalAlpha = 1
  const r = s / 22
  for (const [k, at, a, b] of [
    ['knee', p.knee, p.hip, p.ankle],
    ['torso', p.hip, { x: p.hip.x + facing(p), y: p.hip.y }, p.shoulder],
    ['shoulder', p.shoulder, p.hip, p.elbow],
    ['elbow', p.elbow, p.shoulder, p.wrist],
  ] as const) {
    g.strokeStyle = col(k)
    arc(g, at, a, b, r)
    const v = checks.find((x) => x.key === k)
    if (v) label(g, `${Math.round(v.value)}°`, at.x + r * 0.9, at.y - r * 0.4, col(k))
  }
  g.fillStyle = INK
  for (const q of [p.hip, p.knee, p.ankle, p.shoulder, p.elbow, p.wrist]) {
    g.beginPath()
    g.arc(q.x, q.y, g.lineWidth * 1.6, 0, Math.PI * 2)
    g.fill()
  }
}

function annotateLevel(c: HTMLCanvasElement, p: SidePoints, kops: Check | undefined, len: (mm: number) => string) {
  const { g, s } = setup(c)
  const ball = { x: p.heel.x + 0.7 * (p.toe.x - p.heel.x), y: p.heel.y + 0.7 * (p.toe.y - p.heel.y) }
  g.strokeStyle = INK
  bone(g, [p.hip, p.knee, p.ankle])
  bone(g, [p.heel, p.toe])
  const color = kops?.status === 'ok' ? OK : BAD
  g.strokeStyle = color
  g.setLineDash([s / 70, s / 110])
  bone(g, [p.knee, { x: p.knee.x, y: ball.y + s / 30 }])
  g.setLineDash([])
  g.beginPath()
  g.arc(ball.x, ball.y, g.lineWidth * 2.2, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
  if (kops) label(g, `${kops.value > 0 ? '+' : kops.value < 0 ? '−' : ''}${len(Math.abs(Math.round(kops.value)))}`, p.knee.x + s / 40, p.knee.y + s / 12, color)
}
