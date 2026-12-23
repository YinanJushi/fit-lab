// The cover: the wind takes the rider, the camera swings into the stream, the bike's parts ride past it and lock
// together, and the wind brings the rider back. It begins and ends as the still cover, on the same spot.
// Leaving for the first question, a gust takes the rider and the whole cover, and the workshop is behind it.
import * as THREE from 'three'
import { airflow, grains } from './coverAir'
import { coverBike } from './coverBike'
import { clamp, DIST, FOV, H, inOut, joints, loadRider, mix, outExpo, seg, W } from './coverRider'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
// where each part comes from on the wind, how it tumbles, when it starts, how long it flies; and its place when the bike bursts
const PLAN: Record<string, [THREE.Vector3, THREE.Vector3, number, number, THREE.Vector3]> = {
  frame: [V(3.4, 0.12, -0.34), V(0.7, -1.4, 0.8), 0.0, 1.15, V(0.02, 0.05, 0)],
  wheelR: [V(4.2, 0.1, 0.5), V(0.5, 1.6, 9), 0.2, 1.2, V(-0.22, -0.02, 0.4)],
  wheelF: [V(3.6, 0.0, -0.62), V(-0.4, -1.8, 9), 0.35, 1.15, V(0.22, -0.02, 0.5)],
  drive: [V(3.8, 0.35, 0.42), V(2, 1.4, 4), 0.5, 1.1, V(-0.02, -0.02, 0.8)],
  saddle: [V(3.6, 0.35, 0.3), V(4, 3, 2), 0.62, 1.1, V(-0.04, 0.24, 0.1)],
  seat: [V(3.6, -0.3, 0.45), V(3, 2, 6), 0.72, 1.05, V(-0.25, 0.34, 0.45)],
  stem: [V(3.2, 0.2, -0.4), V(3, 4, 3), 0.8, 1.0, V(0, 0.3, 0.6)],
  bar: [V(3.4, 0.1, 0.35), V(4, 2, 3), 0.88, 1.0, V(0.12, 0.4, 0.1)],
  hoodR: [V(3.2, -0.25, 0.4), V(5, 3, 2), 0.96, 0.98, V(0.2, 0.2, 0.6)],
  hoodL: [V(3.2, 0.25, -0.5), V(-5, 3, 2), 1.02, 0.95, V(0.16, 0.46, -0.3)],
}
/** seconds: the wind-up before the opening, when the bike is whole, when the rider lands, when all is still */
const PRE = 0.85, LOCK = 1.98, IN = [2.05, 3.25], END = 4.25
/** after a tap: gone, back again */
const GONE = 0.8, AGAIN = [1.75, 2.85]
/** leaving: how long until the cover itself is blown away, and how long that takes */
const HOLD = 0.42, WIPE = 0.75

/** Where the bike stands on the screen, for the workshop's camera to take over: px, px per metre, and the model point there. */
export interface Spot { cx: number; cy: number; ppm: number; at: { x: number; y: number }; hold: number }
export interface Cover {
  /** the opening, from the still picture */
  play(): void
  /** the end state at once */
  rest(): void
  pause(): void
  leave(): Spot
  dispose(): void
  /** development only: stops at one moment */
  seek?(t: number, away?: number, tap?: number): void
}

export async function openCover(host: HTMLElement, on: { drawn: () => void; title: () => void; settled: () => void; left: () => void }): Promise<Cover> {
  const phone = Math.min(innerWidth, innerHeight) < 700
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  const stop = () => { renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove() }
  try {
    renderer.setClearColor(0xff6a2b, 1)
    renderer.localClippingEnabled = true
    renderer.autoClear = false
    const [rider, model] = await Promise.all([loadRider(), coverBike(renderer)])
    return stage(host, on, renderer, rider, model, phone, stop)
  } catch (e) { stop(); throw e }
}

