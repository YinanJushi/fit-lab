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

/** A height typed as feet and inches into the inch box (mm of what was typed): 5.9 is 5′9″, 5.11 is 5′11″. Null: not that.
 *  No `mm` for 5.1, which is 5′1″ or 5′10″ with its nought lost. */
export function feetTyped(mm: number): { ft: number; in: number; mm: number | null } | null {
  const [a, b = '0'] = String(round(mm / MM_PER_IN, 2)).split('.')
  const ft = Number(a), inch = Number(b)
  return ft >= 4 && ft <= 7 && inch <= 11 ? { ft, in: inch, mm: b === '1' ? null : round((ft * 12 + inch) * MM_PER_IN, 1) } : null
}

/** Body measurements are typed the way people know them: centimetres, or inches. */
export const bodyNum = (u: UnitFmt, mm: number): string => (u.units === 'in' ? String(round(mm / MM_PER_IN, 1)) : String(round(mm / 10, 1)))

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  /** millimetres, as text */
  value: string
  onValue: (mm: string) => void
  /** show and accept centimetres instead of millimetres (body measurements) */
  cm?: boolean
  /** can be below zero: phones' number pads have no minus key, so the text keyboard comes up */
  signed?: boolean
}

/** Only what a number is made of, with a plain minus sign. */
export const signedText = (s: string) => s.replace(/[−–—]/g, '-').replace(/[^\d.+-]/g, '')

/**
 * Number input holding a millimetre value. In inches it shows the converted value and keeps
 * what the user is typing as a draft, so "3." or "28.1" are not rewritten mid-keystroke.
 */
export function LenInput({ value, onValue, onBlur, cm, signed, ...rest }: Props) {
  const u = useUnits()
  const [draft, setDraft] = useState<string | null>(null)
  const n = value.trim() === '' ? null : Number(value)
  const plain = u.units === 'mm' && !cm
  // a draft counts only for the figure it stands for: one put right by a button is shown as it is now
  const shown = plain ? value : draft !== null && typedToMm(draft, u.units, cm) === value ? draft : (n === null || !Number.isFinite(n) ? value : cm ? bodyNum(u, n) : u.num(n))
  return (
    <input
      {...rest}
      type={signed ? 'text' : 'number'}
      inputMode={signed ? 'text' : 'decimal'}
      autoComplete="off"
      value={shown}
      onChange={(e) => {
        const s = signed ? signedText(e.target.value) : e.target.value
        if (!plain) setDraft(s)
        onValue(typedToMm(s, u.units, cm))
      }}
      onBlur={(e) => {
        setDraft(null)
        onBlur?.(e)
      }}
    />
  )
}
