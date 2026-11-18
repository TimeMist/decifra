import type { RouteDecision, RoutingRules } from '../types'

export type DeviceStatus = 'ready' | 'downloadable' | 'downloading' | 'unavailable'

interface PromptApi { availability(o?: unknown): Promise<string> }

/** Same create options the app's on-device model uses: English in, English out. */
export const DEVICE_CREATE_OPTIONS = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

export async function deviceStatus(): Promise<DeviceStatus> {
  const api = (globalThis as { LanguageModel?: PromptApi }).LanguageModel
  if (!api) return 'unavailable'
  try {
    const a = await api.availability(DEVICE_CREATE_OPTIONS)
    return a === 'available' ? 'ready' : a === 'downloadable' || a === 'downloading' ? a : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

export const estimateTokens = (text: string, r: RoutingRules) => Math.ceil(text.length / r.charsPerToken)

const languageName = (code: string) => new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code

const NOT_READY = "The on-device model isn't available on this computer"
const TOO_LONG = 'Too long for the on-device model'

export function routeRead(i: { language: string; tokens: number; deviceReady: boolean }, r: RoutingRules): RouteDecision {
  if (!i.deviceReady) return { route: 'cloud_redacted', reason: NOT_READY }
  if (!r.chromeLocalLanguages.includes(i.language)) {
    return { route: 'cloud_redacted', reason: `${languageName(i.language)} isn't supported by this browser's on-device model` }
  }
  if (i.tokens > r.onDeviceMaxTokens) return { route: 'cloud_redacted', reason: TOO_LONG }
  return { route: 'local', reason: 'Read on this device' }
}

export function routeFollowUp(i: { tokens: number; deviceReady: boolean }, r: RoutingRules): RouteDecision {
  if (!i.deviceReady) return { route: 'cloud_redacted', reason: NOT_READY }
  if (i.tokens > r.onDeviceMaxTokens) return { route: 'cloud_redacted', reason: TOO_LONG }
  return { route: 'local', reason: 'Answered on this device' }
}
