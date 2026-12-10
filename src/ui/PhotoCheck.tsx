// Checks the rider's real position from ONE side-on photo taken on the bike, with the pedal at the
// bottom of the stroke. To make one photo trustworthy: the pose model runs up to three times and the
// joints are averaged, the photo is checked (pedal position, camera angle, clarity) before any
// advice is given, and the rider can drag a joint marker onto the right spot. Pose detection runs
// in the browser; the photo is never uploaded or stored.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  assessBottom, assessPhoto, bottomAngles, facing, MAX_SPREAD,
  type Check, type PhotoIssue, type SidePoints,
} from '../engine/photoCheck'
import type { FitInput, FitResult, Goal } from '../engine/types'
import { useT, type Key } from '../i18n'
import { CheckRow } from './CheckRow'
import { ResultDiagram } from './Diagrams'
import { useHistory } from './history'
import { detectCarefully, fileToCanvas, loadLandmarker, type Detection } from './pose'

type Phase = 'empty' | 'working' | 'done' | 'error'
/** Joints the rider can drag; heel and toe are not used with a single photo. */
const DRAGGABLE = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'] as const

export function PhotoFit({ goal, heightMm, bikeName, guide }: { goal: Goal; heightMm: number; bikeName: string; guide: ReactNode }) {
  const t = useT()
  const { add } = useHistory()
  const [phase, setPhase] = useState<Phase>('empty')
  const [error, setError] = useState<Key | null>(null)
  const [det, setDet] = useState<Detection | null>(null)
  const [points, setPoints] = useState<SidePoints | null>(null)
  const [edited, setEdited] = useState(false)
  const [saved, setSaved] = useState(false)
  const photo = useRef<HTMLCanvasElement | null>(null)
  const view = useRef<HTMLCanvasElement>(null)
  const drag = useRef<(typeof DRAGGABLE)[number] | null>(null)

  // start loading the model while the rider sets up
  useEffect(() => {
    loadLandmarker().catch(() => {})
  }, [])

  const analyse = async (file?: File) => {
    if (!file) return
    setSaved(false)
    setEdited(false)
    setError(null)
    setPhase('working')
    try {
      const c = document.createElement('canvas')
      await fileToCanvas(file, c)
      photo.current = c
      const d = await detectCarefully(c)
      if (!d) {
        setPhase('error')
        setError('pc.err.joints')
        return
      }
      setDet(d)
      setPoints(d.points)
      setPhase('done')
    } catch {
      setPhase('error')
      setError('pc.err.load')
    }
  }

  const quality = points && det
    ? assessPhoto(points, { ...det, spread: edited ? 0 : det.spread })
    : null
  const blocked = !!quality && quality.blocking.length > 0
  const checks: Check[] = points && !blocked ? assessBottom(bottomAngles(points), goal, heightMm) : []
  const confidence = !quality ? null
    : !edited && det!.spread > 2 * MAX_SPREAD ? 'low'
    : quality.warnings.length === 0 && (edited || det!.spread <= 3) ? 'high'
    : quality.warnings.length <= 1 ? 'medium'
    : 'low'

  // redraw the photo with the skeleton whenever the points change
  useEffect(() => {
    const c = view.current
    const src = photo.current
    if (!c || !src || !points) return
    c.width = src.width
    c.height = src.height
    const g = c.getContext('2d')!
    g.drawImage(src, 0, 0)
    annotate(c, points, checks, blocked)
    // checks follow from the points
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, blocked])

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget
    const r = c.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height }
  }
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!points) return
    const p = toCanvas(e)
    const reach = Math.max(e.currentTarget.width, e.currentTarget.height) * 0.06
    let best: (typeof DRAGGABLE)[number] | null = null
    let bestD = reach
    for (const j of DRAGGABLE) {
      const d = Math.hypot(points[j].x - p.x, points[j].y - p.y)
      if (d < bestD) {
        best = j
        bestD = d
      }
    }
    if (best) {
      drag.current = best
      e.currentTarget.setPointerCapture(e.pointerId)
      e.preventDefault()
    }
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const j = drag.current
    if (!j || !points) return
    setPoints({ ...points, [j]: toCanvas(e) })
    setEdited(true)
    setSaved(false)
  }
  const onUp = () => {
    drag.current = null
  }

  const save = () => {
    add({ kind: 'check', goal, bike: bikeName, checks })
    setSaved(true)
  }

  return (
    <div className="photo-fit">
      <ul className="pc-tips">
        <li>{t('pc.tip.trainer')}</li>
        <li>{t('pc.tip.camera')}</li>
        <li>{t('pc.tip.level')}</li>
        <li>{t('pc.tip.clothes')}</li>
      </ul>

      <div className={`pc-slot ${phase}`}>
        <h3>{t('pc.slot.bottom')}</h3>
        <div className={`pc-frame ${phase === 'done' ? 'has-photo' : ''}`}>
          {phase === 'done' ? (
            <canvas
              ref={view} className="pc-canvas"
              onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
              aria-label={t('pc.drag')}
            />
          ) : (
            <div className="pc-guide">{guide}</div>
          )}
          {phase === 'working' && <p className="pc-busy">{t('pc.working')}</p>}
        </div>
        {phase === 'done' ? (
          <p className="muted small">
            {t('pc.drag')}{' '}
            {edited && det && (
              <button className="link-inline" onClick={() => { setPoints(det.points); setEdited(false) }}>{t('pc.reset')}</button>
            )}
          </p>
        ) : (
          <p className="muted small">{t('pc.slot.bottom.d')}</p>
        )}
        {phase === 'error' && error && <p className="warning">{t(error)}</p>}
        <label className={`${phase === 'done' ? 'secondary' : 'primary'} file-btn`}>
          {phase === 'done' ? t('pc.replace') : t('pc.choose')}
          <input
            type="file" accept="image/*" hidden
            onChange={(e) => {
              void analyse(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
      </div>
      <p className="pc-privacy">{t('pc.privacy')}</p>

      {quality && det && (
        <section className="pc-results" aria-live="polite">
          {blocked ? (
            <div className="pc-block" role="alert">
              <strong>{t('pc.block.title')}</strong>
              {quality.blocking.map((i) => <p key={i}>{t(`pc.issue.${i}` as Key)}</p>)}
            </div>
          ) : (
            <>
              <div className={`pc-conf c-${confidence}`}>
                <span className="pc-conf-label">{t('pc.conf.title')}</span>
                <strong>{t(`pc.conf.${confidence}` as Key)}</strong>
                <small>
                  {edited ? t('pc.edited') : det.runs > 1 ? t('pc.conf.runs', { runs: det.runs, n: Math.round(det.spread * 10) / 10 }) : t('pc.conf.once')}
                </small>
              </div>
              {quality.warnings.length > 0 && (
                <ul className="pc-warns">
                  {quality.warnings.map((i: PhotoIssue) => <li key={i}>{t(`pc.issue.${i}` as Key)}</li>)}
                </ul>
              )}
              <h3>{t('pc.results')}</h3>
              {checks.map((c) => <CheckRow key={c.key} c={c} />)}
              <div className="pc-cant">
                <strong>{t('pc.cant.title')}</strong>
                <p>{t('pc.cant.body')}</p>
              </div>
              <p className="muted small">{t('pc.note')}</p>
              <div className="actions-inline">
                <button className="primary" onClick={save} disabled={saved}>{saved ? t('hist.saved') : t('pc.save')}</button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  )
}

/** The photo check as a dialog on the result page, using the rider's own numbers. */
export default function PhotoCheck({ input, result, bikeName, onClose }: {
  input: FitInput
  result: FitResult
  bikeName: string
  onClose: () => void
}) {
  const t = useT()
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" aria-label={t('pc.title')}>
      <div className="modal-card wide">
        <header>
          <h2>{t('pc.title')}</h2>
          <button className="ghost-btn" onClick={onClose}>{t('cam.close')}</button>
        </header>
        <p className="muted">{t('pc.intro')}</p>
        <PhotoFit
          goal={input.goal} heightMm={input.body.height} bikeName={bikeName}
          guide={<ResultDiagram input={input} result={result} thumb pedalDeg={-90} />}
        />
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
  g.lineJoin = 'round'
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

function annotate(c: HTMLCanvasElement, p: SidePoints, checks: Check[], blocked: boolean) {
  const { g, s } = setup(c)
  const col = (k: Check['key']) => (blocked ? INK : checks.find((x) => x.key === k)?.status === 'ok' ? OK : BAD)
  g.strokeStyle = 'rgba(10, 28, 48, 0.55)'
  g.lineWidth *= 2.2
  bone(g, [p.ankle, p.knee, p.hip, p.shoulder, p.elbow, p.wrist])
  g.lineWidth /= 2.2
  g.strokeStyle = INK
  bone(g, [p.ankle, p.knee, p.hip, p.shoulder, p.elbow, p.wrist])
  // horizontal reference for the torso angle
  g.setLineDash([s / 80, s / 120])
  g.globalAlpha = 0.7
  bone(g, [p.hip, { x: p.hip.x + facing(p) * s / 6, y: p.hip.y }])
  g.setLineDash([])
  g.globalAlpha = 1
  if (!blocked) {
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
  }
  // draggable joint handles: a ring around a dot, big enough for a finger
  const R = Math.max(10, s / 70)
  for (const j of DRAGGABLE) {
    const q = p[j]
    g.beginPath()
    g.arc(q.x, q.y, R, 0, Math.PI * 2)
    g.fillStyle = 'rgba(255,255,255,0.25)'
    g.fill()
    g.lineWidth = Math.max(2, s / 400)
    g.strokeStyle = INK
    g.stroke()
    g.beginPath()
    g.arc(q.x, q.y, R / 3, 0, Math.PI * 2)
    g.fillStyle = INK
    g.fill()
  }
}
