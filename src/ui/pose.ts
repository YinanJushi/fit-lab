// Shared loader for the in-browser pose model (MediaPipe). Photos never leave the device.
import { useSyncExternalStore } from 'react'
import { fusePasses, pickSide, type Lm, type SidePoints } from '../engine/photoCheck'
export type Landmarker = {
  detect: (img: HTMLCanvasElement) => { landmarks: { x: number; y: number; visibility?: number }[][] }
  close: () => void
}
let landmarkerPromise: Promise<Landmarker> | null = null

// ---- the model and its runtime: about 24 MB, fetched the first time only (sw.js keeps them) ----

/** What a first visit downloads, MB: the model, the runtime and its loader (public/models, public/mediapipe). */
export const MODEL_MB = 24
type Got = { fileset: { wasmLoaderPath: string; wasmBinaryPath: string }; model: Uint8Array }
let got: Promise<Got> | null = null
/** null: not asked for yet; 0–1: on its way; 1: here. */
let share: number | null = null
const ears = new Set<() => void>()
const tell = (n: number | null) => { share = n; ears.forEach((f) => f()) }
export const useModelShare = (): number | null => useSyncExternalStore((f) => { ears.add(f); return () => { ears.delete(f) } }, () => share)

async function pull(url: string, on: (bytes: number) => void): Promise<Blob> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`${res.status} ${url}`)
  const parts: Uint8Array<ArrayBuffer>[] = [], from = res.body.getReader()
  for (;;) {
    const { done, value } = await from.read()
    if (done) return new Blob(parts, { type: url.endsWith('.wasm') ? 'application/wasm' : '' })
    parts.push(value)
    on(value.length)
  }
}

/** The runtime reports its own use (which task, how fast) to Google and has no switch for it. The page says nothing
 *  is sent, so that one address is answered here and never called. */
let hushed = false
function hush() {
  if (hushed) return
  hushed = true
  const real = window.fetch.bind(window)
  window.fetch = (what, init) => {
    const to = typeof what === 'string' ? what : what instanceof URL ? what.href : what.url
    return to.startsWith('https://odml.pa.googleapis.com/') ? Promise.resolve(new Response(null, { status: 200 })) : real(what, init)
  }
}
const vision = () => { hush(); return import('@mediapipe/tasks-vision') }
function files(): Promise<Got> {
  got ??= (async () => {
    const base = new URL(import.meta.env.BASE_URL, location.href).href
    tell(0)
    const fileset = await (await vision()).FilesetResolver.forVisionTasks(`${base}mediapipe`)
    let bytes = 0
    const on = (n: number) => { bytes += n; const s = Math.min(0.99, bytes / (MODEL_MB * 1e6)); if (s - (share ?? 0) >= 0.01) tell(s) }
    const [wasm, model] = await Promise.all([pull(fileset.wasmBinaryPath, on), pull(`${base}models/pose_landmarker_full.task`, on)])
    const buffer = new Uint8Array(await model.arrayBuffer())
    tell(1)
    return { fileset: { ...fileset, wasmBinaryPath: URL.createObjectURL(wasm) }, model: buffer }
  })().catch((e) => { got = null; tell(null); throw e })
  return got
}

async function make(runningMode: 'IMAGE' | 'VIDEO'): Promise<unknown> {
  const { fileset, model } = await files(), { PoseLandmarker } = await vision()
  const on = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: model, delegate }, runningMode, numPoses: 1 })
  try { return await on('GPU') } catch { return on('CPU') }
}

export function loadLandmarker(): Promise<Landmarker> {
  landmarkerPromise ??= (make('IMAGE') as Promise<Landmarker>).catch((e) => { landmarkerPromise = null; throw e })
  return landmarkerPromise
}

export type VideoLandmarker = {
  detectForVideo: (img: HTMLCanvasElement, timestampMs: number) => { landmarks: { x: number; y: number; visibility?: number }[][] }
  close: () => void
}

/** A separate pose model in video mode: it follows the rider from frame to frame, which steadies
 *  the joints. One clip at a time; call close() when done so the next clip starts fresh. */
export const loadVideoLandmarker = () => make('VIDEO') as Promise<VideoLandmarker>

