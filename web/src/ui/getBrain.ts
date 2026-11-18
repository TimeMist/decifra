import { loadBrain } from '../brain'
import type { Brain } from '../types'

let brain: Promise<Brain> | undefined
export const getBrain = () => (brain ??= loadBrain())
