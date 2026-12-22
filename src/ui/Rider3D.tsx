// Interactive 3D view of the rider on the recommended bike: a realistic aero race bike built from the
// rider's own frame numbers, lit like a studio photo, with red dimension lines whose labels follow the
// rotation. Everything comes from numbers the fit engine already computed, so it matches the side view.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { kneeFor, legOf } from '../engine/body'
import { pedalPosition, twoBoneJoint } from '../engine/ik'
import type { FitInput, FitResult } from '../engine/types'
import { useT, type Key } from '../i18n'
import { useUnits } from './units'
import { buildDrivetrain } from './drivetrain3d'
import { buildBike, loft, makeBikeMats, roundBox, v3 as P } from './bikeModel'

const rad = (d: number) => (d * Math.PI) / 180
const UP = new THREE.Vector3(0, 1, 0)
const DIM = '#ff6a2b'

/** A body segment: a tapered cylinder between two points that can be moved every frame. */
class Limb {
  mesh: THREE.Mesh
  constructor(rA: number, rB: number, mat: THREE.Material, widen = 1) {
    // CylinderGeometry's bottom (radiusBottom) is at -y, which we place at point a
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, 1, 24), mat)
    this.mesh.scale.z = widen
    this.mesh.castShadow = true
  }
  set(a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a)
    const len = d.length()
    this.mesh.position.copy(a).addScaledVector(d, 0.5)
    this.mesh.scale.y = Math.max(len, 1e-6)
    if (len > 1e-9) this.mesh.quaternion.setFromUnitVectors(UP, d.normalize())
  }
}

const ball = (r: number, mat: THREE.Material, p = new THREE.Vector3()) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat)
  m.position.copy(p)
  m.castShadow = true
  return m
}

export interface Dim {
  key: Key
  value: number
  /** label anchor, in metres */
  at: THREE.Vector3
}

/** A red dimension line with arrowheads and short extension lines back to the measured points. */
function dimension(group: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, off: THREE.Vector3, line: THREE.LineBasicMaterial, fill: THREE.Material) {
  const a2 = a.clone().add(off)
  const b2 = b.clone().add(off)
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([a, a2, b, b2, a2, b2]), line))
  const dir = b2.clone().sub(a2).normalize()
  for (const [tip, d] of [[a2, dir.clone().negate()], [b2, dir]] as const) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 12), fill)
    cone.position.copy(tip).addScaledVector(d, -0.02)
    cone.quaternion.setFromUnitVectors(UP, d)
    group.add(cone)
  }
  return a2.clone().add(b2).multiplyScalar(0.5)
}

function riderMats() {
  return {
    skin: new THREE.MeshStandardMaterial({ color: '#c3cad3', roughness: 0.7 }),
    jersey: new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.75 }),
    shorts: new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.8 }),
    helmet: new THREE.MeshPhysicalMaterial({ color: '#f4f6f8', roughness: 0.3, clearcoat: 0.8 }),
    shoe: new THREE.MeshStandardMaterial({ color: '#eef0f3', roughness: 0.45 }),
    dimLine: new THREE.LineBasicMaterial({ color: DIM, depthTest: false, transparent: true }),
    dimFill: new THREE.MeshBasicMaterial({ color: DIM, depthTest: false, transparent: true }),
  }
}

