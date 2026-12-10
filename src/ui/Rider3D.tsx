// Interactive 3D view of the rider on the recommended bike, drawn like a blueprint: white outlined
// tubes on deep blue, the rider in light blue, red dimension lines with labels that follow the
// rotation. Everything comes from numbers the fit engine already computed, so it matches the side view.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { kneeFor, legOf } from '../engine/body'
import { pedalPosition, twoBoneJoint } from '../engine/ik'
import type { FitInput, FitResult } from '../engine/types'
import { useT, type Key } from '../i18n'
import { useUnits } from './units'
import { buildDrivetrain } from './drivetrain3d'

const M = 0.001 // mm -> metres
const rad = (d: number) => (d * Math.PI) / 180
const P = (x: number, y: number, z = 0) => new THREE.Vector3(x * M, y * M, z * M)
const UP = new THREE.Vector3(0, 1, 0)

// The drawing always sits on the dark blueprint plate, in light and dark mode alike.
const LINE = '#e8f0f8'
const RIDER = '#8cc4ff'
const DIM = '#ff8f9a'

const css = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

interface Mats {
  fill: THREE.MeshBasicMaterial
  frame: THREE.LineBasicMaterial
  rider: THREE.LineBasicMaterial
  dim: THREE.LineBasicMaterial
  dimFill: THREE.MeshBasicMaterial
}

/** An outlined tube between two points: a plate-coloured body (hides lines behind it) plus its edges. */
class Tube {
  obj = new THREE.Group()
  constructor(r: number, line: THREE.LineBasicMaterial, mats: Mats, sides = 8) {
    const geo = new THREE.CylinderGeometry(r, r, 1, sides, 1)
    this.obj.add(new THREE.Mesh(geo, mats.fill))
    this.obj.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), line))
  }
  set(a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a)
    const len = d.length()
    this.obj.position.copy(a).addScaledVector(d, 0.5)
    this.obj.scale.set(1, Math.max(len, 1e-6), 1)
    if (len > 1e-9) this.obj.quaternion.setFromUnitVectors(UP, d.normalize())
  }
}

/** A low-poly outlined ball (geodesic look). */
function joint(r: number, line: THREE.LineBasicMaterial, mats: Mats, p = new THREE.Vector3()) {
  const geo = new THREE.IcosahedronGeometry(r, 1)
  const g = new THREE.Group()
  g.add(new THREE.Mesh(geo, mats.fill))
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), line))
  g.position.copy(p)
  return g
}

function circle(r: number, mat: THREE.LineBasicMaterial, segments = 72) {
  const pts = new THREE.EllipseCurve(0, 0, r, r, 0, Math.PI * 2).getPoints(segments)
  return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, p.y, 0))), mat)
}

function wheel(hub: { x: number; y: number }, mats: Mats) {
  const g = new THREE.Group()
  g.add(circle(0.34, mats.frame), circle(0.31, mats.frame), circle(0.03, mats.frame, 20))
  const spokes: THREE.Vector3[] = []
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    spokes.push(new THREE.Vector3(0.03 * Math.cos(a), 0.03 * Math.sin(a), 0))
    spokes.push(new THREE.Vector3(0.305 * Math.cos(a + 0.35), 0.305 * Math.sin(a + 0.35), 0))
  }
  const sm = mats.frame.clone()
  sm.transparent = true
  sm.opacity = 0.35
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(spokes), sm))
  g.position.copy(P(hub.x, hub.y))
  return g
}

export interface Dim {
  key: Key
  value: number
  /** label anchor, in metres */
  at: THREE.Vector3
}

/** A red dimension line with arrowheads and short extension lines back to the measured points. */
function dimension(group: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, off: THREE.Vector3, mats: Mats) {
  const a2 = a.clone().add(off)
  const b2 = b.clone().add(off)
  const pts = [a, a2, b, b2, a2, b2]
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mats.dim))
  const dir = b2.clone().sub(a2).normalize()
  for (const [tip, d] of [[a2, dir.clone().negate()], [b2, dir]] as const) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 10), mats.dimFill)
    cone.position.copy(tip).addScaledVector(d, -0.02)
    cone.quaternion.setFromUnitVectors(UP, d)
    group.add(cone)
  }
  return a2.clone().add(b2).multiplyScalar(0.5)
}

