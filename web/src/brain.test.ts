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
  expect(parseBrain({ routing: JSON.stringify(routing) }).routing).toEqual(routing)
})

test('default routing', () => {
  expect(defaultBrain.routing).toEqual({ chromeLocalLanguages: ['en', 'es', 'de', 'fr', 'ja'], onDeviceMaxTokens: 6000, charsPerToken: 4 })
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