function buildScene(input: FitInput, result: FitResult, stemShown: boolean) {
  const { frame, body } = input
  const g = result.geometry
  const group = new THREE.Group()
  const bm = makeBikeMats()
  const rm = riderMats()

  // ---- frame geometry (same formulas as the side view) ----
  const sta = rad(frame.sta)
  const hta = rad(frame.hta)
  const headBot = { x: g.headTop.x + 150 * Math.cos(hta), y: g.headTop.y - 150 * Math.sin(hta) }
  const hubF = {
    x: headBot.x + 370 * Math.cos(hta) + 45 * Math.sin(hta),
    y: headBot.y - 370 * Math.sin(hta) + 45 * Math.cos(hta),
  }
  const hubR = { x: -415, y: 70 }
  const seatTop = { x: -560 * Math.cos(sta), y: 560 * Math.sin(sta) }
  const barW = result.barWidth || body.shoulderWidth
  const floorY = (hubR.y - 339) * 0.001

  const bike = buildBike(
    {
      sta: frame.sta,
      hta: frame.hta,
      headTop: g.headTop,
      headBot,
      seatTop,
      hubR,
      hubF,
      saddle: g.saddle,
      saddleHeight: result.saddleHeight,
      stemClamp: g.stemClamp,
      hands: g.hands,
      barW,
      spacers: result.spacers ?? 20,
    },
    bm,
  )
  group.add(bike.group)

  // shadow catcher
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.32 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0.1, floorY, 0)
  ground.receiveShadow = true
  group.add(ground)

  // ---- drivetrain, cranks, pedals ----
  const crank = input.current?.crankLength ?? 172.5
  const drive = buildDrivetrain(hubR, frame.sta, { steel: bm.metal, alloy: bm.alloy, dark: bm.dark, chain: bm.chain })
  group.add(drive.group)
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 20), bm.alloy)
  spindle.rotation.x = Math.PI / 2
  group.add(spindle)
  const armGeo = loft([P(-14, 0), P(crank + 12, 0)], (t) => [16, 38 - 14 * t], { hint: new THREE.Vector3(0, 0, 1) })
  const cranks = [1, -1].map((s) => {
    const arm = new THREE.Group()
    arm.position.z = s * 0.08
    arm.add(new THREE.Mesh(armGeo, bm.alloy))
    // road pedal (cleat platform about 90 x 70 mm) on a spindle out from the crank
    const pedal = roundBox(88, 18, 66, 6, bm.dark)
    pedal.position.set(crank * 0.001, 0, s * 0.045)
    arm.add(pedal)
    group.add(arm)
    return { arm, pedal }
  })

  // ---- rider: a smooth mannequin in kit ----
  const hip = g.hip
  const sh = g.shoulder
  const hipHalf = 88
  const shHalf = body.shoulderWidth / 2
  const leg = legOf(body)

  group.add(ball(0.075, rm.shorts, P(hip.x, hip.y, hipHalf)), ball(0.075, rm.shorts, P(hip.x, hip.y, -hipHalf)))
  const pelvis = new Limb(0.07, 0.07, rm.shorts)
  pelvis.set(P(hip.x, hip.y, -hipHalf), P(hip.x, hip.y, hipHalf))
  group.add(pelvis.mesh)
  const torso = new Limb(0.085, 0.09, rm.jersey, 1.9)
  torso.set(P(hip.x, hip.y), P(sh.x, sh.y))
  group.add(torso.mesh)
  for (const s of [-1, 1]) group.add(ball(0.06, rm.jersey, P(sh.x, sh.y, s * (shHalf - 20))))

  const t = P(sh.x - hip.x, sh.y - hip.y).normalize()
  const neckDir = t.clone().multiplyScalar(0.5).add(new THREE.Vector3(0.35, 0.8, 0)).normalize()
  const headPos = P(sh.x, sh.y).addScaledVector(neckDir, 0.2)
  const neck = new Limb(0.045, 0.04, rm.skin)
  neck.set(P(sh.x, sh.y), headPos)
  group.add(neck.mesh, ball(0.1, rm.skin, headPos))
  // helmet: an elongated shell over the head
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.118, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), rm.helmet)
  helmet.position.copy(headPos).add(new THREE.Vector3(-0.012, 0.012, 0))
  helmet.scale.set(1.3, 0.95, 1.05)
  helmet.rotation.z = -0.35
  helmet.castShadow = true
  group.add(helmet)

  // arms: elbow found from the same segment split the engine uses
  for (const s of [-1, 1]) {
    const shoulder = { x: sh.x, y: sh.y }
    const hand = { x: g.hands.x, y: g.hands.y }
    const upper = body.arm * 0.482
    const lower = body.arm - upper
    const ea = twoBoneJoint(shoulder, hand, upper, lower, 1)
    const eb = twoBoneJoint(shoulder, hand, upper, lower, -1)
    const elbow = ea.y < eb.y ? ea : eb // elbows drop, they do not point up
    const z = (s * (shHalf + barW / 2)) / 2
    const sP = P(shoulder.x, shoulder.y, s * (shHalf - 20))
    const eP = P(elbow.x, elbow.y, z)
    const hP = P(hand.x + 4, hand.y + 22, s * (barW / 2))
    const up = new Limb(0.048, 0.04, rm.jersey)
    up.set(sP, eP)
    const fore = new Limb(0.038, 0.03, rm.skin)
    fore.set(eP, hP)
    group.add(up.mesh, fore.mesh, ball(0.04, rm.skin, eP), ball(0.034, rm.skin, hP))
  }

  // legs (animated)
  const legs = [1, -1].map((s) => {
    const shoeGeo = roundBox(270, 70, 96, 22, rm.shoe)
    return {
      s,
      thigh: new Limb(0.078, 0.055, rm.shorts),
      shin: new Limb(0.05, 0.036, rm.skin),
      knee: ball(0.054, rm.skin),
      shoe: shoeGeo,
    }
  })
  legs.forEach((l) => group.add(l.thigh.mesh, l.shin.mesh, l.knee, l.shoe))

  function pose(angleDeg: number) {
    const wheelTurn = drive.update(angleDeg)
    bike.wheels.forEach((w) => (w.rotation.z = -wheelTurn))
    legs.forEach((lg, i) => {
      const a = angleDeg + (i === 0 ? 0 : 180)
      const ped = pedalPosition(crank, a)
      cranks[i].arm.rotation.z = rad(a)
      cranks[i].pedal.rotation.z = -rad(a) // pedal stays level
      const knee = kneeFor(hip, ped, leg)
      const hipP = P(hip.x, hip.y, lg.s * hipHalf)
      const kneeP = P(knee.x, knee.y, lg.s * 100)
      const ankleP = P(ped.x - 30, ped.y + 80, lg.s * 122)
      lg.thigh.set(hipP, kneeP)
      lg.shin.set(kneeP, ankleP)
      lg.knee.position.copy(kneeP)
      lg.shoe.position.copy(P(ped.x + 20, ped.y + 42, lg.s * 125))
    })
  }
  pose(-90)

  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o !== ground) o.castShadow = true
  })

  // ---- dimensions ----
  const clamp = g.stemClamp
  const side = new THREE.Vector3(0, 0, 0.32) // drawn on the near side of the bike
  const dims: Dim[] = [
    {
      key: 'r.saddleHeight',
      value: result.saddleHeight,
      at: dimension(group, P(0, 0), P(g.saddle.x, g.saddle.y), side, rm.dimLine, rm.dimFill),
    },
    // no stem figure when the frame does not fit (the result page says to change size instead)
    ...(!result.reachable || !stemShown ? [] : [{
      key: 'r.stem' as const,
      value: result.stemLength,
      at: dimension(group, P(g.headTop.x, g.headTop.y), P(clamp.x, clamp.y), new THREE.Vector3(0, 0.2, 0), rm.dimLine, rm.dimFill),
    }]),
    {
      key: 'r.barWidth',
      value: barW,
      at: dimension(group, P(clamp.x, clamp.y, -barW / 2), P(clamp.x, clamp.y, barW / 2), new THREE.Vector3(0.24, -0.04, 0), rm.dimLine, rm.dimFill),
    },
  ]
  const materials: THREE.Material[] = [...Object.values(bm), ...Object.values(rm), ground.material as THREE.Material]
  return { group, pose, dims, materials }
}

