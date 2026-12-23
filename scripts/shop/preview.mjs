// Development only: writes the bike alone to design-previews/bike.json, to look at while shaping it.
import { writeFileSync } from 'node:fs'
import { buildBike, MODEL } from './bike.mjs'
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
const b = await buildBike()
writeFileSync(new URL('../../design-previews/bike.json', import.meta.url), JSON.stringify({ model: MODEL, meshes: b.map((m) => ({ part: m.part, mat: m.mat, p: b64(m.geo.attributes.position.array), n: b64(m.geo.attributes.normal.array), i: b64(Uint32Array.from(m.geo.index.array)) })) }))
