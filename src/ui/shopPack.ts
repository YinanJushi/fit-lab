// Reads shop.pack: the bike and the workshop with their light already worked out (scripts/shop/build.mjs).
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import packUrl from './shop.pack?url'

type Range = [number, number]
export interface Head {
  meshes: { part: string; mat: string; v: number; i: number; r: number; pos: Range; nor: Range; col?: Range; idx: Range }[]
  lights: { c: number[]; w: number; h: number; n: number[]; e: number; tube?: boolean }[]
  /** where things are, in metres, with the stem on the headset and no spacers */
  model: { bb: number[]; hubR: number[]; hubF: number[]; seat: number[]; seatDir: number[]; steer: number[]; steerDir: number[]; hta: number; clamp: number[]; foot: number[]; tip: number[]; hood: number[] }
}

let pack: Promise<ArrayBuffer> | null = null
/** Fetches and unpacks the model once; a failed try can be repeated. */
export function preload(): Promise<ArrayBuffer> {
  pack ??= (async () => {
    const [res] = await Promise.all([fetch(packUrl), MeshoptDecoder.ready])
    if (!res.ok || !res.body) throw new Error(`shop.pack ${res.status}`)
    return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  })()
  pack.catch(() => { pack = null })
  return pack
}

const headSize = (buf: ArrayBuffer) => new DataView(buf).getUint32(0, true)
export const open = (buf: ArrayBuffer): Head => JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headSize(buf))))

/** One mesh of the pack, with the light at each point as its colour. */
export function decode(buf: ArrayBuffer, m: Head['meshes'][number]): { pos: Float32Array; geo: THREE.BufferGeometry } {
  const from = 4 + headSize(buf), bytes = (r: Range) => new Uint8Array(buf, from + r[0], r[1])
  const vtx = (r: Range, stride: number) => { const o = new Uint8Array(m.v * stride); MeshoptDecoder.decodeVertexBuffer(o, m.v, stride, bytes(r)); return o.buffer }
  const p = new Int16Array(vtx(m.pos, 8)), n = new Int8Array(vtx(m.nor, 4)), light = m.col && new Uint16Array(vtx(m.col, 8))
  const idx = new Uint8Array(m.i * 4)
  MeshoptDecoder.decodeIndexBuffer(idx, m.i, 4, bytes(m.idx))
  const pos = new Float32Array(m.v * 3), nor = new Float32Array(m.v * 3), col = new Float32Array(m.v * 3)
  for (let i = 0; i < m.v; i++) for (let c = 0; c < 3; c++) {
    pos[i * 3 + c] = (p[i * 4 + c] / 32767) * m.r
    nor[i * 3 + c] = n[i * 4 + c] / 127
    col[i * 3 + c] = light ? (light[i * 4 + c] / 65520) ** 2 * 4 : 0.25 + 0.75 * (n[i * 4 + 3] / 127)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx.buffer), 1))
  return { pos, geo }
}
