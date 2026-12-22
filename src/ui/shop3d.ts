// The 3D workshop behind the owner's result: one bike, one adjustment at a time.
// shop.pack is made by scripts/shop/build.mjs: real geometry with its soft light already worked out.
// Bike: "Road Bike" by Tanya Andreeva, CC BY 4.0, changed.
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { buildDrivetrain } from './drivetrain3d'
import packUrl from './shop.pack?url'
import type { Rig, ShopLook, ShopView } from './shopLook'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => x * x * (3 - 2 * x)
const step = (a: number, b: number, x: number) => smooth(clamp((x - a) / (b - a)))
const rad = (d: number) => (d * Math.PI) / 180
const mix = THREE.MathUtils.lerp

/** The bike in the file: steering axis and, in degrees and mm, what it stands at. */
const HTA = 73
const RIG_KEYS = ['saddle', 'stem', 'angle', 'spacers'] as const
const mixRig = (a: Rig, b: Rig, t: number) => Object.fromEntries(RIG_KEYS.map((k) => [k, mix(a[k], b[k], t)])) as unknown as Rig

type Range = [number, number]
interface Head {
  meshes: { part: string; mat: string; v: number; i: number; r: number; pos: Range; nor: Range; col?: Range; idx: Range }[]
  lights: { c: number[]; w: number; h: number; n: number[]; e: number; tube?: boolean }[]
  model: { scale: number; bb: number[]; hubR: number[]; hubF: number[] }
}

let pack: Promise<ArrayBuffer> | null = null
/** Fetches and unpacks the model once; a failed try can be repeated. */
export function preload(): Promise<ArrayBuffer> {
  pack ??= (async () => {
    const res = await fetch(packUrl)
    if (!res.ok || !res.body) throw new Error(`shop.pack ${res.status}`)
    return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  })()
  pack.catch(() => { pack = null })
  return pack
}

/** a fine, quiet concrete grain, drawn once */
function concrete(soft: number) {
  const n = 512, c = document.createElement('canvas')
  c.width = c.height = n
  const x = c.getContext('2d')!
  x.fillStyle = '#e4e4e4'
  x.fillRect(0, 0, n, n)
  let seed = 7
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 260; i++) {
    const s = 20 + r() * 90, px = r() * n, py = r() * n, dark = r() < 0.5
    for (const [ox, oy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
      const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, s)
      g.addColorStop(0, dark ? `rgba(120,118,114,${0.09 * soft})` : `rgba(255,255,255,${0.12 * soft})`)
      g.addColorStop(1, 'rgba(128,128,128,0)')
      x.fillStyle = g
      x.fillRect(px + ox - s, py + oy - s, s * 2, s * 2)
    }
  }
  for (let i = 0; i < 2600 * soft; i++) { x.fillStyle = r() < 0.6 ? 'rgba(70,70,70,.12)' : 'rgba(255,255,255,.16)'; x.fillRect(r() * n, r() * n, 1 + r() * 1.4, 1 + r() * 1.4) }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

const SHOP: Record<string, number> = {
  floor: 0xbcbbb8, wall: 0xd4d3d1, ceil: 0xd9d9d7, white: 0xdedddb, white2: 0xe1e1e0, grey: 0x949494, ink: 0x2b2b2c, rubber: 0x252525, orange: 0xf5722f, wood: 0xbcb6ae, steel: 0xbcbcbc, screen: 0xff6a2b,
}
const std = (color: number, roughness: number, metalness = 0, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, metalness, vertexColors: true, ...extra })
const BIKE: Record<string, () => THREE.MeshPhysicalMaterial> = {
  paint: () => std(0xff6204, 0.3, 0.05, { clearcoat: 1, clearcoatRoughness: 0.06 }),
  trim: () => std(0xff6204, 0.3, 0.05, { clearcoat: 1, clearcoatRoughness: 0.06 }),
  carbon: () => std(0x1b1b1c, 0.36, 0.1, { clearcoat: 0.6, clearcoatRoughness: 0.25 }),
  rubber: () => std(0x242424, 0.62),
  plastic: () => std(0x222222, 0.6),
  saddle: () => std(0x262626, 0.48),
  tyre: () => std(0x1a1a1a, 0.86),
  wall: () => std(0x1c1c1c, 0.8),
  alloy: () => std(0x9b9b9b, 0.32, 1),
  steel: () => std(0xc9c9c9, 0.26, 1),
}

