// Checks the rider's real position from a side-on video on a trainer. Every pedal stroke in the
// clip is found and the medians are used, so no photo has to be timed by hand. Markerless pose
// detection (MediaPipe) runs in the browser, frame by frame; the video is not uploaded.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { analyseRide, MIN_CYCLES, type RideAnalysis, type RideFrame } from '../engine/rideVideo'
import { pickSide, type Lm, type SidePoints } from '../engine/photoCheck'
import { KNEE_FLEXION_DYNAMIC, VIDEO_ANGLE_MARGIN } from '../engine/constants'
import type { FitInput, FitResult } from '../engine/types'
import { useT, type Key } from '../i18n'
import { CheckRow } from './CheckRow'
import { ResultDiagram } from './Diagrams'
import { useHistory, type HistoryEntry } from './history'
import { RideDetails } from './MyFits'
import { loadVideoLandmarker } from './pose'

/** Frames analysed per second of video, and how much of the clip is used. */
const FPS = 25
const SKIP = 2 // s at the start, while the rider settles
const SPAN = 16 // s analysed
const MAX_SIDE = 960 // px: the model works on a frame scaled down to this

type Phase = 'intro' | 'working' | 'done' | 'error'

export default function RideVideo({ input, result, bikeName, onClose }: { input: FitInput; result: FitResult; bikeName: string; onClose: () => void }) {
  const t = useT()
  const { list, add } = useHistory()
  const [phase, setPhase] = useState<Phase>('intro')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<Key | null>(null)
  const [res, setRes] = useState<RideAnalysis | null>(null)
  const [saved, setSaved] = useState<HistoryEntry | null>(null)
  const view = useRef<HTMLCanvasElement>(null)
  const cancelled = useRef(false)
  const heightMm = input.body.height
  // the video before this one, for the change between them
  const prev = list.find((e) => e.kind === 'ride' && e.id !== saved?.id)

  useEffect(() => () => { cancelled.current = true }, [])

  const fail = (k: Key) => {
    setError(k)
    setPhase('error')
  }

  const analyse = async (file?: File) => {
    if (!file) return
    cancelled.current = false
    setSaved(null)
    setRes(null)
    setProgress(0)
    setPhase('working')
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.src = url
    let lm: Awaited<ReturnType<typeof loadVideoLandmarker>> | null = null
    try {
      await new Promise<void>((ok, bad) => {
        video.onloadeddata = () => ok()
        video.onerror = () => bad(new Error('video'))
      })
      // some recorders (WebM from a browser) leave the duration out until the end has been read
      if (!Number.isFinite(video.duration)) {
        await seek(video, 1e7)
        await seek(video, 0)
      }
      if (!video.videoWidth || !Number.isFinite(video.duration)) return fail('rv.err.video')
      lm = await loadVideoLandmarker()
      const start = video.duration > SKIP + 8 ? SKIP : 0
      const end = Math.min(video.duration - 0.05, start + SPAN)
      const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(video.videoWidth * scale)
      c.height = Math.round(video.videoHeight * scale)
      const g = c.getContext('2d')!
      const frames: RideFrame[] = []
      const n = Math.max(1, Math.floor((end - start) * FPS))
      for (let i = 0; i < n; i++) {
        if (cancelled.current) return
        const tSec = start + i / FPS
        await seek(video, tSec)
        g.drawImage(video, 0, 0, c.width, c.height)
        const out = lm.detectForVideo(c, Math.round(tSec * 1000))
        const lms = out.landmarks[0] as Lm[] | undefined
        const p = lms ? pickSide(lms, c.width, c.height) : null
        frames.push({
          t: tSec,
          p,
          farGap: lms ? Math.max(Math.abs(lms[11].x - lms[12].x), Math.abs(lms[23].x - lms[24].x)) * c.width : undefined,
          vis: lms ? nearVisibility(lms) : undefined,
        })
        if (i % 5 === 0) setProgress(i / n)
      }
      const r = analyseRide(frames, FPS, input.goal, heightMm)
      if (!r) return fail('rv.err.rhythm')
      // the picture: the stroke closest to the median knee reading, with the joints drawn on
      await seek(video, frames[r.sample].t)
      g.drawImage(video, 0, 0, c.width, c.height)
      const p = frames[r.sample].p
      if (p) drawSide(g, p, c.width)
      setRes(r)
      setPhase('done')
      requestAnimationFrame(() => {
        const v = view.current
        if (!v) return
        v.width = c.width
        v.height = c.height
        v.getContext('2d')?.drawImage(c, 0, 0)
      })
    } catch {
      fail('rv.err.load')
    } finally {
      lm?.close()
      URL.revokeObjectURL(url)
    }
  }

  const save = () => {
    if (!res) return
    const e = add({
      kind: 'ride', goal: input.goal, bike: bikeName, checks: res.checks,
      ride: { cycles: res.cycles, cadence: res.cadence, kneeTop: res.kneeTop, ankle: res.ankle, hipClosed: res.hipClosed },
    })
    setSaved(e)
  }

  const close = () => {
    cancelled.current = true
    onClose()
  }

  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" aria-label={t('rv.title')}>
      <div className="modal-card rv">
        <header>
          <h2>{t('rv.title')}</h2>
          <button className="ghost-btn" onClick={close}>{t('cam.close')}</button>
        </header>

        {(phase === 'intro' || phase === 'error') && (
          <div className="cam-body">
            {phase === 'error' && error && <p className="warning">{t(error)}</p>}
            <div className="rv-guide"><ResultDiagram input={input} result={result} thumb pedalDeg={-90} /></div>
            <ol className="cam-steps">
              <li>{t('rv.step1')}</li>
              <li>{t('rv.step2')}</li>
              <li>{t('rv.step3')}</li>
              <li>{t('rv.step4')}</li>
            </ol>
            <p className="calib-note" role="note">{t('rv.limits', { m: VIDEO_ANGLE_MARGIN })}</p>
            <p className="tip">{t('rv.privacy')}</p>
            <label className="primary file-btn">
              {t('rv.pick')}
              <input type="file" accept="video/*" hidden onChange={(e) => { void analyse(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </div>
        )}

        {phase === 'working' && (
          <div className="cam-body">
            <p className="muted">{t('rv.working')}</p>
            <progress max={1} value={progress} aria-label={t('rv.working')} />
            <p className="muted small">{t('rv.working.d')}</p>
          </div>
        )}

        {phase === 'done' && res && (
          <div className="cam-body">
            <canvas ref={view} className="cam-shot" aria-label={t('rv.sample')} />
            <p className="muted small">{t('rv.summary', { n: res.cycles, rpm: res.cadence })}</p>
            {res.issues.map((i) => <p key={i} className="warning">{t(`rv.issue.${i}` as Key, { n: MIN_CYCLES })}</p>)}
            {res.blocking ? (
              <p className="tip">{t('rv.retake')}</p>
            ) : (
              <>
                <div className="tl-checks">{res.checks.map((c) => <CheckRow key={c.key} c={c} />)}</div>
                <p className="coords-note">{t('rv.kneeBand', { lo: KNEE_FLEXION_DYNAMIC[0], hi: KNEE_FLEXION_DYNAMIC[1], a: Math.round(res.knee.lo), b: Math.round(res.knee.hi) })}</p>
                <div className="rows">
                  <div className="row"><span className="k">{t('rv.kneeTop')}</span><span className="v">{Math.round(res.kneeTop)}°</span></div>
                  <div className="row"><span className="k">{t('rv.ankle')}</span><span className="v">{Math.round(res.ankle)}°</span></div>
                  <div className="row"><span className="k">{t('rv.hip')}</span><span className="v">{Math.round(res.hipClosed)}°</span></div>
                </div>
                <p className="coords-note">{t('rv.refOnly')}</p>
                {saved?.kind === 'ride' && <RideDetails entry={saved} prev={prev?.kind === 'ride' ? prev : undefined} />}
              </>
            )}
            <div className="actions-inline">
              {!res.blocking && <button className="primary" onClick={save} disabled={saved !== null}>{saved ? t('hist.saved') : t('rv.save')}</button>}
              <label className="secondary file-btn">
                {t('rv.again')}
                <input type="file" accept="video/*" hidden onChange={(e) => { void analyse(e.target.files?.[0]); e.target.value = '' }} />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

function seek(v: HTMLVideoElement, tSec: number): Promise<void> {
  return new Promise((ok) => {
    if (Math.abs(v.currentTime - tSec) < 1e-3) return ok()
    // never hang on a frame the browser cannot seek to
    const give = setTimeout(ok, 3000)
    v.onseeked = () => { clearTimeout(give); ok() }
    v.currentTime = tSec
  })
}

/** Weakest confidence among the joints of the side facing the camera. */
function nearVisibility(l: Lm[]): number {
  const left = [11, 13, 15, 23, 25, 27]
  const right = [12, 14, 16, 24, 26, 28]
  const sum = (ix: number[]) => ix.reduce((s, i) => s + (l[i]?.visibility ?? 0), 0)
  const side = sum(left) >= sum(right) ? left : right
  return Math.min(...side.map((i) => l[i]?.visibility ?? 1))
}

function drawSide(g: CanvasRenderingContext2D, p: SidePoints, w: number) {
  const chain: (keyof SidePoints)[][] = [['shoulder', 'elbow', 'wrist'], ['shoulder', 'hip', 'knee', 'ankle', 'toe'], ['ankle', 'heel']]
  g.lineWidth = Math.max(3, w / 220)
  g.strokeStyle = '#ff6a2b'
  g.fillStyle = '#ffffff'
  for (const c of chain) {
    g.beginPath()
    c.forEach((k, i) => (i ? g.lineTo(p[k].x, p[k].y) : g.moveTo(p[k].x, p[k].y)))
    g.stroke()
  }
  for (const k of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'] as const) {
    g.beginPath()
    g.arc(p[k].x, p[k].y, g.lineWidth * 1.5, 0, Math.PI * 2)
    g.fill()
  }
}
