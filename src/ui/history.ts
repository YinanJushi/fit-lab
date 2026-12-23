// "My fits": saved results and photo checks, kept only in this browser (localStorage), so riders
// can track changes over time without an account.
import { useCallback, useEffect, useState } from 'react'
import type { Check } from '../engine/photoCheck'
import type { FitResult, Goal } from '../engine/types'
import type { NextStep } from '../engine/owner'
import type { Symptom } from '../engine/symptoms'
import type { Form } from './form'
import { read as stored } from './storage'
import type { Answer, TuneKey } from './tune'

const KEY = 'fitlab.history.v1'
const MAX = 40

export interface FitNumbers {
  saddleHeight: number
  stemLength: number
  stemAngle: number
  spacers: number
  barWidth: number
  crankLength: number
  torsoAngle: number
  /** the cockpit figures were withheld (cockpit at its limits): show "keep what you have" */
  cockpitHidden?: boolean
  /** only the saddle was asked about: there are no other figures */
  saddleOnly?: boolean
}

export type HistoryEntry =
  | { kind: 'fit'; id: string; date: string; goal: Goal; bike: string; form: Form; numbers: FitNumbers }
  | { kind: 'check'; id: string; date: string; goal: Goal; bike: string; checks: Check[] }
  | { kind: 'ride'; id: string; date: string; goal: Goal; bike: string; checks: Check[]; ride: RideSummary }
  /** an adjustment made for what the rider felt, to pick up from next time */
  | { kind: 'adjust'; id: string; date: string; goal: Goal; bike: string; symptoms: Symptom[]; step: NextStep | null }
  /** a change, and what the rider said about it after riding; `move`: from → to where it was measured */
  | { kind: 'trial'; id: string; date: string; goal: Goal; bike: string; part: TuneKey; symptom?: Symptom; fix?: string; move?: string; answer: Answer; /** where it hurt after it, when nothing did before */ where?: Symptom[] }

/** What a riding video measured besides the checks; compared only between videos. */
export interface RideSummary {
  cycles: number
  cadence: number
  kneeTop: number
  ankle: number
  hipClosed: number
}

export const numbersOf = (r: FitResult, cockpitHidden = false, saddleOnly = false): FitNumbers => ({
  saddleHeight: r.saddleHeight,
  stemLength: r.stemLength,
  stemAngle: r.stemAngle,
  spacers: r.spacers,
  barWidth: r.barWidth,
  crankLength: r.crankLength,
  torsoAngle: r.torsoAngle,
  ...(cockpitHidden ? { cockpitHidden: true } : {}),
  ...(saddleOnly ? { saddleOnly: true } : {}),
})

/** An entry with everything its row on the page needs. */
export function whole(e: unknown): e is HistoryEntry {
  const x = e as HistoryEntry | null
  if (typeof x !== 'object' || x === null || typeof x.id !== 'string' || Number.isNaN(Date.parse(x.date))) return false
  return x.kind === 'fit' ? typeof x.form === 'object' && x.form !== null && typeof x.numbers === 'object' && x.numbers !== null
    : x.kind === 'check' ? Array.isArray(x.checks)
    : x.kind === 'ride' ? Array.isArray(x.checks) && typeof x.ride === 'object' && x.ride !== null
    : x.kind === 'adjust' ? Array.isArray(x.symptoms)
    : x.kind === 'trial' && typeof x.part === 'string'
}

function read(): HistoryEntry[] {
  const list = stored(KEY)
  return Array.isArray(list) ? list.filter(whole) : []
}

function write(list: HistoryEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)))
  } catch {
    // storage full or blocked: history is a convenience, the app still works
  }
  window.dispatchEvent(new Event('fitlab-history'))
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

type NewEntry =
  | Omit<Extract<HistoryEntry, { kind: 'fit' }>, 'id' | 'date'>
  | Omit<Extract<HistoryEntry, { kind: 'check' }>, 'id' | 'date'>
  | Omit<Extract<HistoryEntry, { kind: 'ride' }>, 'id' | 'date'>
  | Omit<Extract<HistoryEntry, { kind: 'adjust' }>, 'id' | 'date'>
  | Omit<Extract<HistoryEntry, { kind: 'trial' }>, 'id' | 'date'>

/** Newest first. Re-renders when any component changes the list. */
export function useHistory() {
  const [list, setList] = useState<HistoryEntry[]>(read)
  useEffect(() => {
    const sync = () => setList(read())
    window.addEventListener('fitlab-history', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('fitlab-history', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const add = useCallback((e: NewEntry) => {
    const entry = { ...e, id: newId(), date: new Date().toISOString() } as HistoryEntry
    write([entry, ...read()])
    return entry
  }, [])
  const remove = useCallback((id: string) => write(read().filter((e) => e.id !== id)), [])
  /** Deleted by mistake: back where it was. */
  const restore = useCallback((e: HistoryEntry) => write([...read(), e].sort((a, b) => Date.parse(b.date) - Date.parse(a.date))), [])
  return { list, add, remove, restore }
}
