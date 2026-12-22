// Everything inside the app (form values, engine, saved bikes) stays in millimetres. This module
// only converts at the edges: what the user types and what we print.
import { createContext, useContext, useState, type InputHTMLAttributes } from 'react'

export type Units = 'mm' | 'in'
const MM_PER_IN = 25.4

const round = (n: number, d: number) => {
  const p = 10 ** d
  return Math.round(n * p) / p
}

export interface UnitFmt {
  units: Units
  label: string
  /** mm -> number text in the chosen unit, no label */
  num: (mm: number) => string
  /** mm -> number text plus unit label */
  len: (mm: number) => string
}

export function makeUnits(units: Units, label: string): UnitFmt {
  const num = (mm: number) => String(units === 'in' ? round(mm / MM_PER_IN, 2) : round(mm, 1))
  return { units, label, num, len: (mm) => `${num(mm)} ${label}` }
}

export const UnitsContext = createContext<UnitFmt>(makeUnits('mm', 'mm'))
export const useUnits = () => useContext(UnitsContext)

/** Pure helper for tests: text typed in `units` -> mm text ('' stays '', junk stays as typed). */
export function typedToMm(text: string, units: Units, cm = false): string {
  if ((units === 'mm' && !cm) || text.trim() === '') return text
  const n = Number(text)
  return Number.isFinite(n) ? String(round(n * (units === 'in' ? MM_PER_IN : 10), 2)) : text
}

/** Body measurements are typed the way people know them: centimetres, or inches. */
export const bodyNum = (u: UnitFmt, mm: number): string => (u.units === 'in' ? String(round(mm / MM_PER_IN, 1)) : String(round(mm / 10, 1)))

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  /** millimetres, as text */
  value: string
  onValue: (mm: string) => void
  /** show and accept centimetres instead of millimetres (body measurements) */
  cm?: boolean
}

/**
 * Number input holding a millimetre value. In inches it shows the converted value and keeps
 * what the user is typing as a draft, so "3." or "28.1" are not rewritten mid-keystroke.
 */
export function LenInput({ value, onValue, onBlur, cm, ...rest }: Props) {
  const u = useUnits()
  const [draft, setDraft] = useState<string | null>(null)
  const n = value.trim() === '' ? null : Number(value)
  const plain = u.units === 'mm' && !cm
  const shown = plain ? value : draft ?? (n === null || !Number.isFinite(n) ? value : cm ? bodyNum(u, n) : u.num(n))
  return (
    <input
      {...rest}
      type="number"
      inputMode="decimal"
      value={shown}
      onChange={(e) => {
        if (!plain) setDraft(e.target.value)
        onValue(typedToMm(e.target.value, u.units, cm))
      }}
      onBlur={(e) => {
        setDraft(null)
        onBlur?.(e)
      }}
    />
  )
}
