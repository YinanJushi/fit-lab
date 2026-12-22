// Size labels come from each maker's own chart in many spellings ("xs", "47CM", "51 cm", "450").
// The label stays as the key everywhere; this only tidies it for display.
export function sizeLabel(raw: string): string {
  let s = raw.trim().replace(/\s+/g, ' ')
  // all-lowercase letter sizes: xs, s, m, ml, xl, xxl …
  if (/^[a-z/]+$/.test(s)) s = s.toUpperCase()
  // "47CM", "47 cm", "47 Cm" -> "47cm"
  s = s.replace(/(\d)\s*cm\b/gi, '$1cm')
  // a bare three-digit number is a seat-tube length in millimetres (440, 470, 520 …)
  if (/^\d{3}$/.test(s) && +s >= 380 && +s <= 650) s = `${s}mm`
  return s
}

/** For buttons and headlines: the bare number, without the unit some makers print after it. */
export const shortSize = (label: string): string => sizeLabel(label).replace(/(\d)\s*(?:mm|cm)$/i, '$1')
