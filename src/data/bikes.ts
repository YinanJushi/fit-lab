// Bike geometry database. Most numbers live in bikes.json, which scripts/update-bikes.mjs keeps
// fresh (a GitHub Action runs it every month). Those come from third-party listings
// (bikeinsights.com), NOT the manufacturers' own charts, so they are `verified: false`.
// bikes-official.json holds entries read from the manufacturers' own charts (`verified: true`);
// for a brand listed there, only those entries are used. bikes-fixes.json corrects single entries.
// Sizes are labels as the brand prints them; angles in degrees, lengths in mm.
// bikes.json (~550 KB) is not in the first download: loadBikes() fetches it on its own, and
// useBikes() re-renders a component once it is in. The few official entries are always there.
import { useEffect, useSyncExternalStore } from 'react'
import official from './bikes-official.json'
import { fixes } from './bikes-fixes.json'
import url from './bikes.json?url'

export type BikeType = 'road' | 'gravel' | 'cyclocross' | 'touring'
export const BIKE_TYPES: BikeType[] = ['road', 'gravel', 'cyclocross', 'touring']

export interface BikeSize {
  label: string
  stack: number
  reach: number
  hta: number
  sta: number
}

export interface Bike {
  brand: string
  model: string
  type: BikeType
  year: number
  source: string
  verified: boolean
  /** true when the source listed only some of the brand's sizes */
  partial?: boolean
  /** frame's maximum tire width in mm. Where sources disagreed, the lowest credible value is used. */
  maxTire?: number
  sizes: BikeSize[]
}

const OFFICIAL = official.bikes as unknown as Bike[]
const OFFICIAL_BRANDS = new Set(OFFICIAL.map((b) => b.brand))
/** Every bike; only the official entries until loadBikes() has finished. */
export let BIKES: Bike[] = [...OFFICIAL]
/** Date the data file was last refreshed (YYYY-MM-DD); empty until loaded. */
export let DATA_UPDATED = ''

/** The third-party list with what the makers' own charts put right (bikes-fixes.json). */
type Fix = Pick<Bike, 'brand' | 'model' | 'year'> & { drop?: boolean; set?: Partial<Bike> }
export function corrected(bikes: Bike[]): Bike[] {
  const key = (b: Pick<Bike, 'brand' | 'model' | 'year'>) => `${b.brand}|${b.model}|${b.year}`
  const by = new Map((fixes as unknown as Fix[]).map((f) => [key(f), f]))
  return bikes.flatMap((b) => { const f = by.get(key(b)); return !f ? [b] : f.drop ? [] : [{ ...b, ...f.set }] })
}

let loading: Promise<void> | null = null
let loaded = false
let failed = false
const listeners = new Set<() => void>()

type Data = { updated: string; bikes: Bike[] }
/** Fetched as a file, not imported: a browser never asks again for an import that failed once. */
async function data(): Promise<Data> {
  if (import.meta.env.MODE === 'test') return (await import('./bikes.json')).default as unknown as Data
  const res = await fetch(url)
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

/** Fetch the full database once; safe to call any number of times. */
export function loadBikes(): Promise<void> {
  loading ??= data().then((d) => {
    BIKES = [...OFFICIAL, ...corrected(d.bikes.filter((b) => !OFFICIAL_BRANDS.has(b.brand)))]
    DATA_UPDATED = d.updated
    loaded = true
    failed = false
    listeners.forEach((f) => f())
  })
  // a failed try is not remembered: the next one starts again
  loading.catch(() => { loading = null; failed = true; listeners.forEach((f) => f()) })
  return loading
}

const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => { listeners.delete(f) }
}
/** true once the full database is in; re-renders the caller when it arrives. Does not start loading. */
export const useBikesReady = (): boolean => useSyncExternalStore(subscribe, () => loaded, () => loaded)

/** The last try to fetch the database did not work. */
export const useBikesFailed = (): boolean => useSyncExternalStore(subscribe, () => failed, () => failed)

/** For components that show or search bikes: starts loading and re-renders when it is in. */
export function useBikes(): boolean {
  const ready = useBikesReady()
  useEffect(() => {
    if (ready) return
    const go = () => { loadBikes().catch(() => {}) }
    go()
    // no network a moment ago: again when it is back, and every few seconds while someone is waiting
    const id = setInterval(go, 5000)
    window.addEventListener('online', go)
    return () => { clearInterval(id); window.removeEventListener('online', go) }
  }, [ready])
  return ready
}

export const brandsFor = (type: BikeType): string[] =>
  [...new Set(BIKES.filter((b) => b.type === type).map((b) => b.brand))].sort()

export const modelsFor = (type: BikeType, brand: string): Bike[] =>
  BIKES.filter((b) => b.type === type && b.brand === brand).sort(
    (a, b) => a.model.localeCompare(b.model) || b.year - a.year,
  )

export const findBike = (type: BikeType, brand: string, model: string, year?: number): Bike | undefined =>
  BIKES.find(
    (b) => b.type === type && b.brand === brand && b.model === model && (year === undefined || b.year === year),
  )

/** Other names riders type for a brand. */
const ALIAS: Record<string, string> = {
  苏比特: '速比特', 舒比特: '速比特', 捷安特: 'giant', 美利达: 'merida', 闪电: 'specialized', 崔克: 'trek', 佳能戴尔: 'cannondale',
  梅花: 'colnago', 比安奇: 'bianchi', 皮纳瑞罗: 'pinarello', 斯科特: 'scott', 瑞豹: 'pardus', 峡谷: 'canyon', 富士: 'fuji', 赛沃洛: 'cervelo',
}
const NAMES = Object.keys(ALIAS)
/** Lower case without accents, so "cervelo" finds Cervélo. */
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** One tap instead of typing: brands many riders have, with the name Chinese riders use. */
export const COMMON_BRANDS: { q: string; zh: string }[] = [
  { q: 'Giant', zh: '捷安特' }, { q: 'Merida', zh: '美利达' }, { q: 'Specialized', zh: '闪电' }, { q: 'Trek', zh: 'Trek' },
  { q: 'Canyon', zh: 'Canyon' }, { q: 'Cannondale', zh: 'Cannondale' }, { q: 'XDS', zh: '喜德盛' }, { q: 'Sunpeed', zh: '速比特' },
]

/** Free-text search across brand and model; `type` null looks through every kind of bike. */
export function searchBikes(type: BikeType | null, query: string, limit = 12): Bike[] {
  // the brand's Chinese name counts wherever it stands: "捷安特tcr" is two words
  const words = NAMES.reduce((s, n) => s.replaceAll(n, ` ${ALIAS[n]} `), plain(query)).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  return BIKES.filter((b) => {
    if (type !== null && b.type !== type) return false
    const hay = plain(`${b.brand} ${b.model}`), tight = hay.replace(/[\s-]/g, '')
    return words.every((w) => hay.includes(w) || tight.includes(w.replace(/-/g, '')))
  })
    .sort((a, b) => b.year - a.year)
    .slice(0, limit)
}
