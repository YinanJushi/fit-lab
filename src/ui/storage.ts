/** What is stored under this key, whatever it is; undefined when there is nothing readable. */
export function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : undefined
  } catch {
    return undefined
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage unavailable (private mode, blocked): the app still works without it
  }
}

/** Remove everything Fit Lab keeps in this browser (form, history, custom bikes). */
export function clearAll(): void {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('fitlab')) localStorage.removeItem(k)
  } catch {
    // nothing stored
  }
}