export default function Rider3D({
  input,
  result,
  hero = false,
  onFail,
  stemShown = true,
}: {
  input: FitInput
  result: FitResult
  /** false when the result page withholds the cockpit figures */
  stemShown?: boolean
  /** welcome-page use: slow turntable, no buttons */
  hero?: boolean
  onFail?: () => void
}) {
  const t = useT()
  const u = useUnits()
  const host = useRef<HTMLDivElement>(null)
  const labels = useRef<(HTMLDivElement | null)[]>([])
  const playing = useRef(true)
  const [isPlaying, setPlaying] = useState(true)
  const [failed, setFailed] = useState(false)
  const [dims, setDims] = useState<Dim[]>([])
  const resetView = useRef<() => void>(() => {})
  const failRef = useRef(onFail)
  failRef.current = onFail

  useEffect(() => {
    const el = host.current
    if (!el) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    playing.current = !reduce
    setPlaying(!reduce)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      setFailed(true)
      failRef.current?.()
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    el.prepend(renderer.domElement)

    const scene = new THREE.Scene()
    // studio lighting: soft reflections from a room environment, one key light for shadows
    const pmrem = new THREE.PMREMGenerator(renderer)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    const key = new THREE.DirectionalLight(0xffffff, 2.4)
    key.position.set(1.2, 3, 2.2)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.left = -1.3
    key.shadow.camera.right = 1.3
    key.shadow.camera.top = 1.3
    key.shadow.camera.bottom = -1.3
    key.shadow.bias = -0.0005
    key.shadow.normalBias = 0.02
    scene.add(key, new THREE.HemisphereLight(0xdfe8f5, 0x223044, 0.5))

    let built: ReturnType<typeof buildScene>
    try {
      built = buildScene(input, result, stemShown)
    } catch (e) {
      // never take the whole page down with the 3D view
      console.error(e)
      renderer.dispose()
      renderer.domElement.remove()
      setFailed(true)
      failRef.current?.()
      return
    }
    scene.add(built.group)
    setDims(built.dims)

    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50)
    const target = new THREE.Vector3(0.12, 0.5, 0)
    const home = hero ? new THREE.Vector3(1.5, 0.75, 2.05) : new THREE.Vector3(1.6, 1.0, 2.6)
    // rider and bike without the shadow floor: the result view is framed to show all of it
    const box = new THREE.Box3()
    built.group.children.forEach((c) => {
      if (!(c instanceof THREE.Mesh && c.geometry instanceof THREE.PlaneGeometry)) box.expandByObject(c)
    })
    // a sample of the model's own points: a box's corners would leave a lot of empty frame in a 3/4 view
    const corners: THREE.Vector3[] = []
    built.group.updateMatrixWorld(true)
    built.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.geometry instanceof THREE.PlaneGeometry) return
      const pos = o.geometry.getAttribute('position')
      if (!pos) return
      const step = Math.max(1, Math.floor(pos.count / 60))
      for (let i = 0; i < pos.count; i += step) corners.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld))
    })
    if (!hero) box.getCenter(target)
    const homeDir = home.clone().sub(new THREE.Vector3(0.12, 0.5, 0)).normalize()
    /** Distance along the home direction at which every corner sits inside the frame, with a margin. */
    const fitHome = () => {
      if (hero || box.isEmpty()) return
      const p = new THREE.Vector3()
      const place = (d: number) => {
        camera.position.copy(target).addScaledVector(homeDir, d)
        camera.lookAt(target)
        camera.updateMatrixWorld()
      }
      /** the model's extent on screen, in normalised device coordinates */
      const bounds = () => {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, behind = false
        for (const c of corners) {
          p.copy(c).project(camera)
          // a point behind the camera projects mirrored and would look like it fits
          if (p.z > 1 || p.z < -1) behind = true
          x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y)
        }
        return { x0, x1, y0, y1, behind }
      }
      // twice: centre the model on screen, then find the distance where it fills the frame with a margin
      for (let round = 0; round < 3; round++) {
        let lo = 0.6, hi = 8
        for (let i = 0; i < 22; i++) {
          const mid = (lo + hi) / 2
          place(mid)
          const b = bounds()
          if (!b.behind && (b.x1 - b.x0) / 2 <= 0.9 && (b.y1 - b.y0) / 2 <= 0.86) hi = mid
          else lo = mid
        }
        place(hi)
        const b = bounds()
        const mid = new THREE.Vector3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, p.copy(target).project(camera).z).unproject(camera)
        target.copy(mid)
        place(hi)
      }
      home.copy(camera.position)
    }
    camera.position.copy(home)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(target)
    controls.enableDamping = true
    controls.enablePan = false
    controls.enableZoom = !hero
    controls.minDistance = 0.5 // close enough to see the chain
    controls.maxDistance = 6
    controls.maxPolarAngle = Math.PI * 0.52
    controls.autoRotate = hero && !reduce
    controls.autoRotateSpeed = 1.2
    controls.update()
    resetView.current = () => {
      moved = false
      fitHome()
      camera.position.copy(home)
      controls.target.copy(target)
      controls.update()
    }

    const size = { w: 300, h: 300 }
    const resize = () => {
      size.w = el.clientWidth || 300
      size.h = el.clientHeight || 300
      renderer.setSize(size.w, size.h, false)
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      camera.aspect = size.w / size.h
      camera.updateProjectionMatrix()
      // until the rider turns the view, keep it framed to the canvas shape
      if (!moved) {
        fitHome()
        camera.position.copy(home)
        controls.target.copy(target)
        controls.update()
      }
    }
    let moved = false
    controls.addEventListener('start', () => { moved = true })
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(el)

    const v = new THREE.Vector3()
    let raf = 0
    let angle = -90
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (playing.current) {
        angle -= dt * (hero ? 120 : 200) // pedalling forward: clockwise seen from the drive side
        built.pose(angle)
      }
      controls.update()
      renderer.render(scene, camera)
      built.dims.forEach((d, i) => {
        const lab = labels.current[i]
        if (!lab) return
        v.copy(d.at).project(camera)
        const x = ((v.x + 1) / 2) * size.w
        const y = ((1 - v.y) / 2) * size.h
        lab.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
        lab.style.opacity = v.z < 1 ? '1' : '0'
      })
      raf = requestAnimationFrame(loop)
    }
    // draw only while it can be seen
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf)
      if (e.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(loop) }
    })
    io.observe(el)
    // one finger up or down scrolls the page; sideways turns the view (OrbitControls sets 'none')
    renderer.domElement.style.touchAction = 'pan-y'

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      controls.dispose()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
      })
      built.materials.forEach((m) => m.dispose())
      env.dispose()
      pmrem.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [input, result, hero, stemShown])

  const toggle = () => {
    playing.current = !playing.current
    setPlaying(playing.current)
  }

  if (failed) return hero ? null : <p className="tip">{t('3d.nowebgl')}</p>
  return (
    <div className={`rider3d ${hero ? 'hero3d' : ''}`}>
      <div className="rider3d-canvas" ref={host} role="img" aria-label={t('3d.title')}>
        {dims.map((d, i) => (
          <div className="dim3d" key={d.key} ref={(n) => { labels.current[i] = n }}>
            <b>{u.len(d.value)}</b>
            {!hero && <small>{t(d.key)}</small>}
          </div>
        ))}
      </div>
      {!hero && (
        <div className="rider3d-bar">
          <span className="muted">{t('3d.hint')}</span>
          <span className="rider3d-btns">
            <button className="chip" onClick={toggle}>{isPlaying ? t('3d.pause') : t('3d.play')}</button>
            <button className="chip" onClick={() => resetView.current()}>{t('3d.reset')}</button>
          </span>
        </div>
      )}
    </div>
  )
}
