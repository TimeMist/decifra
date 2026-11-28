import { loadBrain } from '../brain'
import type { Brain } from '../types'

const brains = new Map<string, Promise<Brain>>()

/** The brain for one jurisdiction pack. Pass `letter.country ?? 'pt'` for a saved letter, never the current setting. */
export function getBrain(country: string): Promise<Brain> {
  if (!brains.has(country)) brains.set(country, loadBrain(country))
  return brains.get(country)!
}
