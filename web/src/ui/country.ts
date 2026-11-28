import { bundledPacks, DEFAULT_COUNTRY } from '../jurisdiction'

const KEY = 'decifra.country'

/** Where the user lives: the pack used for letters they add. A per-browser convenience, so storage may fail. */
export function getCountry(): string {
  try {
    const v = localStorage.getItem(KEY)
    return v && v in bundledPacks ? v : DEFAULT_COUNTRY
  } catch {
    return DEFAULT_COUNTRY
  }
}

export function setCountry(id: string) {
  try { localStorage.setItem(KEY, id) } catch { /* private mode: the choice lasts this page only */ }
}
