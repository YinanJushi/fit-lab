// Estimates body measurements from one photo. Pose detection (MediaPipe) runs entirely in the
// browser: the picture is never uploaded or stored.
import { useEffect, useRef, useState } from 'react'
import { combineMeasurements, LM, measurementsFromPose, type PoseMeasurements, type PoseProblem, type PoseResult } from '../engine/bodyFromPose'
import { checkProportion } from '../engine/proportions'
import { useUnits } from './units'
import { ModelNote } from './ModelNote'
import { loadLandmarker, useModelShare } from './pose'
import { useT, type Key } from '../i18n'

type Phase = 'intro' | 'camera' | 'countdown' | 'burst' | 'working' | 'result' | 'error'

/** A short clip instead of one photo: this many frames, this far apart (ms). The median of the
 *  frames removes the landmark jitter of any single picture. */
const BURST = 15
const GAP = 200

interface Props {
  heightMm: number
  onApply: (m: PoseMeasurements) => void
}

const BONES: [number, number][] = [
  [LM.lShoulder, LM.rShoulder], [LM.lShoulder, LM.lElbow], [LM.lElbow, LM.lWrist],
  [LM.rShoulder, LM.rElbow], [LM.rElbow, LM.rWrist], [LM.lShoulder, LM.lHip],
  [LM.rShoulder, LM.rHip], [LM.lHip, LM.rHip], [LM.lHip, 25], [LM.rHip, 26],
  [25, LM.lAnkle], [26, LM.rAnkle], [LM.lAnkle, LM.lHeel], [LM.rAnkle, LM.rHeel],
]

