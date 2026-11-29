import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defaultBrain, parseBrain } from './brain'

const CASE_FILE_KEYS = [
  'agency', 'letterType', 'summary', 'urgency', 'deadline', 'amount', 'explanation',
  'nextSteps', 'documents', 'glossary', 'consequencesIfIgnored', 'confidenceNotes',
]

test('parseBrain falls back per param', () => {
  const brain = parseBrain({ cloud_model: 'gemini-x', routing: '{bad json' })
  expect(brain.cloudModel).toBe('gemini-x')
  expect(brain.routing).toEqual(defaultBrain.routing)
  expect(brain.prompts).toEqual(defaultBrain.prompts)
})

test('parseBrain uses valid JSON params', () => {
  const routing = { chromeLocalLanguages: [], onDeviceMaxTokens: 100, charsPerToken: 3 }
  expect(parseBrain({ routing: JSON.stringify(routing) }).routing).toEqual({ ...routing, appleOnDeviceMaxTokens: 3000 })
})

test('parseBrain fills fields missing from an older remote value', () => {
  const old = { ...defaultBrain.redaction } as Partial<typeof defaultBrain.redaction>
  delete old.nameParticles
  const brain = parseBrain({ jurisdictions: JSON.stringify({ pt: { redaction: old, currency: 'XXX' } }) })
  expect(brain.redaction.nameParticles).toEqual(defaultBrain.redaction.nameParticles)
  expect(brain.jurisdiction.currency).toBe('XXX')
  expect(brain.jurisdiction.holidays).toEqual(defaultBrain.jurisdiction.holidays)
})

test('parseBrain ignores a value of the wrong type', () => {
  expect(parseBrain({ routing: '[1,2]', prompts_v2: '"x"', jurisdictions: '{"pt":[1]}' })).toEqual(defaultBrain)
})

test('default routing', () => {
  expect(defaultBrain.routing).toEqual({ chromeLocalLanguages: ['en', 'es', 'de', 'fr', 'ja'], onDeviceMaxTokens: 6000, charsPerToken: 4, appleOnDeviceMaxTokens: 3000 })
})

test('default cloud model', () => {
  expect(defaultBrain.cloudModel).toBe('gemini-3.5-flash-lite')
})

test('schema requires every CaseFile key', () => {
  expect(defaultBrain.caseFileSchema.required).toEqual(expect.arrayContaining(CASE_FILE_KEYS))
})

test('prompts name their inputs', () => {
  expect(defaultBrain.prompts.readLetter).toContain('{{letter}}')
  expect(defaultBrain.prompts.followUp).toContain('{{caseFile}}')
  expect(defaultBrain.prompts.followUp).toContain('{{question}}')
  expect(defaultBrain.prompts.reply).toContain('{{intent}}')
})

test('the resolved Portuguese brain names every Portuguese agency', () => {
  expect(defaultBrain.prompts.readLetter).toContain('official letters from Finanças (the tax authority), AIMA (the immigration agency), Segurança Social')
  expect(defaultBrain.prompts.readLetter).toContain('- agency is "financas", "aima", "seguranca_social", "ansr"')
  expect(defaultBrain.prompts.followUp).toContain('about an official Portuguese letter')
  expect(defaultBrain.prompts.reply).toContain('in European Portuguese (formal register, as used with Portuguese public services) to')
  for (const p of Object.values(defaultBrain.prompts)) expect(p).not.toMatch(/\{\{(intro|agencyRule|letterOrigin|replyLanguage)\}\}/)
  expect(defaultBrain.caseFileSchema).toMatchObject({ properties: { agency: { enum: ['financas', 'aima', 'seguranca_social', 'ansr', 'tribunal', 'imt', 'camara_municipal', 'sns', 'irn', 'other'] } } })
})

test('the legacy Remote Config prompts stay what builds before packs shipped with (they only know Finanças and AIMA)', () => {
  const legacy = JSON.parse(JSON.parse(readFileSync(resolve(process.cwd(), '../remoteconfig.template.json'), 'utf8')).parameters.prompts.defaultValue.value)
  expect(legacy.readLetter).toContain('You help immigrants in Portugal understand official letters from Finanças (the tax authority) and AIMA (the immigration agency).')
  expect(legacy.readLetter).toContain('- agency is "financas", "aima" or "other". If this is not an official letter from either')
  expect(legacy.readLetter).not.toContain('seguranca_social')
})

test('an unknown country falls back to Portugal', () => {
  expect(parseBrain({}, 'zz')).toEqual(defaultBrain)
})
