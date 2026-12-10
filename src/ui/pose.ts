// Shared loader for the in-browser pose model (MediaPipe). Photos never leave the device.
export type Landmarker = {
  detect: (img: HTMLCanvasElement) => { landmarks: { x: number; y: number; visibility?: number }[][] }
  close: () => void
}
let landmarkerPromise: Promise<Landmarker> | null = null

export function loadLandmarker(): Promise<Landmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await import('@mediapipe/tasks-vision')
      const base = new URL(import.meta.env.BASE_URL, location.href).href
      const fileset = await vision.FilesetResolver.forVisionTasks(`${base}mediapipe`)
      const make = (delegate: 'GPU' | 'CPU') =>
        vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: `${base}models/pose_landmarker_full.task`, delegate },
          runningMode: 'IMAGE',
          numPoses: 1,
        })
      try {
        return (await make('GPU')) as unknown as Landmarker
      } catch {
        return (await make('CPU')) as unknown as Landmarker
      }
    })().catch((e) => {
      landmarkerPromise = null
      throw e
    })
  }
  return landmarkerPromise
}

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