function buildScene(input: FitInput, result: FitResult, mats: Mats) {
  const { frame, body } = input
  const g = result.geometry
  const group = new THREE.Group()

  const fixed = (a: THREE.Vector3, b: THREE.Vector3, r: number, line = mats.frame) => {
    const t = new Tube(r, line, mats)
    t.set(a, b)
    group.add(t.obj)
    return t
  }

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
  const onFrame = { x: -result.saddleHeight * Math.cos(sta), y: result.saddleHeight * Math.sin(sta) }
  const barW = result.barWidth || body.shoulderWidth
  const floorY = (hubR.y - 340) * M

  // ground grid
  const grid = new THREE.GridHelper(3, 30, LINE, LINE)
  const gm = grid.material as THREE.Material
  gm.transparent = true
  gm.opacity = 0.12
  grid.position.set(0.15, floorY, 0)
  group.add(grid)

  group.add(wheel(hubR, mats), wheel(hubF, mats))

  // frame tubes
  const r = 0.014
  fixed(P(0, 0), P(headBot.x, headBot.y), r + 0.004) // down tube
  fixed(P(0, 0), P(seatTop.x, seatTop.y), r) // seat tube
  fixed(P(seatTop.x, seatTop.y), P(g.headTop.x, g.headTop.y), r) // top tube
  fixed(P(g.headTop.x, g.headTop.y), P(headBot.x, headBot.y), r + 0.006) // head tube
  for (const s of [-1, 1]) {
    fixed(P(0, 0, s * 40), P(hubR.x, hubR.y, s * 66), 0.009) // chain stay, out to 130 mm rear spacing
    fixed(P(seatTop.x, seatTop.y, s * 22), P(hubR.x, hubR.y, s * 66), 0.008) // seat stay
    fixed(P(headBot.x, headBot.y, s * 48), P(hubF.x, hubF.y, s * 48), 0.009) // fork blade
  }
  fixed(P(onFrame.x, onFrame.y), P(g.saddle.x, g.saddle.y), 0.01) // seat post

  // saddle
  const sg = new THREE.BoxGeometry(0.26, 0.035, 0.13)
  const saddle = new THREE.Group()
  saddle.add(new THREE.Mesh(sg, mats.fill), new THREE.LineSegments(new THREE.EdgesGeometry(sg), mats.frame))
  saddle.position.copy(P(g.saddle.x + 20, g.saddle.y + 18))
  group.add(saddle)

  // cockpit
  const clamp = g.stemClamp
  fixed(P(g.headTop.x, g.headTop.y), P(clamp.x, clamp.y), 0.016) // stem
  fixed(P(clamp.x, clamp.y, -barW / 2), P(clamp.x, clamp.y, barW / 2), 0.011) // bar
  for (const s of [-1, 1]) fixed(P(clamp.x, clamp.y, s * barW / 2), P(g.hands.x, g.hands.y, s * barW / 2), 0.014) // hoods

  // crank and pedals (updated every frame)
  const crank = input.current?.crankLength ?? 172.5
  const cranks = [new Tube(0.009, mats.frame, mats), new Tube(0.009, mats.frame, mats)]
  cranks.forEach((c) => group.add(c.obj))
  const drive = buildDrivetrain(hubR, frame.sta, mats.frame)
  group.add(drive.group)

  // ---- rider ----
  const ride = mats.rider
  const hip = g.hip
  const sh = g.shoulder
  const hipHalf = 90
  const shHalf = body.shoulderWidth / 2
  const leg = legOf(body)

  fixed(P(hip.x, hip.y, -hipHalf), P(hip.x, hip.y, hipHalf), 0.05, ride) // pelvis
  fixed(P(sh.x, sh.y, -shHalf), P(sh.x, sh.y, shHalf), 0.05, ride) // shoulders
  fixed(P(hip.x, hip.y), P(sh.x, sh.y), 0.075, ride) // spine
  const t = P(sh.x - hip.x, sh.y - hip.y).normalize()
  const neck = t.clone().multiplyScalar(0.5).add(new THREE.Vector3(0.25, 0.85, 0)).normalize().multiplyScalar(0.2)
  const headPos = P(sh.x, sh.y).add(neck)
  fixed(P(sh.x, sh.y), headPos, 0.035, ride)
  group.add(joint(0.1, ride, mats, headPos))

  // arms: elbow found from the same segment split the engine uses
  for (const s of [-1, 1]) {
    const shoulder = { x: sh.x, y: sh.y }
    const hand = { x: g.hands.x, y: g.hands.y }
    const upper = body.arm * 0.482
    const lower = body.arm - upper
    // of the two possible elbows, the lower one (elbows drop, they do not point up)
    const ea = twoBoneJoint(shoulder, hand, upper, lower, 1)
    const eb = twoBoneJoint(shoulder, hand, upper, lower, -1)
    const elbow2 = ea.y < eb.y ? ea : eb
    const z = s * (shHalf + barW / 2) / 2
    const sP = P(shoulder.x, shoulder.y, s * shHalf)
    const eP = P(elbow2.x, elbow2.y, z)
    const hP = P(hand.x, hand.y, s * (barW / 2 - 25))
    fixed(sP, eP, 0.034, ride)
    fixed(eP, hP, 0.028, ride)
    group.add(joint(0.038, ride, mats, eP))
  }

  // legs (animated)
  const legs = [1, -1].map((s) => ({
    s,
    thigh: new Tube(0.055, ride, mats),
    shin: new Tube(0.04, ride, mats),
    foot: new Tube(0.028, ride, mats),
    knee: joint(0.05, ride, mats),
  }))
  // road pedals (SPD-SL size, roughly 90 x 70 mm platform), on a spindle outboard of the crank
  const pedalGeo = new THREE.BoxGeometry(0.09, 0.016, 0.07)
  const pedals = legs.map(() => {
    const p = new THREE.Group()
    p.add(new THREE.Mesh(pedalGeo, mats.fill), new THREE.LineSegments(new THREE.EdgesGeometry(pedalGeo), mats.frame))
    group.add(p)
    return p
  })
  legs.forEach((l) => group.add(l.thigh.obj, l.shin.obj, l.foot.obj, l.knee))

  function pose(angleDeg: number) {
    drive.update(angleDeg)
    legs.forEach((lg, i) => {
      const a = angleDeg + (i === 0 ? 0 : 180)
      const ped = pedalPosition(crank, a)
      cranks[i].set(P(0, 0, lg.s * 85), P(ped.x, ped.y, lg.s * 85))
      pedals[i].position.copy(P(ped.x, ped.y - 4, lg.s * 125))
      const knee = kneeFor(hip, ped, leg)
      const hipP = P(hip.x, hip.y, lg.s * hipHalf)
      const kneeP = P(knee.x, knee.y, lg.s * 95)
      const ankleP = P(ped.x - 20, ped.y + 70, lg.s * 115)
      lg.thigh.set(hipP, kneeP)
      lg.shin.set(kneeP, ankleP)
      lg.knee.position.copy(kneeP)
      lg.foot.set(P(ped.x - 70, ped.y + 30, lg.s * 120), P(ped.x + 110, ped.y + 15, lg.s * 120))
    })
  }
  pose(-90)

  // ---- dimensions ----
  const side = new THREE.Vector3(0, 0, 0.32) // drawn on the near side of the bike
  const dims: Dim[] = [
    {
      key: 'r.saddleHeight',
      value: result.saddleHeight,
      at: dimension(group, P(0, 0), P(g.saddle.x, g.saddle.y), side, mats),
    },
    {
      key: 'r.stem',
      value: result.stemLength,
      at: dimension(group, P(g.headTop.x, g.headTop.y), P(clamp.x, clamp.y), new THREE.Vector3(0, 0.2, 0), mats),
    },
    {
      key: 'r.barWidth',
      value: barW,
      at: dimension(group, P(clamp.x, clamp.y, -barW / 2), P(clamp.x, clamp.y, barW / 2), new THREE.Vector3(0.24, -0.04, 0), mats),
    },
  ]
  return { group, pose, dims }
}

export default function Rider3D({
  input,
  result,
  hero = false,
  onFail,
}: {
  input: FitInput
  result: FitResult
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
    el.prepend(renderer.domElement)

    const mats: Mats = {
      fill: new THREE.MeshBasicMaterial({
        color: css('--plate', '#16324f'),
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
      frame: new THREE.LineBasicMaterial({ color: LINE }),
      rider: new THREE.LineBasicMaterial({ color: RIDER }),
      dim: new THREE.LineBasicMaterial({ color: DIM }),
      dimFill: new THREE.MeshBasicMaterial({ color: DIM }),
    }
    const scene = new THREE.Scene()
    const built = buildScene(input, result, mats)
    scene.add(built.group)
    setDims(built.dims)

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50)
    const target = new THREE.Vector3(0.12, 0.5, 0)
    const home = hero ? new THREE.Vector3(1.5, 0.75, 2.05) : new THREE.Vector3(1.6, 1.0, 2.6)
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
    }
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
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
      })
      Object.values(mats).forEach((m) => m.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [input, result, hero])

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