/** Draws an image file onto a canvas, scaled so the long side is at most `max` px. */
export function fileToCanvas(file: File, c: HTMLCanvasElement, max = 1600): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
      c.width = Math.round(img.naturalWidth * scale)
      c.height = Math.round(img.naturalHeight * scale)
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve()
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('image'))
    }
    img.src = url
  })
}

// ---- careful measurement of one photo ----

export interface Detection {
  points: SidePoints
  /** how far the angle readings of the runs disagreed, ° (Infinity with only one run) */
  spread: number
  /** horizontal gap between the left and right shoulders/hips, px: 0 when seen square from the side */
  farGap: number
  /** weakest confidence among the joints we use */
  minVisibility: number
  /** rider's height in the photo as a share of the photo's height */
  riderHeightShare: number
  runs: number
}

const USED = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]

function copy(src: HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number, mirror = false, scale = 1): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.round(sw * scale)
  c.height = Math.round(sh * scale)
  const g = c.getContext('2d')!
  if (mirror) {
    g.translate(c.width, 0)
    g.scale(-1, 1)
  }
  g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height)
  return c
}

/**
 * Runs the pose model three times on one photo: as is, mirrored, and cropped close around the
 * rider. Joints are mapped back to the original photo and averaged. Returns null when the rider's
 * joints cannot be found.
 */
export async function detectCarefully(photo: HTMLCanvasElement): Promise<Detection | null> {
  const lm = await loadLandmarker()
  const W = photo.width
  const H = photo.height
  const first = lm.detect(photo).landmarks[0] as Lm[] | undefined
  if (!first) return null
  const base = pickSide(first, W, H)
  if (!base) return null
  const passes: SidePoints[] = [base]

  // mirrored: the model sees a different picture of the same pose
  const m = lm.detect(copy(photo, 0, 0, W, H, true)).landmarks[0] as Lm[] | undefined
  const mp = m && pickSide(m, W, H)
  if (mp) passes.push(mapPoints(mp, (p) => ({ x: W - p.x, y: p.y })))

  // cropped around the rider with a margin, so the rider fills the frame
  const xs = first.map((p) => p.x * W)
  const ys = first.map((p) => p.y * H)
  const x0 = Math.max(0, Math.min(...xs))
  const x1 = Math.min(W, Math.max(...xs))
  const y0 = Math.max(0, Math.min(...ys))
  const y1 = Math.min(H, Math.max(...ys))
  const pad = 0.18 * Math.max(x1 - x0, y1 - y0)
  const cx0 = Math.max(0, x0 - pad)
  const cy0 = Math.max(0, y0 - pad)
  const cw = Math.min(W, x1 + pad) - cx0
  const ch = Math.min(H, y1 + pad) - cy0
  if (cw > 40 && ch > 40 && (cw < W * 0.9 || ch < H * 0.9)) {
    const big = copy(photo, cx0, cy0, cw, ch, false, Math.min(2, Math.max(1, 1280 / Math.max(cw, ch))))
    const c = lm.detect(big).landmarks[0] as Lm[] | undefined
    const cp = c && pickSide(c, big.width, big.height)
    if (cp) passes.push(mapPoints(cp, (p) => ({ x: cx0 + p.x / (big.width / cw), y: cy0 + p.y / (big.height / ch) })))
  }

  const fused = fusePasses(passes)
  if (!fused) return null
  const farGap = Math.max(Math.abs(first[11].x - first[12].x), Math.abs(first[23].x - first[24].x)) * W
  // the near side is the more visible one; its weakest needed joint
  const nearLeft = [11, 13, 15, 23, 25, 27].reduce((s, i) => s + (first[i].visibility ?? 0), 0) >=
    [12, 14, 16, 24, 26, 28].reduce((s, i) => s + (first[i].visibility ?? 0), 0)
  const minVisibility = Math.min(...USED.filter((i) => (i % 2 === 1) === nearLeft).map((i) => first[i].visibility ?? 1))
  return { points: fused.points, spread: fused.spread, farGap, minVisibility, riderHeightShare: (y1 - y0) / H, runs: passes.length }
}

function mapPoints(p: SidePoints, f: (q: { x: number; y: number }) => { x: number; y: number }): SidePoints {
  return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, f(v)])) as SidePoints
}