export default function CameraMeasure({ heightMm, onApply }: Props) {
  const t = useT()
  const u = useUnits()
  const [phase, setPhase] = useState<Phase>('intro')
  const [err, setErr] = useState<Key | null>(null)
  const [count, setCount] = useState(5)
  const [facing, setFacing] = useState<'user' | 'environment'>('user')
  const [result, setResult] = useState<{ m: PoseMeasurements | null; problems: PoseProblem[]; used: number } | null>(null)
  const [shotN, setShotN] = useState(0)
  const video = useRef<HTMLVideoElement>(null)
  const shot = useRef<HTMLCanvasElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<number | null>(null)
  const shooting = useRef(false)
  const ready = useModelShare() === 1

  const stopCamera = () => {
    stream.current?.getTracks().forEach((tr) => tr.stop())
    stream.current = null
    if (timer.current) window.clearInterval(timer.current)
  }
  /** left the page while the camera was still being asked for: switch it off again */
  const gone = useRef(false)
  useEffect(() => { gone.current = false; return () => { gone.current = true; stopCamera() } }, [])
  const fail = (k: Key) => {
    stopCamera()
    setErr(k)
    setPhase('error')
  }

  const startCamera = async (mode = facing) => {
    stopCamera()
    if (!navigator.mediaDevices?.getUserMedia) return fail('cam.error.nocamera')
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      })
      if (gone.current) { s.getTracks().forEach((tr) => tr.stop()); return }
      stream.current = s
      // fetched while they step into the picture; the timer waits for it
      loadLandmarker().catch(() => { if (!gone.current && stream.current) fail('cam.error.load') })
      setPhase('camera')
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s
          void video.current.play()
        }
      })
    } catch {
      fail('cam.error.denied')
    }
  }

  /** Measures each frame on its own, then takes the medians. The last frame is shown with its skeleton. */
  const measureFrames = async (grab: (i: number) => Promise<HTMLCanvasElement | null>, n: number, live: boolean) => {
    const c = shot.current
    if (!c) return
    if (!live) setPhase('working')
    try {
      const lm = await loadLandmarker()
      const frames: PoseResult[] = []
      let last: { pts: { x: number; y: number; visibility?: number }[]; frame: HTMLCanvasElement } | null = null
      for (let i = 0; i < n; i++) {
        const f = await grab(i)
        if (!f) continue
        setShotN(i + 1)
        const pts = lm.detect(f).landmarks[0]
        if (!pts) {
          frames.push({ measurements: null, problems: ['not_full_body'] })
          continue
        }
        frames.push(measurementsFromPose(pts, { width: f.width, height: f.height }, heightMm))
        last = { pts, frame: f }
      }
      stopCamera()
      const r = combineMeasurements(frames)
      if (last) {
        c.width = last.frame.width
        c.height = last.frame.height
        c.getContext('2d')?.drawImage(last.frame, 0, 0)
        drawSkeleton(c, last.pts)
      }
      setResult({ m: r.measurements, problems: r.problems, used: r.used })
      setPhase('result')
    } catch {
      fail('cam.error.load')
    }
  }

  /** Grabs BURST frames from the live camera, GAP ms apart, while the person holds still. */
  const takePhoto = () => {
    const v = video.current
    if (!v || !v.videoWidth || shooting.current) return
    // pressed while the timer was running: one round, not two
    if (timer.current) window.clearInterval(timer.current)
    shooting.current = true
    setPhase('burst')
    setShotN(0)
    void measureFrames(async (i) => {
      if (i > 0) await new Promise((r) => setTimeout(r, GAP))
      const f = document.createElement('canvas')
      f.width = v.videoWidth
      f.height = v.videoHeight
      f.getContext('2d')?.drawImage(v, 0, 0)
      return f
    }, BURST, true).finally(() => { shooting.current = false })
  }

  const countdown = () => {
    setPhase('countdown')
    let n = 5
    setCount(n)
    timer.current = window.setInterval(() => {
      n -= 1
      setCount(n)
      if (n <= 0) {
        if (timer.current) window.clearInterval(timer.current)
        takePhoto()
      }
    }, 1000)
  }

  const fromFile = (file: File | undefined) => {
    if (!file) return
    stopCamera()
    if (file.type.startsWith('video/')) return void fromVideo(file)
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
      const f = document.createElement('canvas')
      f.width = Math.round(img.naturalWidth * scale)
      f.height = Math.round(img.naturalHeight * scale)
      f.getContext('2d')?.drawImage(img, 0, 0, f.width, f.height)
      URL.revokeObjectURL(url)
      void measureFrames(async () => f, 1, false)
    }
    img.onerror = () => fail('cam.error.load')
    img.src = url
  }

  /** A short video of the person standing still: BURST frames spread over up to 3 s of it. */
  const fromVideo = async (file: File) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.src = url
    try {
      await new Promise<void>((ok, bad) => { v.onloadeddata = () => ok(); v.onerror = () => bad(new Error('video')) })
      const t0 = Math.min(0.5, v.duration / 4)
      const span = Math.min(3, Math.max(0, v.duration - t0 - 0.05))
      const scale = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight))
      await measureFrames(async (i) => {
        await new Promise<void>((ok) => { v.onseeked = () => ok(); v.currentTime = t0 + (span * i) / Math.max(1, BURST - 1) })
        const f = document.createElement('canvas')
        f.width = Math.round(v.videoWidth * scale)
        f.height = Math.round(v.videoHeight * scale)
        f.getContext('2d')?.drawImage(v, 0, 0, f.width, f.height)
        return f
      }, BURST, false)
    } catch {
      fail('cam.error.load')
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  // a figure that does not go with the height comes from a bad picture: it is not offered.
  // The legs decide: when they are off, so is the rest.
  const fits = (k: 'inseam' | 'torso' | 'arm' | 'shoulderWidth', v: number) => v > 0 && checkProportion(k, v, heightMm).kind === 'ok'
  const raw = result?.m
  const m = raw && fits('inseam', raw.inseam) ? {
    ...raw,
    torso: fits('torso', raw.torso) ? raw.torso : 0,
    arm: fits('arm', raw.arm) ? raw.arm : 0,
    shoulderWidth: fits('shoulderWidth', raw.shoulderWidth) ? raw.shoulderWidth : 0,
  } : null
  return (
    <div className="camera">
      {phase === 'intro' && (
        <div className="cam-body">
          <ol className="cam-steps">
            <li>{t('cam.step1')}</li>
            <li>{t('cam.step2')}</li>
            <li>{t('cam.step3')}</li>
          </ol>
          <p className="tip">{t('rv.privacy')}</p>
          <ModelNote />
          <button className="primary" onClick={() => startCamera()}>{t('cam.start')}</button>
          <label className="secondary file-btn">
            {t('cam.upload')}
            <input type="file" accept="image/*,video/*" hidden onChange={(e) => fromFile(e.target.files?.[0])} />
          </label>
        </div>
      )}

      {(phase === 'camera' || phase === 'countdown' || phase === 'burst') && (
        <div className="cam-body">
          <div className="cam-view">
            <video ref={video} playsInline muted className={facing === 'user' ? 'mirror' : ''} />
            <div className="cam-guide" aria-hidden="true" />
            {phase === 'countdown' && <div className="cam-count">{count > 0 ? count : '•'}</div>}
            {phase === 'burst' && <div className="cam-count small">{t('cam.hold', { i: shotN, n: BURST })}</div>}
          </div>
          <p className="muted">{t('cam.hint')}</p>
          <ModelNote />
          {phase !== 'burst' && <div className="actions-inline">
            {phase === 'camera' ? (
              <button className="primary" disabled={!ready} onClick={countdown}>{t('cam.timer')}</button>
            ) : null}
            <button className="secondary" disabled={!ready} onClick={takePhoto}>{t('cam.now')}</button>
            <button
              className="secondary"
              onClick={() => {
                const next = facing === 'user' ? 'environment' : 'user'
                setFacing(next)
                void startCamera(next)
              }}
            >
              {t('cam.flip')}
            </button>
          </div>}
        </div>
      )}

      <canvas ref={shot} className={phase === 'result' ? 'cam-shot' : 'cam-shot hidden'} />

      {phase === 'working' && (ready ? <p className="muted center">{t('cam.working')}</p> : <ModelNote />)}

      {phase === 'result' && result && (
        <div className="cam-body">
          {result.problems.map((p) => (
            <p className="warning" key={p}>{t(`cam.problem.${p}` as Key)}</p>
          ))}
          {m ? (
            <div className="rows">
              <div className="row"><span className="k">{t('f.inseam')}</span><span className="v">{u.len(m.inseam)}</span></div>
              <div className="row"><span className="k">{t('f.torso')}</span><span className="v">{m.torso > 0 ? u.len(m.torso) : '—'}</span></div>
              <div className="row"><span className="k">{t('f.arm')}</span><span className="v">{m.arm > 0 ? u.len(m.arm) : '—'}</span></div>
              <div className="row"><span className="k">{t('f.shoulderWidth')}</span><span className="v">{m.shoulderWidth > 0 ? u.len(m.shoulderWidth) : '—'}</span></div>
            </div>
          ) : (
            <p className="tip">{t(raw ? 'cam.problem.odd' : 'cam.problem.retry')}</p>
          )}
          {m && <p className="muted">{result.used > 1 ? t('cam.frames', { n: result.used }) + ' ' : ''}{t('cam.estimate')}</p>}
          <div className="actions-inline">
            {m && (
              <button className="primary" onClick={() => onApply(m)}>{t('cam.use')}</button>
            )}
            <button className="secondary" onClick={() => { setResult(null); setPhase('intro') }}>{t('cam.retake')}</button>
          </div>
        </div>
      )}

      {phase === 'error' && (
        <div className="cam-body">
          <p className="warning">{err ? t(err) : ''}</p>
          <label className="secondary file-btn">
            {t('cam.upload')}
            <input type="file" accept="image/*,video/*" hidden onChange={(e) => fromFile(e.target.files?.[0])} />
          </label>
          <button className="secondary" onClick={() => setPhase('intro')}>{t('cam.retake')}</button>
        </div>
      )}
    </div>
  )
}

function drawSkeleton(c: HTMLCanvasElement, pts: { x: number; y: number; visibility?: number }[]) {
  const g = c.getContext('2d')
  if (!g) return
  g.lineWidth = Math.max(3, c.width / 200)
  g.strokeStyle = '#ff6a2b'
  g.fillStyle = '#ffffff'
  for (const [a, b] of BONES) {
    if ((pts[a]?.visibility ?? 1) < 0.5 || (pts[b]?.visibility ?? 1) < 0.5) continue
    g.beginPath()
    g.moveTo(pts[a].x * c.width, pts[a].y * c.height)
    g.lineTo(pts[b].x * c.width, pts[b].y * c.height)
    g.stroke()
  }
  for (const i of [LM.nose, LM.lShoulder, LM.rShoulder, LM.lHip, LM.rHip, LM.lHeel, LM.rHeel]) {
    g.beginPath()
    g.arc(pts[i].x * c.width, pts[i].y * c.height, g.lineWidth * 1.4, 0, Math.PI * 2)
    g.fill()
  }
}
