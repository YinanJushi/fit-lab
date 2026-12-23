// The cover's rider as material for the 3D cover: the photo, where it is dark and how far from an edge, its white lines.
import * as THREE from 'three'

export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export const seg = (a: number, b: number, x: number) => clamp((x - a) / (b - a))
export const outExpo = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x))
export const inOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
export const mix = THREE.MathUtils.lerp

/** The rider photo is 7.4 × 7 units, its centre at 0,0. */
export const W = 7.4, H = 7
/** a point of the original photo, in these units */
export const at = (x: number, y: number) => new THREE.Vector3((x - 440) / 100 - W / 2, H / 2 - (y - 345) / 100, 0)

export interface Rider { tex: THREE.Texture; w: number; h: number; ink: Float32Array; depth: Float32Array }
/** The photo as a texture, plus on a coarse grid how dark it is and how far each point is from an edge. */
export async function loadRider(): Promise<Rider> {
  const im = new Image()
  await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = `${import.meta.env.BASE_URL}rider.webp` })
  const w = 740, h = 700, c = document.createElement('canvas')
  c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(im, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h).data
  const ink = new Float32Array(w * h), depth = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765
    ink[i] = (d[i * 4 + 3] / 255) * (1 - l * 0.75)
    depth[i] = ink[i] > 0.6 ? 1e4 : 0
  }
  const pass = (from: number, to: number, s: number) => {
    for (let i = from; i !== to; i += s) {
      if (!depth[i]) continue
      const x = i % w
      const n = (j: number, c2: number) => { if (j >= 0 && j < w * h) depth[i] = Math.min(depth[i], depth[j] + c2) }
      if (x > 0 && x < w - 1) { n(i - s, 1); n(i - s * w, 1); n(i - s * (w + 1), 1.41); n(i - s * (w - 1), 1.41) } else depth[i] = 1
    }
  }
  pass(0, w * h, 1); pass(w * h - 1, -1, -1)
  const tex = new THREE.Texture(im)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return { tex, w, h, ink, depth }
}

/** White joint lines that draw themselves: `draw(0..1)`. */
export function joints() {
  const group = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true })
  const J = { hip: at(690, 555), sho: at(872, 455), elb: at(922, 580), han: at(1005, 645), kne: at(757, 690), ank: at(725, 885) }
  const bones: [THREE.Vector3, THREE.Vector3, number][] = [[J.hip, J.sho, 0], [J.sho, J.elb, 0.25], [J.elb, J.han, 0.4], [J.hip, J.kne, 0.1], [J.kne, J.ank, 0.35]]
  const bars = bones.map(([a, b, t0]) => {
    const l = a.distanceTo(b), m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.058).translate(0.5, 0, 0), mat)
    m.position.copy(a); m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x)
    group.add(m)
    return { m, l, t0 }
  })
  const dots = [[J.hip, 0], [J.sho, 0.2], [J.han, 0.6], [J.kne, 0.3], [J.ank, 0.6]].map(([p, t0]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.115, 32), mat)
    m.position.copy(p as THREE.Vector3); group.add(m)
    return { m, t0: t0 as number }
  })
  group.renderOrder = 20
  group.traverse((o) => { o.renderOrder = 20 })
  return {
    group,
    draw(x: number, fade = 1) {
      mat.opacity = fade
      group.visible = x > 0 && fade > 0.01
      for (const b of bars) b.m.scale.x = Math.max(1e-4, outExpo(seg(b.t0, b.t0 + 0.55, x)) * b.l)
      for (const d of dots) { const k = seg(d.t0, d.t0 + 0.3, x); d.m.scale.setScalar(Math.max(1e-4, k === 0 ? 0 : outExpo(k) * (1 + 0.7 * (1 - k)))) }
    },
  }
}

export const DIST = 16
export const FOV = 32

export const CLEAR = `uniform vec4 box; uniform float soft;
  float offWords(){ vec2 d = max(box.xy - gl_FragCoord.xy, gl_FragCoord.xy - box.zw); return smoothstep(-soft, soft, max(d.x, d.y)); }`
export const wordsUniforms = () => ({ box: { value: new THREE.Vector4(-9, -9, -8, -8) }, soft: { value: 1 } })
