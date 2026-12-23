// The 3D workshop behind every screen: one bike, and a camera that moves on with each step.
// The rider can take hold of the picture and look from anywhere.
// bike.pack and room.pack are made by scripts/shop/build.mjs: real geometry with its soft light already worked out.
// The bike is our own model (scripts/shop/bike.mjs).
import * as THREE from 'three'
import { buildDrivetrain } from './drivetrain3d'
import { makeRider } from './rider3d'
import { CRANK, footPitch, sit, type RiderBody } from './riderPose'
import { decode, open, preload, type Head } from './shopPack'
import type { Spot } from './cover3d'
import { splitCranks } from './shopCranks'
import { makeTools, type Bolt } from './shopTools'
import type { Rig, ShopLook, ShopTool, ShopView } from './shopLook'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => x * x * (3 - 2 * x)
const step = (a: number, b: number, x: number) => smooth(clamp((x - a) / (b - a)))
const rad = (d: number) => (d * Math.PI) / 180
const mix = THREE.MathUtils.lerp

const RIG_KEYS = ['saddle', 'stem', 'angle', 'spacers', 'tilt', 'hood', 'fore', 'ball'] as const
const mixRig = (a: Rig, b: Rig, t: number) => Object.fromEntries(RIG_KEYS.map((k) => [k, mix(a[k], b[k], t)])) as unknown as Rig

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
  carbon: () => std(0x1b1b1c, 0.36, 0.1, { clearcoat: 0.6, clearcoatRoughness: 0.25 }),
  rim: () => std(0x1c1c1d, 0.5, 0.1, { clearcoat: 0.4, clearcoatRoughness: 0.35 }),
  spoke: () => std(0x181818, 0.4, 0.4),
  rubber: () => std(0x242424, 0.62),
  plastic: () => std(0x222222, 0.6),
  saddle: () => std(0x262626, 0.48),
  name: () => std(0xffffff, 0.35, 0, { clearcoat: 1, clearcoatRoughness: 0.08, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  tyre: () => std(0x1a1a1a, 0.86),
  wall: () => std(0x1c1c1c, 0.8),
  alloy: () => std(0x9b9b9b, 0.32, 1),
  steel: () => std(0xc9c9c9, 0.26, 1),
}

/** what the hands are doing: nothing, loosening, moving the part, tightening */
export type Phase = 0 | 1 | 2 | 3

export interface Shop {
  /** null: another page covers the picture, so nothing needs drawing */
  show(look: ShopLook | null): void
  /** the camera starts where the cover left off, with the bike on the same spot */
  enter(s: Spot): void
  /** the slider between before (0) and after (1); null lets go of it */
  compare(t: number | null): void
  dispose(): void
  /** development only: the bike alone on white from the exact side, for the report's drawing (scripts/shop/side.html) */
  seek?(ms: number, crank?: number): void
  still?(w: number, h: number, rig: Rig): { url: string; pts: Record<string, [number, number]> }
}

/** Only fetches: nothing is unpacked yet. */
export const fetchShop = () => Promise.all([preload('bike'), preload('room')])

/** Builds the workshop inside `host`. Rejects when the device has no WebGL or the model cannot be loaded. */
export async function openShop(host: HTMLElement, svg: SVGSVGElement, first: () => ShopLook, gone: () => boolean, onLost: () => void, onPhase: (p: Phase) => void = () => {}): Promise<Shop | null> {
  const [bikeBuf, roomBuf] = await Promise.all([preload('bike'), preload('room')])
  // unpacked a few pieces at a time: something else may be moving on the screen
  const bike = open(bikeBuf), room = open(roomBuf), made: Made[] = []
  const head: Head = { ...bike, lights: room.lights, meshes: [...room.meshes, ...bike.meshes] }
  let since = performance.now()
  for (const m of head.meshes) {
    const { pos, geo } = decode(room.meshes.includes(m) ? roomBuf : bikeBuf, m)
    made.push({ m, pos, geo, cut: m.part === 'frame' ? splitCranks(pos, geo.index!.array, { x: head.model.bb[0], y: head.model.bb[1] }) : null })
    if (performance.now() - since > 7) { await new Promise((r) => setTimeout(r, 12)); since = performance.now() }
  }
  if (gone()) return null
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  canvas.addEventListener('webglcontextlost', onLost)
  const stop = () => { canvas.removeEventListener('webglcontextlost', onLost); renderer.dispose(); renderer.forceContextLoss(); canvas.remove() }
  try {
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.6
    host.prepend(canvas)
    return build(renderer, head, made, host, svg, first(), stop, onPhase)
  } catch (e) {
    stop()
    throw e
  }
}

interface Made { m: Head['meshes'][number]; pos: Float32Array; geo: THREE.BufferGeometry; cut: ReturnType<typeof splitCranks> }

function build(renderer: THREE.WebGLRenderer, head: Head, made: Made[], host: HTMLElement, svg: SVGSVGElement, first: ShopLook, stop: () => void, onPhase: (p: Phase) => void): Shop {
  const M = head.model
  const bb = new THREE.Vector3(M.bb[0], M.bb[1], 0)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xc9c8c5)
  const shop = new THREE.Group(), bike = new THREE.Group(), stand = new THREE.Group()
  const parts: Record<string, THREE.Group> = {}
  // what would stand between the camera and the bike from behind or above; it fades as the camera passes
  const near = { back: new THREE.Group(), top: new THREE.Group(), front: new THREE.Group() }
  shop.add(near.back, near.top, near.front)
  const stems: THREE.Mesh[] = []
  // each turns about its own middle: the bottom bracket, and the two pedal axles
  const cranks = new THREE.Group(), pedals = [new THREE.Group(), new THREE.Group()]
  bike.add(cranks, ...pedals)
  // how far each point of the stem follows the bar when the stem's length or angle changes
  // (one target for forwards, one for upwards, a millimetre each)
  const follow = (x: number) => clamp((x - M.steer[0]) / (M.clamp[0] - 0.024 - M.steer[0]))

  for (const { m, pos, geo: g, cut } of made) {
    const wing = near[m.part as keyof typeof near]
    if (wing || m.part === 'shop' || m.part === 'stand') {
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
      if (wing) mat.transparent = true
      ;(wing ?? (m.part === 'shop' ? shop : stand)).add(new THREE.Mesh(g, mat))
      continue
    }
    const mat = (BIKE[m.mat] ?? BIKE.carbon)()
    const mesh = new THREE.Mesh(g, mat)
    if (m.part === 'stem') {
      const dx = new Float32Array(m.v * 3), dy = new Float32Array(m.v * 3)
      for (let i = 0; i < m.v; i++) dx[i * 3] = dy[i * 3 + 1] = follow(pos[i * 3]) * 0.001
      g.morphAttributes.position = [new THREE.BufferAttribute(dx, 3), new THREE.BufferAttribute(dy, 3)]
      g.morphTargetsRelative = true
      mesh.updateMorphTargets()
      stems.push(mesh)
    }
    if (!parts[m.part]) bike.add((parts[m.part] = new THREE.Group()))
    parts[m.part].add(mesh)
    // the cranks and pedals were drawn with the frame; they turn, so they get groups of their own
    if (m.part === 'frame') {
      if (!cut) continue
      g.setIndex(new THREE.BufferAttribute(cut.rest, 1))
      for (const [to, list] of [[cranks, cut.crank], [pedals[0], cut.right], [pedals[1], cut.left]] as [THREE.Group, Uint32Array][]) {
        if (!list.length) continue
        const own = g.clone()
        own.setIndex(new THREE.BufferAttribute(list, 1))
        to.add(new THREE.Mesh(own, mat))
      }
    }
  }

  // gears, chain and derailleurs, built for this frame
  const hub = { x: (M.hubR[0] - bb.x) * 1000, y: (M.hubR[1] - bb.y) * 1000 }
  const plain = (c: number, r: number, m: number) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide })
  const drive = buildDrivetrain(hub, { steel: plain(0xbdbdbd, 0.3, 1), alloy: plain(0x3b3b3b, 0.35, 0.8), dark: plain(0x1e1e1e, 0.5, 0.3), chain: plain(0x8f8f8f, 0.35, 0.95) })
  drive.group.position.copy(bb)
  bike.add(drive.group)
  const hubR = new THREE.Vector3(M.hubR[0], M.hubR[1], 0), AXIS = new THREE.Vector3(0, 0, 1)
  /** turns whatever turns when the pedals do; 0 = right crank forward, as the model was drawn */
  function setCrank(deg: number, feet: boolean, level = 0) {
    const a = rad(deg), roll = drive.update(deg)
    cranks.quaternion.setFromAxisAngle(AXIS, a)
    cranks.position.copy(bb).applyQuaternion(cranks.quaternion).negate().add(bb)
    pedals.forEach((p, i) => {
      const s = i ? -1 : 1, axle = new THREE.Vector3(bb.x + (s * CRANK) / 1000, bb.y, 0), now = new THREE.Vector3(bb.x + (s * CRANK * Math.cos(a)) / 1000, bb.y + (s * CRANK * Math.sin(a)) / 1000, 0)
      p.quaternion.setFromAxisAngle(AXIS, feet ? -rad(footPitch(deg + (i ? 180 : 0), level)) : 0)
      p.position.copy(axle).applyQuaternion(p.quaternion).negate().add(now)
    })
    parts.wheelR.quaternion.setFromAxisAngle(AXIS, -roll)
    parts.wheelR.position.copy(hubR).applyQuaternion(parts.wheelR.quaternion).negate().add(hubR)
  }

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
  near.front.visible = false // the light was set up with that side open
  const env = pm.fromScene(scene, 0, 0.05, 30, { size: 256, position: new THREE.Vector3(0, 0.75, 0.25) })
  scene.environment = env.texture
  pm.dispose()
  glow.children[glow.children.length - 1].visible = false // the doorway is behind the camera
  scene.add(bike, stand)
  const key = new THREE.DirectionalLight(0xffffff, 1.5)
  key.position.set(-1.6, 2.6, 2.6)
  scene.add(key)
  const rim = new THREE.DirectionalLight(0xffffff, 0.8)
  rim.position.set(1.4, 2.4, -2.6)
  scene.add(rim)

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
  const paper = scene.background as THREE.Color
  const fade = (g: THREE.Group, o: number) => {
    g.visible = o > 0.01
    if (g.visible) for (const m of g.children) ((m as THREE.Mesh).material as THREE.Material).opacity = o
  }
  let drawn = ''
  function shoot(blur: number, low: number) {
    const eye = camera.position
    const top = 1 - step(1.9, 2.35, eye.y)
    fade(near.back, step(-0.75, -0.15, eye.z))
    fade(near.top, top)
    fade(near.front, 1 - step(3, 3.6, eye.z))
    // the room is drawn again only when the camera has moved: a rider can pedal for a long time in front of it
    const seen = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, back.width, back.height].map((x) => x.toFixed(5)).join()
    if (seen !== drawn) {
      drawn = seen
      shop.visible = true
      glow.visible = top > 0.5
      bike.visible = stand.visible = false
      // from far off the floor ends in view: what lies before it is as dark as the floor
      paper.setHex(eye.z > 4.2 ? 0x676664 : 0xc9c8c5)
      scene.background = paper
      renderer.setRenderTarget(back)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
    }
    // under the text there is nothing to see
    renderer.setScissorTest(low < size.h)
    renderer.setScissor(0, size.h - low, size.w, low)
    lens.uniforms.r.value = blur * back.height
    renderer.autoClear = true
    renderer.render(screen, flat)
    shop.visible = glow.visible = false
    bike.visible = stand.visible = true
    scene.background = null
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(scene, camera)
    renderer.setScissorTest(false)
  }

  // ---- where things are, in metres ----
  const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z)
  const seatDir = V(M.seatDir[0], M.seatDir[1])
  const seatTop = V(M.seat[0], M.seat[1])
  const seatIs = seatTop.distanceTo(bb) * 1000
  const seatAt = (h: number) => seatTop.clone().addScaledVector(seatDir, (h - seatIs) / 1000)
  const steerDir = V(M.steerDir[0], M.steerDir[1])
  const steer = V(M.steer[0], M.steer[1]), clampAt = V(M.clamp[0], M.clamp[1])
  /** a stem's angle is counted from the square of the steering axis */
  const barAt = (r: Rig) => {
    const a = rad(r.angle + 90 - M.hta)
    return steer.clone().addScaledVector(steerDir, r.spacers / 1000).add(V(Math.cos(a), Math.sin(a)).multiplyScalar(r.stem / 1000))
  }

  // spacers under the stem, longer than wide like the head tube: rings of 5 mm, the top one cut to what is left
  const RING = 5
  const silver = plain(0xb4b4b4, 0.32, 0.9), added = plain(0xff6204, 0.4, 0.1)
  const rings = Array.from({ length: 8 }, () => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0184, 0.0184, 0.001, 48).scale(1.25, 1, 1), silver)
    ring.quaternion.setFromUnitVectors(V(0, 1), steerDir)
    bike.add(ring)
    return ring
  })
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.0176, 0.0176, 0.001, 48).scale(1.25, 1, 1), plain(0x0c0c0c, 0.6, 0.2))
  core.quaternion.copy(rings[0].quaternion)
  bike.add(core)
  const ringFoot = V(M.foot[0], M.foot[1])

  /** the pictured saddle's nose, ahead of the middle of its top */
  const NOSE = 0.12
  // the saddle tips on its clamp, the hoods turn where they hold the bar
  const tip = V(M.tip[0], M.tip[1]), hoodR = V(M.hood[0], M.hood[1], M.hood[2]), hoodL = V(M.hood[0], M.hood[1], -M.hood[2])
  const Y = V(0, 1), Z = V(0, 0, 1)
  function swing(g: THREE.Group, pivot: THREE.Vector3, axis: THREE.Vector3, angle: number) {
    g.quaternion.setFromAxisAngle(axis, angle)
    return g.position.copy(pivot).applyQuaternion(g.quaternion).negate().add(pivot)
  }

  /** `had`: spacers beyond this height are the ones just added */
  function setRig(r: Rig, had: number) {
    parts.saddle.position.copy(seatAt(r.saddle)).sub(seatTop)
    swing(parts.seat, tip, Z, -rad(r.tilt)).add(parts.saddle.position).add(V(-r.fore / 1000, 0))
    const lift = steerDir.clone().multiplyScalar(r.spacers / 1000)
    const move = barAt(r).sub(clampAt)
    parts.bar.position.copy(move)
    swing(parts.hoodR, hoodR, Y, rad(r.hood)).add(move)
    swing(parts.hoodL, hoodL, Y, -rad(r.hood)).add(move)
    parts.stem.position.copy(lift)
    const own = move.clone().sub(lift)
    for (const m of stems) {
      m.morphTargetInfluences![0] = own.x * 1000
      m.morphTargetInfluences![1] = own.y * 1000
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

  // ---- the rider ----
  let body: RiderBody | null = null
  /** 1 = the shoe is held level, the way it is measured */
  let level = 0
  const handZ = M.hood[2] + 0.004
  const rider = makeRider(() => body!, bb, handZ)
  rider.group.visible = false
  bike.add(rider.group)
  const mm = (p: THREE.Vector3) => ({ x: (p.x - bb.x) * 1000, y: (p.y - bb.y) * 1000 })
  /** the hands rest on the hoods, behind their horns */
  const gripAt = (r: Rig) => mm(barAt(r).add(V(M.hood[0] - clampAt.x + 0.052, M.hood[1] - clampAt.y + 0.05)))
  const poseAt = (r: Rig, deg: number) => sit(body!, mm(seatAt(r.saddle).add(V(-r.fore / 1000, 0))), gripAt(r), deg, r.ball, level)

  // ---- hands on: which bolt, and a pale copy of the part where it was ----
  const tools = makeTools()
  tools.group.visible = false
  bike.add(tools.group)
  const upUnder = (h: number) => steerDir.clone().multiplyScalar(h / 1000)
  const BOLT: Record<ShopTool, { on: string[]; bolt: (r: Rig) => Bolt }> = {
    saddle: { on: ['seat'], bolt: () => ({ at: V(-0.233, 0.748, 0.0195), out: V(0, 0.05, 1), arm: V(-1, -0.25) }) },
    tilt: { on: ['seat'], bolt: (r) => ({ at: tip.clone().add(V(0, 0, 0.024)).add(seatAt(r.saddle)).sub(seatTop), out: V(0, 0.1, 1), arm: V(-1, -0.45) }) },
    fore: { on: ['seat'], bolt: (r) => ({ at: tip.clone().add(V(0, 0, 0.024)).add(seatAt(r.saddle)).sub(seatTop), out: V(0, 0.1, 1), arm: V(-1, -0.45) }) },
    cockpit: { on: ['stem', 'bar', 'hoodR', 'hoodL'], bolt: (r) => ({ at: steer.clone().add(upUnder(r.spacers)).add(V(-0.012, 0, 0.0215)), out: V(-0.1, 0.12, 1), arm: V(-1, 0.1) }) },
    hoods: { on: ['hoodR', 'hoodL'], bolt: (r) => ({ at: hoodR.clone().add(barAt(r)).sub(clampAt).add(V(0.012, 0.012, 0.021)), out: V(0.1, 0.35, 1), arm: V(-0.3, 0.9, 0) }) },
  }
  // where it lies on the real part, the real part wins
  const behind = { polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 60 }
  const pale = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false, ...behind })
  const mask = new THREE.MeshBasicMaterial({ colorWrite: false, ...behind })
  const ghost = new THREE.Group()
  ghost.visible = false
  bike.add(ghost)
  /** leaves a copy of the parts as they stand now */
  function leaveGhost(names: string[]) {
    ghost.clear()
    for (const n of names) parts[n].traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.updateWorldMatrix(true, false)
      for (const [mat, order] of [[mask, 1], [pale, 2]] as [THREE.Material, number][]) {
        const c = new THREE.Mesh(o.geometry, mat)
        c.renderOrder = order
        c.morphTargetInfluences = o.morphTargetInfluences?.slice()
        c.morphTargetDictionary = o.morphTargetDictionary
        c.matrixAutoUpdate = false
        c.matrix.copy(o.matrixWorld)
        ghost.add(c)
      }
    })
  }

  // ---- camera places: what to look at, from where, how many metres must fit, how soft the room is ----
  interface Eye { at: THREE.Vector3; turn: number; lift: number; w: number; h: number; blur: number }
  function eyeFor(view: ShopView, r: Rig): Eye {
    const seat = seatAt(r.saddle)
    if (view === 'hero') return { at: V(0.02, 0.58), turn: 30, lift: 8, w: 1.78, h: 1.2, blur: 0 }
    if (view === 'whole') return { at: V(0.02, 0.62), turn: 24, lift: 7, w: 1.86, h: 1.3, blur: 0 }
    if (view === 'ride') return { at: V(0.045, 0.795), turn: 9, lift: 3, w: 1.84, h: 1.8, blur: 0.006 }
    if (view === 'side') return { at: V(0.02, 0.6), turn: 0, lift: 3, w: 1.9, h: 1.25, blur: 0 }
    if (view === 'height') return { at: seat.clone().lerp(bb, 0.48), turn: 8, lift: 4, w: 0.8, h: 1.02, blur: 0.007 }
    if (view === 'seat') return { at: V(-0.262, (seat.y + 0.725) / 2), turn: 30, lift: 7, w: 0.46, h: seat.y - 0.725 + 0.16, blur: 0.016 }
    if (view === 'spacers') { const s = ringFoot.clone().addScaledVector(steerDir, r.spacers / 2000); return { at: V(s.x + 0.035, s.y + 0.012), turn: -24, lift: 9, w: 0.27, h: 0.2, blur: 0.016 } }
    const bar = barAt(r)
    if (view === 'drop') return { at: V((seat.x + bar.x) / 2 + 0.02, 0.85), turn: 13, lift: 4, w: 1.2, h: 0.66, blur: 0.006 }
    if (view === 'frame') return { at: V(0.14, 0.56), turn: -22, lift: 4, w: 0.92, h: 0.6, blur: 0.008 }
    if (view === 'tilt') return { at: V(seat.x + 0.005, seat.y - 0.045), turn: 9, lift: 5, w: 0.44, h: 0.3, blur: 0.016 }
    if (view === 'fore') return { at: V(seat.x + 0.005, seat.y - 0.045), turn: 6, lift: 4, w: 0.46, h: 0.3, blur: 0.016 }
    // the nose down to the crank: that is where it is measured
    if (view === 'nose') return { at: V(seat.x * 0.4, (seat.y + bb.y) / 2 + 0.02), turn: 5, lift: 3, w: 0.8, h: 0.98, blur: 0.007 }
    // the forward shoe on its pedal, level
    if (view === 'cleat') return { at: V(bb.x + CRANK / 1000 - 0.035, bb.y + 0.022, 0.112), turn: 6, lift: 4, w: 0.33, h: 0.2, blur: 0.016 }
    if (view === 'hoods') return { at: V(bar.x + 0.085, bar.y - 0.02), turn: 62, lift: 48, w: 0.66, h: 0.46, blur: 0.014 }
    if (view === 'angle') return { at: V((steer.x + bar.x) / 2 + 0.02, (steer.y + bar.y) / 2 + 0.01), turn: -4, lift: 6, w: 0.36, h: 0.27, blur: 0.016 }
    return { at: V((steer.x + bar.x) / 2 + 0.035, (steer.y + bar.y) / 2), turn: -26, lift: 30, w: 0.42, h: 0.36, blur: 0.016 }
  }
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40)
  const size = { w: 1, h: 1 }
  const TAN = 2 * Math.tan(rad(camera.fov / 2))
  const distOf = (e: Eye) => Math.max(e.w / camera.aspect, e.h) / TAN
  /** the open part of the picture, beside or above the text; the page marks it with data-stage */
  interface Frame { x: number; y: number; w: number; h: number }
  function frameNow(): Frame {
    const el = document.querySelector<HTMLElement>('[data-stage]')
    if (!el || !el.offsetHeight) return { x: 0, y: 0, w: size.w, h: size.h }
    // it always starts at the top of the screen (offsetTop would add the scroll of a sticky one)
    return { x: el.offsetLeft, y: 0, w: el.offsetWidth, h: el.offsetHeight }
  }
  const mixFrame = (a: Frame, b: Frame, t: number): Frame => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), w: mix(a.w, b.w, t), h: mix(a.h, b.h, t) })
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
  // the cover's white lines, on the joints of this rider
  const [wasBody, nowBody, dots, target] = ['was body', 'now body', 'dots', 'bolt'].map(path)
  const run = (p: THREE.Vector3[]) => p.map((q, i) => `${i ? 'L' : 'M'}${px(q)}`).join('')
  const spot = (p: THREE.Vector3, r: number) => `M${px(p)}m${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
  function bodyMarks(show: boolean, old: Rig | null) {
    let was = '', now = '', d = ''
    if (show && body) {
      const j = rider.joints(poseAt(rig, crank)), r = Math.max(3.2, Math.min(7, box.h / 85))
      now = run(j.arm) + run(j.leg)
      d = [...j.arm, ...j.leg.slice(1)].map((p) => spot(p, r)).join('')
      if (old) { const o = rider.joints(poseAt(old, crank)); was = run(o.arm) + run(o.leg) }
    }
    wasBody.setAttribute('d', was)
    nowBody.setAttribute('d', now)
    dots.setAttribute('d', d)
  }
  function marks(view: ShopView, from: Rig, rig: Rig, moved: number) {
    let was = '', now = '', joint = ''
    if (view === 'seat') {
      const at = (h: number) => { const s = seatAt(h); return line(V(s.x - 0.205, s.y, 0.03), V(s.x - 0.165, s.y, 0.03)) + line(V(s.x + 0.155, s.y, 0.03), V(s.x + 0.2, s.y, 0.03)) }
      was = at(from.saddle)
      now = moved > 0.02 ? at(rig.saddle) : ''
    } else if (view === 'height') {
      const top = seatAt(rig.saddle), a = V(bb.x, bb.y, 0.1), b = V(top.x, top.y, 0.1)
      now = line(a, b) + line(V(a.x - 0.03, a.y, 0.1), V(a.x + 0.03, a.y, 0.1)) + line(V(b.x - 0.05, b.y, 0.1), V(b.x + 0.05, b.y, 0.1))
    } else if (view === 'spacers') {
      const at = (h: number) => { const s = ringFoot.clone().addScaledVector(steerDir, h / 1000); return line(V(s.x - 0.058, s.y, 0.02), V(s.x - 0.03, s.y, 0.02)) }
      was = at(from.spacers)
      now = moved > 0.02 ? at(rig.spacers) : ''
    } else if (view === 'drop') {
      const seat = seatAt(rig.saddle), bar = barAt(rig), x = bar.x + 0.13
      was = line(V(seat.x + 0.13, seat.y), V(x + 0.03, seat.y))
      now = line(V(x, seat.y), V(x, bar.y + 0.012)) + line(V(x - 0.03, bar.y + 0.012), V(x + 0.03, bar.y + 0.012))
    } else if (view === 'tilt') {
      const s = seatAt(rig.saddle), at = (d: number) => { const a = rad(d), c = V(s.x, s.y + 0.028, 0.02); return line(V(c.x - 0.15 * Math.cos(a), c.y + 0.15 * Math.sin(a), 0.02), V(c.x + 0.15 * Math.cos(a), c.y - 0.15 * Math.sin(a), 0.02)) }
      was = at(from.tilt === look.to.tilt ? 0 : from.tilt)
      now = at(rig.tilt)
    } else if (view === 'fore') {
      const s = seatAt(rig.saddle), at = (r: Rig) => { const x = s.x + NOSE - r.fore / 1000; return line(V(x, s.y + 0.03, 0.02), V(x, s.y - 0.06, 0.02)) }
      was = at(from)
      now = moved > 0.02 ? at(rig) : ''
    } else if (view === 'nose') {
      const s = seatAt(rig.saddle), x = s.x + NOSE - rig.fore / 1000, z = 0.1, tick = (at: number) => line(V(at, bb.y - 0.03, z), V(at, bb.y + 0.03, z))
      was = line(V(x, s.y - 0.012, z), V(x, bb.y, z))
      now = line(V(x, bb.y, z), V(bb.x, bb.y, z)) + tick(x) + tick(bb.x)
    } else if (view === 'cleat') {
      // the axle, the joint, and how far apart they are
      if (Math.abs(crank % 360) < 1.5 || Math.abs(crank % 360) > 358.5) {
        const z = 0.165, x0 = bb.x + CRANK / 1000, at = x0 + rig.ball / 1000, low = bb.y - 0.05
        was = line(V(x0, bb.y + 0.085, z), V(x0, low - 0.008, z))
        now = line(V(at, bb.y + 0.046, z), V(at, low - 0.008, z)) + (Math.abs(rig.ball) > 0.5 ? line(V(x0, low, z), V(at, low, z)) : '')
        joint = spot(V(at, bb.y + 0.046, z), 6)
      }
    } else if (view === 'hoods') {
      const move = barAt(rig).sub(clampAt)
      const at = (d: number) => [1, -1].map((side) => { const a = rad(d), p = V(M.hood[0], M.hood[1] + 0.075, side * M.hood[2]).add(move); return line(p, V(p.x + 0.17 * Math.cos(a), p.y, p.z - side * 0.17 * Math.sin(a))) }).join('')
      was = at(from.hood === look.to.hood ? 0 : from.hood)
      now = at(rig.hood)
    } else if (view === 'angle') {
      const a = steer.clone().addScaledVector(steerDir, rig.spacers / 1000), b = barAt(rig), flat = V(M.steerDir[1], -M.steerDir[0])
      was = line(a, a.clone().addScaledVector(flat, 0.15))
      now = line(a, a.clone().add(b.clone().sub(a).setLength(0.15)))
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
    dots.classList.toggle('joint', view === 'cleat')
    if (view === 'cleat') dots.setAttribute('d', joint)
  }

  // ---- time: the camera goes first, then the part moves ----
  const CAM = 1300, MOVE_AT = 1050, MOVE = 850
  // with the key in hand: it comes in, undoes the bolt, the part moves, it does the bolt up and leaves;
  // then the part goes back and it is shown again, three times in all
  const KEY = { in: 1150, open: 1800, move: 2800, shut: 3750, out: 4750, end: 5400, back: 7000, again: 7700 }
  const ROUNDS = 3
  interface Job { moved: number; pull: number; deg: number; phase: Phase; done: boolean }
  function job(t: number): Job {
    const lap = KEY.again - KEY.in, n = Math.floor(Math.max(0, t - KEY.in) / lap)
    if (n >= ROUNDS || (n === ROUNDS - 1 && t - n * lap >= KEY.back)) return { moved: 1, pull: 1, deg: 0, phase: 0, done: true }
    const x = t - n * lap
    // a key goes round in strokes, as a hand does it
    const strokes = (a: number, b: number) => { const u = clamp((x - a) / (b - a)) * 2, i = Math.min(1, Math.floor(u)); return (i + smooth(clamp((u - i) / 0.8))) * 70 }
    return {
      moved: smooth(clamp((x - KEY.move - 80) / (KEY.shut - KEY.move - 200))) * (1 - smooth(clamp((x - KEY.back) / 550))),
      pull: 1 - smooth(clamp((x - KEY.in) / 500)) + smooth(clamp((x - KEY.out) / 500)),
      deg: x < KEY.shut ? strokes(KEY.open, KEY.move) : 140 - strokes(KEY.shut, KEY.out),
      phase: x < KEY.open || x >= KEY.out ? 0 : x < KEY.move ? 1 : x < KEY.shut ? 2 : 3, done: false,
    }
  }
  const glide = (x: number) => x * x * x * (x * (6 * x - 15) + 10)
  let look = first, resting = false
  let rig = look.from, rig0 = rig
  // it opens from further round the bike, so it is clear at once that this is a real space
  let eye: Eye = { ...eyeFor('hero', rig), turn: look.view === 'hero' ? -42 : 44, lift: 14 }
  let eye0 = eye
  let box: Frame = { x: 0, y: 0, w: 1, h: 1 }, box0 = box, box1 = box
  // the pedals: where the right crank is, how fast it goes, and how far the rider has appeared
  const LOW = -73.5, TURN = 250
  let crank = -20, pace = 0, seen01 = 0, held01: number | null = null, waitTill = 0, stirred = performance.now(), phase: Phase = 0, ghosted: ShopLook | null = null
  const tell = (p: Phase) => { if (p !== phase) onPhase((phase = p)) }
  function ride(dt: number): boolean {
    const want = look.rider ? 1 : 0, held = look.view === 'cleat', stop = held ? 0 : LOW
    level = calm.matches ? Number(held) : level + (Number(held) - level) * (1 - Math.exp(-dt / 260))
    if (look.rider) {
      // another way of riding: the back goes down or comes up, it does not jump
      const from = seen01 > 0.5 && !calm.matches ? body?.lean : undefined, to = look.rider.lean
      body = from !== undefined && to !== undefined ? { ...look.rider, lean: from + (to - from) * (1 - Math.exp(-dt / 240)) } : look.rider
    }
    if (calm.matches) { seen01 = want; if (want) crank = stop } else {
      seen01 += Math.sign(want - seen01) * Math.min(Math.abs(want - seen01), dt / 520)
      if (want && (held || performance.now() < waitTill)) {
        // while comparing, the leg waits where it is straightest; the shoe is looked at with the crank level
        const left = ((((crank - stop) % 360) + 360) % 360)
        pace = Math.min(pace || TURN, left * 5)
        if (left < 0.4) pace = 0
      } else pace = mix(pace, want && performance.now() - stirred < 40000 ? TURN : 0, 1 - Math.exp(-dt / 420))
      crank -= (pace * dt) / 1000
      if (crank < -36000) crank += 36000
    }
    return seen01 !== want || pace > 1
  }
  let time = 0, last = 0, raf = 0, dead = false, slow = 0, share = 1
  const calm = matchMedia('(prefers-reduced-motion: reduce)')

  // ---- the hand: what the rider added to the camera, and where it is heading ----
  const hand = { turn: 0, lift: 0, zoom: 1 }, aim = { turn: 0, lift: 0, zoom: 1 }, lean = { x: 0, y: 0 }
  function ease(dt: number): boolean {
    const k = calm.matches ? 1 : 1 - Math.exp(-dt / 110)
    const turn = aim.turn + lean.x, lift = aim.lift + lean.y
    hand.turn += (turn - hand.turn) * k
    hand.lift += (lift - hand.lift) * k
    hand.zoom += (aim.zoom - hand.zoom) * k
    return Math.abs(turn - hand.turn) + Math.abs(lift - hand.lift) > 0.02 || Math.abs(aim.zoom - hand.zoom) > 0.001
  }

  function draw() {
    const t = calm.matches ? Infinity : time
    const cam = glide(clamp(t / CAM)), hands = look.tool ? job(t) : null
    const moved = held01 ?? hands?.moved ?? smooth(clamp((t - MOVE_AT) / MOVE))
    box = mixFrame(box0, box1, cam)
    camera.aspect = box.w / box.h
    camera.setViewOffset(box.w, box.h, -box.x, -box.y, size.w, size.h)
    rig = moved > 0 ? mixRig(look.from, look.to, moved) : mixRig(rig0, look.from, smooth(clamp(t / 700)))
    const e = between(eye0, eyeFor(look.view, look.to), cam)
    eye = e
    setRig(rig, look.to.spacers > look.from.spacers ? look.from.spacers : Infinity)
    setCrank(crank, seen01 > 0.01, level)
    rider.fade(seen01)
    rider.feet(level, !!look.cleat)
    if (seen01 > 0.01) rider.set(poseAt(rig, crank))
    // the pale copy stands where the part was, once it has begun to move
    if (look.tool && ghosted !== look && t > 750) { const now = rig; setRig(look.from, Infinity); leaveGhost(BOLT[look.tool].on); setRig(now, look.to.spacers > look.from.spacers ? look.from.spacers : Infinity); ghosted = look }
    ghost.visible = !!look.tool && ghosted === look && moved > 0.02
    pale.opacity = 0.42 * step(0.02, 0.3, moved)
    tools.group.visible = !!hands && !hands.done && cam > 0.8
    const bolt = look.tool ? BOLT[look.tool].bolt(rig) : null
    if (tools.group.visible) tools.set(bolt!, hands!.pull, hands!.deg)
    tell(hands?.phase ?? 0)
    const d = e.d * hand.zoom
    // never under the floor, never quite overhead
    const lift = Math.max(Math.asin(Math.max(-1, Math.min(1, (0.08 - e.at.y) / d))), rad(Math.min(82, e.lift + hand.lift))), turn = rad(e.turn + hand.turn)
    camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(d).add(e.at)
    camera.lookAt(e.at)
    camera.updateMatrixWorld()
    shoot(e.blur, Math.min(size.h, Math.max(box0.y + box0.h, box1.y + box1.h) + 40))
    bodyMarks(seen01 > 0.6 && look.view !== 'cleat', look.view === 'ride' && (moved > 0.02 || held01 !== null) && JSON.stringify(look.from) !== JSON.stringify(look.to) ? (moved < 0.5 ? look.to : look.from) : null)
    marks(look.view, look.from, rig, moved)
    target.setAttribute('d', bolt && tools.group.visible && hands!.phase !== 2 ? spot(bolt.at, 13) : '')
    svg.style.opacity = String(step(0.8, 1, cam) * (1 - step(35, 65, Math.abs(hand.turn))))
    return look.tool ? !hands!.done : t < MOVE_AT + MOVE
  }
  function tick(now: number) {
    // a frame's timestamp can be earlier than the moment that woke the loop
    const dt = Math.min(Math.max(now - last, 0), 50)
    // a device that cannot keep up gets fewer points to draw
    slow = mix(slow, now - last, 0.1)
    if (slow > 24 && share > 0.55) { share *= 0.85; slow = 16; fit() }
    time += dt
    last = now
    const going = ease(dt)
    const riding = ride(dt)
    raf = !dead && !resting && (draw() || going || riding) ? requestAnimationFrame(tick) : 0
  }
  function wake() { if (!raf && !dead && !resting) { last = performance.now(); slow = 16; raf = requestAnimationFrame(tick) } }

  function fit() {
    const ratio = Math.max(1, Math.min(devicePixelRatio || 1, 2, Math.sqrt(4e6 / (size.w * size.h))) * share)
    renderer.setPixelRatio(ratio)
    renderer.setSize(size.w, size.h, false)
    // the room is a little soft anyway, so it gets by with fewer points than the bike
    const room = Math.min(ratio, 1.2)
    back.setSize(Math.round(size.w * room), Math.round(size.h * room))
    lens.uniforms.px.value.set(1 / back.width, 1 / back.height)
  }
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1
    if (w !== size.w || h !== size.h) { size.w = w; size.h = h; fit() }
    if (resting) return
    box0 = box1 = frameNow()
    drawn = ''
    ride(0)
    draw() // at once: a resized canvas is blank until it is drawn
  }

  // ---- taking hold of the bike: drag to go round it, pinch to come closer ----
  const held = new Map<number, { x: number; y: number }>()
  let pinch = 0, speed = { x: 0, y: 0, at: 0 }
  const gap = () => { const [a, b] = [...held.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
  const zoomTo = (z: number) => { aim.zoom = Math.min(1.6, Math.max(0.45, z)); wake() }
  const roll = (dx: number, dy: number) => { stirred = performance.now(); aim.turn -= dx; aim.lift = Math.min(82 - eye.lift, Math.max(-30 - eye.lift, aim.lift + dy)); wake() }
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return
    held.set(e.pointerId, { x: e.clientX, y: e.clientY })
    host.setPointerCapture(e.pointerId)
    host.classList.add('held')
    speed = { x: 0, y: 0, at: 0 }
    if (held.size === 2) pinch = gap()
  }
  const move = (e: PointerEvent) => {
    const p = held.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x, dy = e.clientY - p.y
    p.x = e.clientX
    p.y = e.clientY
    if (held.size === 2) { const g = gap(); zoomTo((aim.zoom * pinch) / g); pinch = g; return }
    // one sweep across the open picture is a bit more than half way round
    const k = 230 / Math.max(320, Math.min(box.w, 900))
    roll(dx * k, dy * k * 0.7)
    speed = { x: mix(speed.x, dx * k, 0.5), y: mix(speed.y, dy * k * 0.7, 0.5), at: e.timeStamp }
  }
  const up = (e: PointerEvent) => {
    if (!held.delete(e.pointerId)) return
    if (held.size) return
    host.classList.remove('held')
    // let go while moving: it runs on a little
    if (!calm.matches && e.timeStamp - speed.at < 60) roll(speed.x * 7, speed.y * 4)
  }
  const wheel = (e: WheelEvent) => { if (e.ctrlKey) { e.preventDefault(); zoomTo(aim.zoom * Math.exp(e.deltaY * 0.01)) } }
  const reset = () => { hand.turn = ((hand.turn + 180) % 360 + 360) % 360 - 180; aim.turn = aim.lift = 0; aim.zoom = 1; wake() }
  const keys = (e: KeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowLeft: [15, 0], ArrowRight: [-15, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }
    if (by[e.key]) { e.preventDefault(); roll(...by[e.key]) }
    else if (e.key === '+' || e.key === '=') zoomTo(aim.zoom * 0.85)
    else if (e.key === '-') zoomTo(aim.zoom / 0.85)
    else if (e.key === 'Escape') reset()
  }
  // with a mouse the picture leans a little towards the pointer
  const hover = matchMedia('(hover: hover) and (pointer: fine)')
  const drift = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || held.size || resting || calm.matches || !hover.matches) return
    lean.x = -(e.clientX / size.w - 0.5) * 7
    lean.y = (e.clientY / size.h - 0.5) * 3
    wake()
  }
  const hears: [EventTarget, string, EventListener, AddEventListenerOptions?][] = [
    [host, 'pointerdown', down as EventListener], [host, 'pointermove', move as EventListener], [host, 'pointerup', up as EventListener], [host, 'pointercancel', up as EventListener],
    [host, 'wheel', wheel as EventListener, { passive: false }], [host, 'dblclick', reset], [host, 'keydown', keys as EventListener], [window, 'pointermove', drift as EventListener],
  ]
  for (const [on, name, f, o] of hears) on.addEventListener(name, f, o)

  const seen = new ResizeObserver(resize)
  resize()
  seen.observe(host)
  wake()

  const still: Shop['still'] = (w, h, r) => {
    const cam = new THREE.OrthographicCamera(-0.93, 0.93, (0.93 * h) / w, (-0.93 * h) / w, 0.1, 40)
    cam.position.set(0.02, 0.56, 10)
    cam.updateMatrixWorld()
    setRig(r, Infinity)
    shop.visible = glow.visible = stand.visible = false
    bike.visible = true
    scene.background = new THREE.Color(0xffffff)
    renderer.setPixelRatio(1)
    renderer.setSize(w, h, false)
    renderer.setRenderTarget(null)
    renderer.autoClear = true
    renderer.render(scene, cam)
    const at = (v: THREE.Vector3): [number, number] => { const q = v.clone().project(cam); return [((q.x + 1) / 2) * 100, ((1 - q.y) / 2) * 100] }
    const seat = seatAt(r.saddle), box = new THREE.Box3().setFromObject(parts.seat), top = steer.clone().addScaledVector(steerDir, r.spacers / 1000)
    return { url: renderer.domElement.toDataURL('image/webp', 0.9), pts: { bb: at(bb), seat: at(seat), nose: at(V(box.max.x, seat.y)), bar: at(barAt(r)), steer: at(top), foot: at(ringFoot) } }
  }
  return {
    ...(import.meta.env.DEV ? { still, seek: (ms: number, deg?: number) => { time = ms; last = performance.now(); if (deg !== undefined) { crank = deg; seen01 = 1; pace = 0 } cancelAnimationFrame(raf); raf = 0; hand.turn = aim.turn; ride(0); draw() } } : {}),
    show(next: ShopLook | null) {
      resting = !next
      if (!next) return
      // another part to look at: the camera takes over from the hand, by the short way round
      if (next.view !== look.view) reset()
      look = next
      held01 = null
      stirred = performance.now()
      box0 = box
      box1 = frameNow()
      eye0 = eye
      rig0 = rig
      time = 0
      wake()
    },
    enter(s) {
      const w = size.w, h = size.h
      eye = eye0 = { at: V(s.at.x, s.at.y), turn: 0, lift: 0, w: 0, h: h / s.ppm, blur: 0 }
      box = box0 = { x: s.cx - w / 2, y: s.cy - h / 2, w, h }
      rig = rig0 = look.from
      hand.turn = hand.lift = lean.x = lean.y = 0
      time = -s.hold
      last = performance.now()
      draw()
      wake()
    },
    compare(t) {
      held01 = t
      stirred = performance.now()
      waitTill = t === null ? 0 : performance.now() + 1400
      wake()
    },
    dispose() {
      dead = true
      cancelAnimationFrame(raf)
      seen.disconnect()
      for (const [on, name, f, o] of hears) on.removeEventListener(name, f, o)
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
