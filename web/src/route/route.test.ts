import { defaultBrain } from '../brain'
import { deviceStatus, estimateTokens, routeFollowUp, routeRead } from './route'
import { detectLanguage } from './language'

const r = defaultBrain.routing

test('Portuguese letter goes to cloud', () => {
  expect(routeRead({ language: 'pt', tokens: 800, deviceReady: true }, r))
    .toEqual({ route: 'cloud_redacted', reason: "Portuguese isn't supported by this browser's on-device model" })
})

test('English letter stays local', () => {
  expect(routeRead({ language: 'en', tokens: 800, deviceReady: true }, r).route).toBe('local')
})

test('Portuguese stays local when enabled in routing', () => {
  expect(routeRead({ language: 'pt', tokens: 800, deviceReady: true }, { ...r, chromeLocalLanguages: ['pt'] }).route).toBe('local')
})

test('device not ready', () => {
  expect(routeRead({ language: 'en', tokens: 800, deviceReady: false }, r))
    .toEqual({ route: 'cloud_redacted', reason: "The on-device model isn't available on this computer" })
})

test('too long for device', () => {
  expect(routeRead({ language: 'en', tokens: 7000, deviceReady: true }, r))
    .toEqual({ route: 'cloud_redacted', reason: 'Too long for the on-device model' })
})

test('follow-up local when it fits', () => {
  expect(routeFollowUp({ tokens: 1200, deviceReady: true }, r).route).toBe('local')
})

test('follow-up cloud when too long', () => {
  expect(routeFollowUp({ tokens: 7000, deviceReady: true }, r))
    .toEqual({ route: 'cloud_redacted', reason: 'Too long for the on-device model' })
})

test('follow-up cloud when device not ready', () => {
  expect(routeFollowUp({ tokens: 100, deviceReady: false }, r).route).toBe('cloud_redacted')
})

test('estimateTokens uses chars per token', () => {
  expect(estimateTokens('x'.repeat(10), r)).toBe(3)
})

test('deviceStatus is unavailable without the Prompt API', async () => {
  expect(await deviceStatus()).toBe('unavailable')
})

test('deviceStatus maps available to ready', async () => {
  vi.stubGlobal('LanguageModel', { availability: async () => 'available' })
  expect(await deviceStatus()).toBe('ready')
  vi.unstubAllGlobals()
})

test('detectLanguage falls back to pt without a detector', async () => {
  expect(await detectLanguage('Hello there')).toBe('pt')
})

test('detectLanguage uses the Chrome detector when present', async () => {
  vi.stubGlobal('LanguageDetector', { create: async () => ({ detect: async () => [{ detectedLanguage: 'de', confidence: 0.9 }] }) })
  expect(await detectLanguage('Sehr geehrte')).toBe('de')
  vi.unstubAllGlobals()
})
