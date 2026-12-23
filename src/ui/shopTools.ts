// The hex key that shows which bolt to undo.
import * as THREE from 'three'

/** `at`: the bolt's head in metres; `out`: the way it faces; `arm`: where the key's long side starts */
export interface Bolt { at: THREE.Vector3; out: THREE.Vector3; arm: THREE.Vector3 }

export function makeTools() {
  const group = new THREE.Group(), key = new THREE.Group()
  const steel = new THREE.MeshStandardMaterial({ color: 0xd6d6d6, roughness: 0.26, metalness: 1 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.6, metalness: 0.2 })
  const grip = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3 })
  // an L of hexagonal steel: the short leg in the bolt, a bend, the long side with a sleeve on it
  const R = 0.0031, SHORT = 0.036, BEND = 0.011, LONG = 0.15
  class Ell extends THREE.Curve<THREE.Vector3> {
    constructor() { super() }
    getPoint(t: number, o = new THREE.Vector3()) {
      const q = (Math.PI / 2) * BEND, all = SHORT + q + LONG, s = t * all
      if (s < SHORT) return o.set(0, s, 0)
      if (s < SHORT + q) { const a = (s - SHORT) / BEND; return o.set(BEND * (1 - Math.cos(a)), SHORT + BEND * Math.sin(a), 0) }
      return o.set(BEND + s - SHORT - q, SHORT + BEND, 0)
    }
  }
  const rod = new THREE.TubeGeometry(new Ell(), 72, R, 6, false).toNonIndexed()
  rod.computeVertexNormals()
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.0002, 6), steel)
  const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.074, 8, 20).rotateZ(Math.PI / 2).translate(BEND + 0.092, SHORT + BEND, 0), grip)
  key.add(new THREE.Mesh(rod, steel), tip, sleeve)
  const head = new THREE.Group()
  const cap = new THREE.Mesh(new THREE.LatheGeometry([[0.0033, 0.0002], [0.0033, 0.0034], [0.0052, 0.0034], [0.0058, 0.0028], [0.0058, -0.004]].map(([x, y]) => new THREE.Vector2(x, y)), 32), steel)
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 6).rotateX(-Math.PI / 2).translate(0, 0.0003, 0), dark)
  steel.side = THREE.DoubleSide
  head.add(cap, hole)
  group.add(key, head)
  const Y = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), base = new THREE.Quaternion(), m = new THREE.Matrix4()
  return {
    group,
    /** `pull`: 0 in the bolt, 1 away from it; `deg`: how far the key has turned, anticlockwise seen from outside */
    set(b: Bolt, pull: number, deg: number) {
      const y = b.out.clone().normalize(), x = b.arm.clone().addScaledVector(y, -b.arm.dot(y)).normalize()
      base.setFromRotationMatrix(m.makeBasis(x, y, x.clone().cross(y)))
      head.position.copy(b.at)
      head.quaternion.copy(base).multiply(turn.setFromAxisAngle(Y, (deg * Math.PI) / 180))
      key.position.copy(b.at).addScaledVector(y, 0.0005 + pull * 0.075).addScaledVector(x, pull * 0.03)
      key.quaternion.copy(head.quaternion)
      key.visible = pull < 0.995
      for (const o of [steel, dark, grip]) o.opacity = 1
      key.scale.setScalar(1 - 0.35 * pull * pull)
    },
  }
}