function stage(host: HTMLElement, on: { drawn: () => void; title: () => void; settled: () => void; left: () => void }, renderer: THREE.WebGLRenderer, rider: Awaited<ReturnType<typeof loadRider>>, model: Awaited<ReturnType<typeof coverBike>>, phone: boolean, stop: () => void): Cover {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120)
  const air = airflow(rider, phone), airMats = [air.behind, air.before].map((m) => m.material as THREE.ShaderMaterial)
  for (const m of airMats) m.depthTest = true
  scene.environment = model.env
  const key = new THREE.DirectionalLight(0xffffff, 2.2), nose = new THREE.DirectionalLight(0xffffff, 1.6)
  key.position.set(-3, 6, 7)
  nose.position.set(8, 3, 1)
  const dust = grains(rider, phone ? 46000 : 85000)
  // the photo shows between two fronts: the wind that brought it and the wind that takes it
  const pu = { t: { value: rider.tex }, came: { value: 20 }, left: { value: 20 }, o: { value: 1 }, mouse: { value: V(0, 0, 0) } }
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({
    uniforms: pu, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 u; varying vec2 w; void main(){ u = uv; w = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 u; varying vec2 w; uniform sampler2D t; uniform float came, left, o; uniform vec3 mouse;
      void main(){
        vec4 c = texture2D(t, u);
        vec2 m = w - mouse.xy; float hole = 1.0 - smoothstep(0.2, 0.75, exp(-dot(m, m) / 0.55) * mouse.z);
        gl_FragColor = vec4(c.rgb, c.a * smoothstep(0.0, 0.9, w.x - came) * smoothstep(0.0, 0.9, left - w.x) * o * hole);
        #include <colorspace_fragment>
      }`,
  }))
  photo.renderOrder = 4
  // white arcs run round inside the photo's rims, as fast as the wind
  const spin = [[-2.09, -1.44], [2.03, -1.37]].map(([x, y]) => {
    const w = new THREE.Group()
    for (let i = 0; i < 7; i++) {
      const rr = 0.35 + i * 0.12, m = new THREE.Mesh(new THREE.RingGeometry(rr, rr + 0.022, 40, 1, i * 2.4, 0.7 + (i % 3) * 0.35), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, opacity: 0.85 }))
      m.renderOrder = 5
      w.add(m)
    }
    w.position.set(x, y, 0.02)
    scene.add(w)
    return w
  })
  const lines = joints()
  scene.add(model.bike, key, nose, dust.pts, air.behind, air.before, photo, lines.group)

  // the last gust takes the cover away in streaks, from right to left; what is behind the canvas shows
  const wu = { e: { value: 2 }, r: { value: 1 } }
  const wipe = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: wu, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 u; uniform float e, r;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        float y = u.y * 210.0, row = floor(y), n = h(vec2(row, 3.0));
        float x = u.x * r + n * 7.0 + e * 1.4 * n, cell = h(vec2(floor(x * (14.0 + n * 26.0)), row));
        float gone = smoothstep(e - 0.05, e + 0.42, u.x + (n - 0.5) * 0.12);
        gl_FragColor = vec4(0.0, 0.0, 0.0, cell * 0.98 + 0.01 > gone ? 1.0 : 0.0);
      }`,
  }))
  wipe.frustumCulled = false
  const wipeScene = new THREE.Scene().add(wipe), flat = new THREE.Camera()

  let clock = 0, roll = 0, tapped = -99, t = END, away = -1, raf = 0, last = 0, said = 0, dead = false, paused = true
  let held: { x: number; from: number; moved: boolean } | null = null, turn = 0, spun = 0
  const p = { x: 99, y: 99, on: 0 }
  /** the wind dies down when nobody has touched the page for a while, and comes back at a touch */
  let stirred = 0, breath = 1
  const REST = import.meta.env.DEV && (window as unknown as { rest?: number }).rest || 40000

  function frame(dt: number) {
    const s = t - tapped, again = tapped > 0 && s < AGAIN[1] + 1.1, pre = t < 0 ? 1 + t / PRE : -1, going = away >= 0 && t >= END - 0.6
    const k = pre >= 0 ? 1 - inOut(seg(0.12, 1, pre)) : inOut(seg(0.75, 2.1, t)), calm = pre >= 0 ? 1 - seg(0, 0.35, pre) : seg(1.8, 2.5, t)
    const rush = pre >= 0 ? seg(0, 0.7, pre) : 1 - seg(0.8, 2.3, t)
    const lock = Math.max(0, 1 - Math.abs(again ? s - 1.62 : t - LOCK) * 6)
    const blow = Math.max(again ? Math.max(0, 1 - s / 1.5) : 0, lock * 0.6, away >= 0 ? Math.min(1, away * 6) : 0)
    clock += dt * breath * (0.55 + rush * 2.2 + blow * 2.8)
    roll -= dt * breath * (7 + rush * 10 + blow * 14)
    air.u.t.value = clock + 3
    air.u.wid.value = 0.0026 * (1 + rush * 0.6 + blow * 0.7)
    // head-on the parts must stand out, so the air holds back until the camera turns
    air.u.on.value = mix(0.5, 1, k)
    air.u.aspect.value = camera.aspect
    airMats.forEach((m) => { m.uniforms.calm.value = calm * (1 - blow * 0.4) })

    let came = -9, left = 20, hidden = false
    const leaving = pre >= 0 || going || (again && s < AGAIN[0])
    if (pre >= 0) { left = mix(4.2, -12, seg(0, 0.72, pre)); hidden = pre > 0.75 }
    else if (going) left = mix(4.2, -12, seg(0, 0.62, away))
    else if (again) { if (leaving) { left = mix(4.2, -12, seg(0, GONE, s)); hidden = s >= GONE } else came = mix(9, -9, seg(AGAIN[0], AGAIN[1] + 0.25, s)) }
    else { came = mix(11, -9, seg(IN[0], IN[1] + 0.25, t)); hidden = t < IN[0] }

    const turnable = spun * calm, off = clamp(Math.abs(turnable) / 0.12)
    pu.came.value = hidden ? 20 : came
    pu.left.value = left
    pu.o.value = 1 - off
    const rest = again || leaving ? 0 : seg(IN[1], IN[1] + 0.4, t)
    dust.u.t.value = clock * 1.6
    dust.u.came.value = hidden ? 30 : came
    dust.u.left.value = left
    dust.u.mouse.value.set(p.x, p.y, p.on * rest)
    pu.mouse.value.copy(dust.u.mouse.value)

    // the bike stands on the side of the front where the rider is not
    model.clip.normal.set(leaving ? 1 : -1, 0, 0)
    model.clip.constant = hidden ? 99 : leaving ? -(left - 0.5) : came + 0.6
    model.bike.visible = leaving || (again ? s < AGAIN[1] + 0.3 : t < IN[1] + 0.3)
    model.parts.forEach(({ name, o, c }, i) => {
      const [from, tumble, t0, d, out] = PLAN[name], wheel = name.startsWith('wheel')
      o.position.copy(c)
      if (again || going) {
        const back = seg(0.95 + i * 0.03, 1.36 + i * 0.03, s), q = going ? 0 : outExpo(seg(0.22, 0.85, s)) * (1 - back * back * (3 - 2 * back))
        o.position.addScaledVector(out, q)
        o.rotation.set(tumble.x * q * 0.3, tumble.y * q * 0.3, wheel ? 0 : tumble.z * q * 0.3)
      } else {
        const q = pre >= 0 ? seg(0.35, 1, pre) ** 2.2 : (1 - seg(t0 * 0.95, t0 * 0.95 + d + 0.06, t)) ** 1.8
        o.position.addScaledVector(from, q)
        o.position.y += Math.sin(q * 5 + i) * 0.12 * q
        o.position.z += Math.cos(q * 4 + i * 2) * 0.1 * q
        o.rotation.set(tumble.x * q, tumble.y * q, wheel ? 0 : tumble.z * q)
      }
      if (wheel) o.rotateZ(roll)
    })

    const a = mix(Math.PI / 2 - 0.02, 0, k) + turnable, d = mix(8.5, DIST, k), low = Math.sin(Math.PI * k) * -1.6
    const j = (going ? 0 : blow * 0.05) + rush * 0.05 + lock * 0.05
    camera.position.set(Math.sin(a) * d, low + Math.sin(t * 70) * j, Math.cos(a) * d)
    camera.lookAt(0, 0, 0)
    camera.rotateZ(Math.sin(Math.PI * k) * 0.22)
    camera.fov = mix(84, FOV, k) + (going ? 0 : blow * 2.5)
    camera.updateProjectionMatrix()
    for (const w of spin) { w.rotation.z = roll; w.visible = !leaving && off < 0.5 && (again ? s > AGAIN[1] - 0.05 : t > IN[1] - 0.1) }
    const fresh = again ? (s < 0.2 ? 1 : seg(AGAIN[1] - 0.1, AGAIN[1] + 0.95, s)) : leaving ? 1 : seg(IN[1] - 0.15, IN[1] + 0.95, t)
    const dim = pre >= 0 ? 1 - seg(0, 0.2, pre) : going ? 1 - seg(0, 0.15, away) : again && s < 0.2 ? 1 - s / 0.2 : 1
    lines.draw(fresh, dim * (1 - off))
    wu.e.value = away < HOLD ? 2 : mix(1.1, -0.6, (away - HOLD) / WIPE)
  }

  // ---- the picture stands in the open part of the page ([data-art]), exactly as large as the still cover ----
  const size = { w: 1, h: 1, dpr: 1 }
  let box = { unit: 1, cx: 0, cy: 0 }
  function fit() {
    const w = host.clientWidth, h = host.clientHeight, art = document.querySelector<HTMLElement>('[data-art]')
    if (!w || !h || !art) return
    if (w !== size.w || h !== size.h) {
      Object.assign(size, { w, h, dpr: Math.min(devicePixelRatio, phone ? 2 : 1.75) })
      renderer.setPixelRatio(size.dpr)
      renderer.setSize(w, h, false)
      wu.r.value = w / h
    }
    const r = art.getBoundingClientRect()
    const unit = Math.min(r.width / W, r.height / H), see = h / (2 * DIST * Math.tan((FOV * Math.PI) / 360)), z = unit / see
    const cx = r.left + r.width / 2, cy = r.bottom - (H / 2) * unit
    camera.aspect = w / h
    camera.setViewOffset(w, h, (w / 2) * (1 - 1 / z) + (w / 2 - cx) / z, (h / 2) * (1 - 1 / z) + (h / 2 - cy) / z, w / z, h / z)
    // where the words stand, in device pixels from the bottom left: nothing loose stays on them
    const head = document.querySelector<HTMLElement>('.home .head')?.getBoundingClientRect(), k = size.dpr
    const words = !head ? [-9, -9, -8, -8] : innerWidth >= 860 ? [0, 0, (head.left + 440) * k, h * k] : [0, (h - head.bottom) * k, w * k, h * k]
    for (const u of [air.u, dust.u]) { u.box.value.fromArray(words); u.soft.value = 70 * k }
    dust.u.size.value = Math.max(1.6, unit * 0.03 * k * (phone ? 1.25 : 1))
    box = { unit, cx, cy }
  }
  function paint(dt: number) {
    frame(dt)
    renderer.clear()
    renderer.render(scene, camera)
    if (away >= HOLD) renderer.render(wipeScene, flat)
  }
  function tick(now: number) {
    raf = 0
    if (dead) return
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
    last = now
    t += dt
    if (away >= 0) away += dt
    if (!held) turn *= Math.exp(-dt * 3.2)
    spun += (turn - spun) * (1 - Math.exp(-dt * 12))
    if (Math.abs(spun) < 0.002) spun = 0
    const still = now - stirred > REST && t > END + 1 && t - tapped > AGAIN[1] + 1.2 && away < 0 && !held
    breath += ((still ? 0 : 1) - breath) * (1 - Math.exp(-dt * (still ? 1.6 : 6)))
    paint(dt)
    if (still && breath < 0.01 && !spun) return
    if (said < 1 && t >= 1.25) { said = 1; on.title() }
    if (said < 2 && t >= END) { said = 2; on.settled() }
    if (away > HOLD + WIPE) { paused = true; on.left(); return }
    raf = requestAnimationFrame(tick)
  }
  const go = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(tick) }

  // ---- a tap sends the rider off and back; a drag looks round; the pointer parts the grains ----
  const mine = (e: Event) => raf !== 0 && away < 0 && !!(e.target as Element | null)?.closest?.('[data-art]')
  const asleep = () => !paused && !dead && breath < 0.02
  const down = (e: PointerEvent) => { stir(); if (mine(e)) held = { x: e.clientX, from: turn, moved: false } }
  const stir = () => { stirred = performance.now(); if (!raf && asleep()) go() }
  const move = (e: PointerEvent) => {
    stir()
    p.on = e.pointerType === 'mouse' && !held && mine(e) ? 1 : 0
    p.x = (e.clientX - box.cx) / box.unit
    p.y = (box.cy - e.clientY) / box.unit
    if (!held) return
    const dx = e.clientX - held.x
    if (Math.abs(dx) > 6) held.moved = true
    if (held.moved) turn = Math.max(-1.25, Math.min(1.25, held.from + dx / 220))
  }
  const up = (e: Event) => { if (held && !held.moved && e.type === 'pointerup' && t > END - 0.4 && t - tapped > AGAIN[1] + 0.9) tapped = t; held = null }
  const hears: [string, EventListener][] = [['pointerdown', down as EventListener], ['pointermove', move as EventListener], ['pointerup', up], ['pointercancel', up]]
  for (const [n, f] of hears) addEventListener(n, f)
  const seen = new ResizeObserver(() => { fit(); if (raf) paint(0) })

  host.prepend(renderer.domElement)
  fit()
  // the first picture compiles the shaders: with everything in view, before the clock starts
  t = 1.6
  frame(0)
  renderer.compile(scene, camera)
  paint(0)
  t = END
  paint(0)
  seen.observe(host)

  const begin = (at: number) => { paused = false; stirred = performance.now(); breath = 1; fit(); away = tapped = -99; t = at; turn = spun = 0; paint(0); on.drawn(); go() }
  return {
    play() { said = 0; begin(-PRE) },
    rest() { said = 2; begin(END + 2) },
    ...(import.meta.env.DEV ? { seek(at: number, gone = -1, tap?: number) { cancelAnimationFrame(raf); raf = 0; t = at; away = gone; tapped = tap === undefined ? -99 : at - tap; paint(1 / 30) } } : {}),
    pause() { paused = true; cancelAnimationFrame(raf); raf = 0 },
    leave() {
      away = 0
      breath = 1
      paused = false
      if (!raf) go()
      const S = model.bike.scale.x, o = model.bike.position
      return { cx: box.cx, cy: box.cy, ppm: box.unit * S, at: { x: -o.x / S, y: -o.y / S }, hold: HOLD * 1000 }
    },
    dispose() {
      dead = true
      cancelAnimationFrame(raf)
      seen.disconnect()
      for (const [n, f] of hears) removeEventListener(n, f)
      air.g.dispose()
      dust.dispose()
      model.dispose()
      stop()
    },
  }
}
