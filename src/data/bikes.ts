// Bike geometry database. Most numbers live in bikes.json, which scripts/update-bikes.mjs keeps
// fresh (a GitHub Action runs it every month). Those come from third-party listings
// (bikeinsights.com), NOT the manufacturers' own charts, so they are `verified: false`.
// bikes-official.json holds entries read from the manufacturers' own charts (`verified: true`);
// for a brand listed there, only those entries are used.
// Sizes are labels as the brand prints them; angles in degrees, lengths in mm.
// bikes.json (~550 KB) is not in the first download: loadBikes() fetches it on its own, and
// useBikes() re-renders a component once it is in. The few official entries are always there.
import { useEffect, useSyncExternalStore } from 'react'
import official from './bikes-official.json'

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

let loading: Promise<void> | null = null
let loaded = false
const listeners = new Set<() => void>()

/** Fetch the full database once; safe to call any number of times. */
export function loadBikes(): Promise<void> {
  loading ??= import('./bikes.json').then((m) => {
    const data = m.default as unknown as { updated: string; bikes: Bike[] }
    BIKES = [...OFFICIAL, ...data.bikes.filter((b) => !OFFICIAL_BRANDS.has(b.brand))]
    DATA_UPDATED = data.updated
    loaded = true
    listeners.forEach((f) => f())
  })
  return loading
}

const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => { listeners.delete(f) }
}
/** true once the full database is in; re-renders the caller when it arrives. Does not start loading. */
export const useBikesReady = (): boolean => useSyncExternalStore(subscribe, () => loaded, () => loaded)

/** For components that show or search bikes: starts loading and re-renders when it is in. */
export function useBikes(): boolean {
  const ready = useBikesReady()
  useEffect(() => { if (!ready) loadBikes().catch(() => { loading = null }) }, [ready])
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
  梅花: 'colnago', 比安奇: 'bianchi', 皮纳瑞罗: 'pinarello', 斯科特: 'scott',
}
/** Lower case without accents, so "cervelo" finds Cervélo. */
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** One tap instead of typing: brands many riders have, with the name Chinese riders use. */
export const COMMON_BRANDS: { q: string; zh: string }[] = [
  { q: 'Giant', zh: '捷安特' }, { q: 'Merida', zh: '美利达' }, { q: 'Specialized', zh: '闪电' }, { q: 'Trek', zh: 'Trek' },
  { q: 'Canyon', zh: 'Canyon' }, { q: 'Cannondale', zh: 'Cannondale' }, { q: 'XDS', zh: '喜德盛' }, { q: 'Sunpeed', zh: '速比特' },
]

/** Free-text search across brand and model; `type` null looks through every kind of bike. */
export function searchBikes(type: BikeType | null, query: string, limit = 12): Bike[] {
  const words = plain(query).split(/\s+/).filter(Boolean).map((w) => ALIAS[w] ?? w)
  if (words.length === 0) return []
  return BIKES.filter((b) => {
    if (type !== null && b.type !== type) return false
    const hay = plain(`${b.brand} ${b.model}`)
    return words.every((w) => hay.includes(w))
  })
    .sort((a, b) => b.year - a.year)
    .slice(0, limit)
}