export interface Shop { show(look: ShopLook): void; dispose(): void }

/** Builds the workshop inside `host`. Rejects when the device has no WebGL or the model cannot be loaded. */
export async function openShop(host: HTMLElement, svg: SVGSVGElement, first: () => ShopLook, gone: () => boolean, onLost: () => void): Promise<Shop | null> {
  const [buf] = await Promise.all([preload(), MeshoptDecoder.ready])
  if (gone()) return null
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  canvas.addEventListener('webglcontextlost', onLost)
  const stop = () => { canvas.removeEventListener('webglcontextlost', onLost); renderer.dispose(); renderer.forceContextLoss(); canvas.remove() }
  try {
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.6
    host.prepend(canvas)
    return build(renderer, buf, host, svg, first(), stop)
  } catch (e) {
    stop()
    throw e
  }
}

function build(renderer: THREE.WebGLRenderer, buf: ArrayBuffer, host: HTMLElement, svg: SVGSVGElement, first: ShopLook, stop: () => void): Shop {
  const size0 = new DataView(buf).getUint32(0, true)
  const head: Head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size0)))
  const bytes = (r: Range) => new Uint8Array(buf, 4 + size0 + r[0], r[1])
  const S = head.model.scale
  const bb = new THREE.Vector3(head.model.bb[0], head.model.bb[1], 0)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xc9c8c5)
  const shop = new THREE.Group(), bike = new THREE.Group(), stand = new THREE.Group()
  const parts: Record<string, THREE.Group> = {}
  const morphs: Record<string, THREE.Mesh[]> = { stem: [], cable: [] }
  // how far each point of the stem and cables follows the bar when the stem length changes
  // (one target for forwards, one for upwards, a millimetre each)
  const follow = (part: string, x: number, y: number) => part === 'stem' ? step(0.7, 0.86, x) : x > 0.9 ? step(1.8, 2.05, y) : step(0.62, 0.88, x)

  for (const m of head.meshes) {
    const vtx = <T>(r: Range, stride: number, make: (b: ArrayBuffer) => T) => { const o = new Uint8Array(m.v * stride); MeshoptDecoder.decodeVertexBuffer(o, m.v, stride, bytes(r)); return make(o.buffer) }
    const p = vtx(m.pos, 8, (b) => new Int16Array(b)), n = vtx(m.nor, 4, (b) => new Int8Array(b))
    const idx = new Uint8Array(m.i * 4)
    MeshoptDecoder.decodeIndexBuffer(idx, m.i, 4, bytes(m.idx))
    const pos = new Float32Array(m.v * 3), nor = new Float32Array(m.v * 3), col = new Float32Array(m.v * 3)
    const light = m.col && vtx(m.col, 8, (b) => new Uint16Array(b))
    for (let i = 0; i < m.v; i++) for (let c = 0; c < 3; c++) {
      pos[i * 3 + c] = (p[i * 4 + c] / 32767) * m.r
      nor[i * 3 + c] = n[i * 4 + c] / 127
      col[i * 3 + c] = light ? (light[i * 4 + c] / 65520) ** 2 * 4 : 0.25 + 0.75 * (n[i * 4 + 3] / 127)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx.buffer), 1))
    if (m.part === 'shop' || m.part === 'stand') {
      let mat: THREE.Material
      if (m.mat === 'steel') mat = std(0xd2d2d2, 0.34, 0.9)
      else if (m.mat === 'screen') mat = new THREE.MeshBasicMaterial({ color: 0xff6a2b })
      else {
        const b = new THREE.MeshBasicMaterial({ color: SHOP[m.mat] ?? 0x888888, vertexColors: true })
        if (m.mat === 'floor' || m.mat === 'wall') {
          const uv = new Float32Array(m.v * 2)
          for (let i = 0; i < m.v; i++) { uv[i * 2] = pos[i * 3] / 1.7 + pos[i * 3 + 2] * (m.mat === 'wall' ? 1 : 0); uv[i * 2 + 1] = (m.mat === 'floor' ? pos[i * 3 + 2] : pos[i * 3 + 1]) / 1.7 }
          g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
          b.map = concrete(m.mat === 'floor' ? 1 : 0.35)
        }
        mat = b
      }
      ;(m.part === 'shop' ? shop : stand).add(new THREE.Mesh(g, mat))
      continue
    }
    const mat = (BIKE[m.mat] ?? BIKE.carbon)()
    const mesh = new THREE.Mesh(g, mat)
    if (m.part === 'stem' || m.part === 'cable') {
      const dx = new Float32Array(m.v * 3), dy = new Float32Array(m.v * 3)
      for (let i = 0; i < m.v; i++) dx[i * 3] = dy[i * 3 + 1] = follow(m.part, pos[i * 3] / S, pos[i * 3 + 1] / S) * 0.001
      g.morphAttributes.position = [new THREE.BufferAttribute(dx, 3), new THREE.BufferAttribute(dy, 3)]
      g.morphTargetsRelative = true
      mesh.updateMorphTargets()
      morphs[m.part].push(mesh)
    }
    if (!parts[m.part]) bike.add((parts[m.part] = new THREE.Group()))
    parts[m.part].add(mesh)
  }

  // gears, chain and derailleurs, built for this frame
  const hub = { x: (head.model.hubR[0] - bb.x) * 1000, y: (head.model.hubR[1] - bb.y) * 1000 }
  const plain = (c: number, r: number, m: number) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide })
  const drive = buildDrivetrain(hub, 73, { steel: plain(0xbdbdbd, 0.3, 1), alloy: plain(0x3b3b3b, 0.35, 0.8), dark: plain(0x1e1e1e, 0.5, 0.3), chain: plain(0x8f8f8f, 0.35, 0.95) })
  drive.update(-20)
  drive.group.position.copy(bb)
  bike.add(drive.group)

  const glow = new THREE.Group()
  for (const l of head.lights) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(l.w, l.h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(l.tube ? 9 : 4.2), side: THREE.DoubleSide }))
    q.position.fromArray(l.c)
    q.lookAt(q.position.clone().add(new THREE.Vector3().fromArray(l.n)))
    glow.add(q)
  }
  scene.add(shop, glow)
  // the bike's reflections are the workshop itself, seen from where the bike stands
  const pm = new THREE.PMREMGenerator(renderer)
  const env = pm.fromScene(scene, 0, 0.05, 30, { size: 256, position: new THREE.Vector3(0, 0.75, 0.25) })
  scene.environment = env.texture
  pm.dispose()
  glow.children[glow.children.length - 1].visible = false // the doorway is behind the camera
  scene.add(bike, stand)
  const key = new THREE.DirectionalLight(0xffffff, 1.5)
  key.position.set(-1.6, 2.6, 2.6)
  scene.add(key)

  // ---- the workshop goes soft in close-ups, like a photo: drawn first, blurred, then the bike on top ----
  const back = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  const lens = new THREE.ShaderMaterial({
    uniforms: { t: { value: back.texture }, px: { value: new THREE.Vector2() }, r: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float r;
      void main(){
        vec3 c = textureLod(t, u, 0.0).rgb;
        if (r > 0.6) {
          float lod = log2(max(1.0, r * 0.32)); c = vec3(0.0);
          for (int i = 0; i < 32; i++) { float k = float(i) + 0.5, a = k * 2.399963; c += textureLod(t, u + sqrt(k / 32.0) * r * px * vec2(cos(a), sin(a)), lod).rgb; }
          c /= 32.0;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  })
  const screen = new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens))
  const flat = new THREE.Camera()
  const paper = scene.background
  function shoot(blur: number) {
    shop.visible = glow.visible = true
    bike.visible = stand.visible = false
    scene.background = paper
    renderer.setRenderTarget(back)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    lens.uniforms.r.value = blur * back.height
    renderer.autoClear = true
    renderer.render(screen, flat)
    shop.visible = glow.visible = false
    bike.visible = stand.visible = true
    scene.background = null
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(scene, camera)
  }

  // ---- where things are, in metres ----
  const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z)
  const seatDir = V(-0.473, 1.538).normalize()
  const seatTop = V(-0.72 * S, 2.35 * S)
  const seatIs = seatTop.distanceTo(bb) * 1000
  const seatAt = (h: number) => seatTop.clone().addScaledVector(seatDir, (h - seatIs) / 1000)
  const steerDir = V(-Math.cos(rad(HTA)), Math.sin(rad(HTA)))
  const steer = V(0.667 * S, 2.0 * S), clampAt = V(0.9075 * S, 2.056 * S)
  /** a stem's angle is counted from the square of the steering axis */
  const barAt = (r: Rig) => {
    const a = rad(r.angle + 90 - HTA)
    return steer.clone().addScaledVector(steerDir, r.spacers / 1000).add(V(Math.cos(a), Math.sin(a)).multiplyScalar(r.stem / 1000))
  }

  // spacers under the stem: rings of 5 mm, the top one cut to what is left
  const RING = 5
  const silver = plain(0xb4b4b4, 0.32, 0.9), added = plain(0xff6204, 0.4, 0.1)
  const rings = Array.from({ length: 8 }, () => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0172, 0.0172, 0.001, 40), silver)
    ring.quaternion.setFromUnitVectors(V(0, 1), steerDir)
    bike.add(ring)
    return ring
  })
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.0163, 0.0163, 0.001, 32), plain(0x0c0c0c, 0.6, 0.2))
  core.quaternion.copy(rings[0].quaternion)
  bike.add(core)
  const ringFoot = steer.clone().addScaledVector(steerDir, -0.0155)

  /** `had`: spacers beyond this height are the ones just added */
  function setRig(r: Rig, had: number) {
    parts.saddle.position.copy(seatAt(r.saddle)).sub(seatTop)
    const lift = steerDir.clone().multiplyScalar(r.spacers / 1000)
    const move = barAt(r).sub(clampAt)
    parts.bar.position.copy(move)
    parts.stem.position.copy(lift)
    const own = move.clone().sub(lift)
    for (const [list, d] of [[morphs.stem, own], [morphs.cable, move]] as const) for (const m of list) {
      m.morphTargetInfluences![0] = d.x * 1000
      m.morphTargetInfluences![1] = d.y * 1000
    }
    rings.forEach((ring, i) => {
      const h = Math.min(RING, r.spacers - i * RING)
      ring.visible = h > 0.3
      ring.material = (i + 1) * RING > had + 0.1 ? added : silver
      ring.scale.y = Math.max(h - 0.5, 0.1)
      ring.position.copy(ringFoot).addScaledVector(steerDir, (i * RING + h / 2) / 1000)
    })
    core.visible = r.spacers > 0.3
    core.scale.y = Math.max(r.spacers, 0.1)
    core.position.copy(ringFoot).addScaledVector(steerDir, r.spacers / 2000)
  }

  // ---- camera places: what to look at, from where, how many metres must fit, how soft the room is ----
  interface Eye { at: THREE.Vector3; turn: number; lift: number; w: number; h: number; blur: number }
  function eyeFor(view: ShopView, r: Rig): Eye {
    const seat = seatAt(r.saddle)
    if (view === 'whole') return { at: V(0.02, 0.62), turn: 24, lift: 7, w: 1.86, h: 1.3, blur: 0.001 }
    if (view === 'side') return { at: V(0.02, 0.6), turn: 0, lift: 3, w: 1.9, h: 1.25, blur: 0.001 }
    if (view === 'height') return { at: seat.clone().lerp(bb, 0.48), turn: 8, lift: 4, w: 0.8, h: 1.02, blur: 0.007 }
    if (view === 'seat') return { at: V(seat.x + 0.02, seat.y - 0.05), turn: 34, lift: 7, w: 0.4, h: 0.32, blur: 0.016 }
    if (view === 'spacers') { const s = ringFoot.clone().addScaledVector(steerDir, r.spacers / 2000); return { at: V(s.x + 0.035, s.y + 0.012), turn: -24, lift: 9, w: 0.27, h: 0.2, blur: 0.016 } }
    const bar = barAt(r)
    return { at: V((steer.x + bar.x) / 2 + 0.035, (steer.y + bar.y) / 2), turn: -26, lift: 30, w: 0.42, h: 0.36, blur: 0.016 }
  }
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40)
  const size = { w: 1, h: 1 }
  const TAN = 2 * Math.tan(rad(camera.fov / 2))
  const distOf = (e: Eye) => Math.max(e.w / camera.aspect, e.h) / TAN
  /** the camera on its way from one place to another */
  function between(a: Eye, b: Eye, t: number): Eye & { d: number } {
    // step back a little between two close-ups, so the eye sees where it is going
    const away = a.at.distanceTo(b.at) > 0.25 && a.w < 1 && b.w < 1 ? 1 + 0.75 * Math.sin(Math.PI * t) : 1
    const d = Math.exp(mix(Math.log(distOf(a)), Math.log(distOf(b)), t)) * away
    return { at: a.at.clone().lerp(b.at, t), turn: mix(a.turn, b.turn, t), lift: mix(a.lift, b.lift, t), blur: mix(a.blur, b.blur, t), d, w: d * TAN * camera.aspect, h: d * TAN }
  }

  // ---- marks: dotted where the part was, solid where it is now ----
  const px = (p: THREE.Vector3) => { const q = p.clone().project(camera); return `${(((q.x + 1) / 2) * size.w).toFixed(1)} ${(((1 - q.y) / 2) * size.h).toFixed(1)}` }
  const line = (a: THREE.Vector3, b: THREE.Vector3) => `M${px(a)}L${px(b)}`
  const path = (cls: string) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('class', cls); svg.append(p); return p }
  const [halo, wasPath, nowPath] = ['halo', 'was', 'now'].map(path)
  function marks(view: ShopView, from: Rig, rig: Rig, moved: number) {
    let was = '', now = ''
    if (view === 'seat') {
      const at = (h: number) => { const s = seatAt(h); return line(V(s.x - 0.175, s.y, 0.03), V(s.x - 0.135, s.y, 0.03)) + line(V(s.x + 0.155, s.y, 0.03), V(s.x + 0.2, s.y, 0.03)) }
      was = at(from.saddle)
      now = moved > 0.02 ? at(rig.saddle) : ''
    } else if (view === 'height') {
      const top = seatAt(rig.saddle), a = V(bb.x, bb.y, 0.1), b = V(top.x, top.y, 0.1)
      now = line(a, b) + line(V(a.x - 0.03, a.y, 0.1), V(a.x + 0.03, a.y, 0.1)) + line(V(b.x - 0.05, b.y, 0.1), V(b.x + 0.05, b.y, 0.1))
    } else if (view === 'spacers') {
      const at = (h: number) => { const s = ringFoot.clone().addScaledVector(steerDir, h / 1000); return line(V(s.x - 0.05, s.y, 0.02), V(s.x - 0.026, s.y, 0.02)) }
      was = at(from.spacers)
      now = moved > 0.02 ? at(rig.spacers) : ''
    } else if (view === 'stem') {
      const up = 0.06
      const ends = (r: Rig) => { const a = steer.clone().addScaledVector(steerDir, r.spacers / 1000 + up), b = barAt(r).addScaledVector(steerDir, up); return [a, b] }
      const tick = (p: THREE.Vector3) => line(p.clone().addScaledVector(steerDir, -0.018), p.clone().addScaledVector(steerDir, 0.018))
      const [a0, b0] = ends(from), [a, b] = ends(rig)
      const tilted = from.angle !== rig.angle || from.spacers !== rig.spacers
      was = tick(b0) + (tilted ? line(a0, b0) : '')
      now = tick(a) + tick(b) + line(a, b)
    }
    halo.setAttribute('d', was + now)
    wasPath.setAttribute('d', was)
    nowPath.setAttribute('d', now)
  }

  // ---- time: the camera goes first, then the part moves ----
  const CAM = 1100, MOVE_AT = 950, MOVE = 750
  let look = first
  let rig = look.from, rig0 = rig
  // the first picture is the whole bike, a little further round, so it is clear what is being looked at
  let eye: Eye = { ...eyeFor('whole', rig), turn: 34 }
  let eye0 = eye
  let time = 0, last = 0, raf = 0, dead = false
  const calm = matchMedia('(prefers-reduced-motion: reduce)')

  function draw() {
    const t = calm.matches ? Infinity : time
    const place = eyeFor(look.view, look.to)
    const cam = smooth(clamp(t / CAM)), moved = smooth(clamp((t - MOVE_AT) / MOVE))
    rig = moved > 0 ? mixRig(look.from, look.to, moved) : mixRig(rig0, look.from, smooth(clamp(t / 600)))
    const e = between(eye0, place, cam)
    eye = e
    setRig(rig, look.to.spacers > look.from.spacers ? look.from.spacers : Infinity)
    const turn = rad(e.turn), lift = rad(e.lift)
    camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(e.d).add(e.at)
    camera.lookAt(e.at)
    camera.updateMatrixWorld()
    shoot(e.blur)
    marks(look.view, look.from, rig, moved)
    svg.style.opacity = String(step(0.8, 1, cam))
    return t < MOVE_AT + MOVE
  }
  function tick(now: number) {
    // a frame's timestamp can be earlier than the moment that woke the loop
    time += Math.min(Math.max(now - last, 0), 50)
    last = now
    raf = !dead && draw() ? requestAnimationFrame(tick) : 0
  }
  function wake() { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(tick) } }

  function resize() {
    const w = (size.w = host.clientWidth || 1), h = (size.h = host.clientHeight || 1)
    const ratio = Math.min(devicePixelRatio || 1, 2)
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    back.setSize(Math.round(w * ratio), Math.round(h * ratio))
    lens.uniforms.px.value.set(1 / back.width, 1 / back.height)
    // the text panel's round top covers the lowest strip: compose the picture above it
    const cover = parseFloat(getComputedStyle(host).getPropertyValue('--cover')) || 0
    camera.setViewOffset(w, h - cover, 0, 0, w, h)
    draw() // at once: a resized canvas is blank until it is drawn
  }
  const seen = new ResizeObserver(resize)
  resize()
  seen.observe(host)
  wake()

  return {
    show(next: ShopLook) {
      look = next
      eye0 = eye
      rig0 = rig
      time = 0
      wake()
    },
    dispose() {
      dead = true
      cancelAnimationFrame(raf)
      seen.disconnect()
      const mats = new Set<THREE.Material>([lens])
      for (const root of [scene, screen]) root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        o.geometry.dispose()
        for (const m of [o.material].flat()) mats.add(m)
      })
      mats.forEach((m) => { (m as THREE.MeshBasicMaterial).map?.dispose(); m.dispose() })
      env.dispose()
      back.dispose()
      stop()
    },
  }
}
