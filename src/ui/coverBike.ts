// The bike of the cover: the workshop's own, in black, in parts that can fly.
import * as THREE from 'three'
import { buildDrivetrain } from './drivetrain3d'
import { decode, open, preload } from './shopPack'

/** The site's own bike: every part a group that turns about its own middle. Cut off by `clip`. */
export async function coverBike(renderer: THREE.WebGLRenderer) {
  const buf = await preload(), head = open(buf)

  // what the gloss reflects: an orange room with long white lamps
  const room = new THREE.Scene()
  room.background = new THREE.Color(0x1d0a04)
  const lamp = (x: number, y: number, z: number, w: number, h: number, k: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m) }
  lamp(0, 9, 3, 16, 1.6, 9); lamp(-9, 3, 5, 1.6, 9, 6); lamp(9, 4, 4, 1.4, 9, 7); lamp(0, -7, 4, 14, 3, 0.5); lamp(0, 5, -9, 16, 2, 5)
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(room, 0.02)
  pm.dispose()

  const clip = new THREE.Plane(new THREE.Vector3(1, 0, 0), 99)
  const M = (c: number, r: number, m = 0, coat = 0) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, clearcoat: coat, clearcoatRoughness: 0.08, clippingPlanes: [clip] })
  const mats: Record<string, THREE.MeshPhysicalMaterial> = {
    paint: M(0x0b0b0b, 0.22, 0.1, 1), carbon: M(0x101010, 0.34, 0.1, 0.6), rim: M(0x111111, 0.4, 0.1, 0.5), spoke: M(0x161616, 0.4, 0.4), rubber: M(0x161616, 0.7), plastic: M(0x151515, 0.6),
    saddle: M(0x141414, 0.5), name: M(0xffffff, 0.4, 0, 1), tyre: M(0x101010, 0.85), wall: M(0x121212, 0.8), alloy: M(0x8f8f8f, 0.3, 1), steel: M(0xcfcfcf, 0.25, 1),
  }
  const parts: Record<string, THREE.Group> = {}
  const bike = new THREE.Group()
  const geos: THREE.BufferGeometry[] = []
  for (const m of head.meshes) {
    if (['shop', 'back', 'top', 'front', 'stand'].includes(m.part)) continue
    const g = decode(buf, m).geo
    geos.push(g)
    ;(parts[m.part] ??= new THREE.Group()).add(new THREE.Mesh(g, mats[m.mat] ?? mats.carbon))
  }
  const { bb, hubR, hubF } = head.model
  const pl = (c: number, r: number, m: number) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide, clippingPlanes: [clip] })
  const drive = buildDrivetrain({ x: (hubR[0] - bb[0]) * 1000, y: (hubR[1] - bb[1]) * 1000 }, { steel: pl(0xc8c8c8, 0.3, 1), alloy: pl(0x222222, 0.35, 0.8), dark: pl(0x151515, 0.5, 0.3), chain: pl(0x9a9a9a, 0.35, 0.95) })
  drive.update(-20)
  drive.group.position.set(bb[0], bb[1], 0)
  parts.drive = new THREE.Group().add(drive.group)

  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const names = Object.keys(parts)
  const placed = names.map((name) => {
    const inner = parts[name], c = name === 'wheelR' ? V(hubR[0], hubR[1], 0) : name === 'wheelF' ? V(hubF[0], hubF[1], 0) : new THREE.Box3().setFromObject(inner).getCenter(V(0, 0, 0))
    inner.position.sub(c)
    const o = new THREE.Group().add(inner)
    o.position.copy(c)
    bike.add(o)
    return { name, o, c }
  })
  // wheel on wheel with the photo: hubs at (-2.09,-1.44) and (2.03,-1.37)
  const S = 4.12 / (hubF[0] - hubR[0])
  bike.scale.setScalar(S)
  bike.position.set(-0.03 - ((hubF[0] + hubR[0]) / 2) * S, -1.405 - hubR[1] * S, 0)
  return { bike, clip, parts: placed, env: env.texture, dispose() { for (const g of geos) g.dispose(); env.dispose() } }
}

