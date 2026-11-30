import { defaultBrain, parseBrain } from '../brain'
import { redact } from '../redact/redact'
import { letter, piiOf, SAMPLE_NAMES, samplesOf, squash } from '../../test/fixtures'
import type { CaseFile, Letter, RouteDecision } from '../types'
import { readLetter } from './readLetter'
import { askFollowUp } from './followUp'
import { buildReplyPrompt, draftReply } from './reply'
import { validateCaseFile } from './validate'
import { restore } from '../redact/restore'

const fake = vi.hoisted(() => ({
  calls: [] as { mode: string; prompt: string }[],
  modes: [] as string[],
  text: '',
  source: 'in_cloud' as string | undefined,
}))

vi.mock('firebase/ai', () => ({
  InferenceMode: { ONLY_ON_DEVICE: 'only_on_device', ONLY_IN_CLOUD: 'only_in_cloud', PREFER_ON_DEVICE: 'prefer_on_device', PREFER_IN_CLOUD: 'prefer_in_cloud' },
  getGenerativeModel: (_ai: unknown, params: { mode: string }) => {
    fake.modes.push(params.mode)
    return {
      generateContent: async (prompt: string) => {
        fake.calls.push({ mode: params.mode, prompt })
        return { response: { text: () => fake.text, inferenceSource: fake.source } }
      },
    }
  },
}))
vi.mock('../firebase', () => ({ initFirebase: () => ({ ai: {} }) }))

const brain = defaultBrain
const LOCAL: RouteDecision = { route: 'local', reason: 'Read on this device' }
const CLOUD: RouteDecision = { route: 'cloud_redacted', reason: 'Portuguese' }

const caseFile = (over: Partial<CaseFile> = {}): CaseFile => ({
  agency: 'financas', letterType: 'coima', summary: 'A fine for [NAME_1].', urgency: 'soon',
  deadline: { kind: 'relative', count: 15, unit: 'business_days', from: 'receiving this letter', sourceQuote: '15 dias úteis a contar da notificação' },
  amount: { value: 150, currency: 'EUR', sourceQuote: '€ 150,00' },
  explanation: 'x', nextSteps: ['Pay'], documents: [], glossary: [{ term: 'coima', meaning: 'fine' }],
  consequencesIfIgnored: 'y', confidenceNotes: '', ...over,
})

beforeEach(() => {
  fake.calls.length = 0
  fake.modes.length = 0
  fake.source = 'in_cloud'
  fake.text = JSON.stringify(caseFile())
})

test.each(SAMPLE_NAMES)('cloud read sends only redacted text (%s)', async (name) => {
  const text = letter(name)
  const out = await readLetter(text, redact(text, brain.redaction), CLOUD, brain)
  const sent = squash(fake.calls[0].prompt)
  for (const v of piiOf(name)) expect(sent).not.toContain(squash(v))
  expect(out.receipt?.sentText).toBe(fake.calls[0].prompt)
  expect(out.receipt?.kind).toBe('read')
})

test.each(samplesOf('es'))('Spain: cloud read sends only redacted text and keeps the agency (%s)', async (name) => {
  const es = parseBrain({}, 'es')
  const text = letter(name)
  fake.text = JSON.stringify(caseFile({ agency: 'aeat', letterType: 'requerimiento', amount: null, deadline: null }))
  const out = await readLetter(text, redact(text, es.redaction), CLOUD, es)
  const sent = squash(fake.calls[0].prompt)
  for (const v of piiOf(name)) expect(sent).not.toContain(squash(v))
  expect(sent).toContain('immigrants in Spain')
  expect(sent).not.toContain('Finanças')
  expect(out.caseFile.agency).toBe('aeat')
  expect((es.caseFileSchema.properties as { agency: { enum: string[] } }).agency.enum).toEqual(['aeat', 'seguridad_social', 'extranjeria', 'dgt', 'other'])
})

test('a Portuguese agency in a Spanish case file becomes other', async () => {
  const es = parseBrain({}, 'es')
  fake.text = JSON.stringify(caseFile({ agency: 'financas' }))
  const out = await readLetter('x', redact('x', es.redaction), CLOUD, es)
  expect(out.caseFile.agency).toBe('other')
})

test('cloud read uses ONLY_IN_CLOUD', async () => {
  const text = letter('financas-coima')
  await readLetter(text, redact(text, brain.redaction), CLOUD, brain)
  expect(fake.calls[0].mode).toBe('only_in_cloud')
})

test('local read uses ONLY_ON_DEVICE with the original text and no receipt', async () => {
  fake.source = 'on_device'
  const text = letter('financas-coima')
  const out = await readLetter(text, redact(text, brain.redaction), LOCAL, brain)
  expect(fake.calls[0].mode).toBe('only_on_device')
  expect(fake.calls[0].prompt).toContain('Oleksandr Kovalenko')
  expect(out.receipt).toBeUndefined()
  expect(out.source).toBe('on_device')
})

test('local read result is stored redacted', async () => {
  fake.source = 'on_device'
  fake.text = JSON.stringify(caseFile({ summary: 'A fine for Oleksandr Kovalenko, NIF 123456780.' }))
  const text = letter('financas-coima')
  const out = await readLetter(text, redact(text, brain.redaction), LOCAL, brain)
  expect(out.caseFile.summary).toBe('A fine for [NAME_1], NIF [NIF_1].')
})

test('no call ever uses a PREFER mode', async () => {
  const text = letter('financas-coima')
  const red = redact(text, brain.redaction)
  await readLetter(text, red, CLOUD, brain)
  await readLetter(text, red, LOCAL, brain)
  expect(fake.modes.every((m) => m === 'only_on_device' || m === 'only_in_cloud')).toBe(true)
})

test('drops deadline whose quote is not in the letter', async () => {
  fake.text = JSON.stringify(caseFile({ deadline: { kind: 'absolute', date: '2026-12-01', sourceQuote: 'até amanhã' } }))
  const text = letter('financas-coima')
  const out = await readLetter(text, redact(text, brain.redaction), CLOUD, brain)
  expect(out.caseFile.deadline).toBeNull()
})

test('keeps deadline whose quote is in the letter', async () => {
  const text = letter('financas-coima')
  const out = await readLetter(text, redact(text, brain.redaction), CLOUD, brain)
  expect(out.caseFile.deadline).toMatchObject({ kind: 'relative', count: 15 })
  expect(out.caseFile.amount).toMatchObject({ value: 150 })
})

test('accepts JSON wrapped in a code fence', async () => {
  fake.text = '```json\n' + JSON.stringify(caseFile()) + '\n```'
  const text = letter('financas-coima')
  const out = await readLetter(text, redact(text, brain.redaction), CLOUD, brain)
  expect(out.caseFile.letterType).toBe('coima')
})

describe('values must match their quotes (final review #5)', () => {
  const letterText = 'Pague € 150,00 no prazo de 15 dias úteis, até 15/12/2026. Total: € 1.234,56.'
  const v = (over: Partial<CaseFile>) => validateCaseFile(caseFile(over), letterText, brain.jurisdiction)

  test('drops an impossible date', () => {
    expect(v({ deadline: { kind: 'absolute', date: '2031-13-45', sourceQuote: 'até 15/12/2026' } }).deadline).toBeNull()
  })
  test('drops a date that contradicts its quote', () => {
    expect(v({ deadline: { kind: 'absolute', date: '2026-12-16', sourceQuote: 'até 15/12/2026' } }).deadline).toBeNull()
  })
  test('keeps a date that matches its quote', () => {
    expect(v({ deadline: { kind: 'absolute', date: '2026-12-15', sourceQuote: 'até 15/12/2026' } }).deadline).not.toBeNull()
  })
  test('drops a too-short quote', () => {
    expect(v({ deadline: { kind: 'absolute', date: '2026-12-15', sourceQuote: 'a' } }).deadline).toBeNull()
  })
  test('drops a count that is not in its quote', () => {
    expect(v({ deadline: { kind: 'relative', count: 90, unit: 'business_days', from: 'x', sourceQuote: '15 dias úteis' } }).deadline).toBeNull()
  })
  test('working days only when the letter says so: the unit follows the letter, not the model', () => {
    const unit = (text: string, unit: 'business_days' | 'calendar_days', sourceQuote: string) =>
      (validateCaseFile(caseFile({ deadline: { kind: 'relative', count: 10, unit, from: 'x', sourceQuote } }), text, brain.jurisdiction).deadline as { unit: string }).unit
    expect(unit('no prazo de 10 dias a contar da receção', 'business_days', '10 dias a contar da receção')).toBe('calendar_days')
    expect(unit('no prazo de 10 dias úteis a contar', 'calendar_days', '10 dias úteis')).toBe('business_days')
    expect(unit('no prazo de 10 dias úteis a contar', 'business_days', '10 dias')).toBe('business_days') // quote cut short
    expect(unit('en el plazo de 10 días hábiles', 'business_days', '10 días hábiles')).toBe('business_days')
  })
  test('drops an amount that is not in its quote', () => {
    expect(v({ amount: { value: 99999, currency: 'EUR', sourceQuote: '€ 150,00' } }).amount).toBeNull()
  })
  test('keeps amounts in Portuguese number format', () => {
    expect(v({ amount: { value: 1234.56, currency: 'EUR', sourceQuote: '€ 1.234,56' } }).amount).not.toBeNull()
  })
})

test('letterType that is not a plain id becomes other', () => {
  expect(validateCaseFile({ ...caseFile(), letterType: 'coima/../x' }, 'texto', brain.jurisdiction).letterType).toBe('other')
})

test('marks non-letters as other', () => {
  const cf = validateCaseFile({ ...caseFile(), agency: 'zzz' as never, urgency: 'whenever' as never }, 'texto', brain.jurisdiction)
  expect(cf.agency).toBe('other')
  expect(cf.urgency).toBe('info_only')
})

describe('a court letter is always urgent and leads with a lawyer (plan §3a)', () => {
  const lawyer = brain.jurisdiction.alwaysActNow!.find((r) => r.agency === 'tribunal')!.firstStep
  test('forces act_now and puts the lawyer step first, even when the model said info_only', () => {
    const cf = validateCaseFile({ ...caseFile(), agency: 'tribunal', letterType: 'citacao', urgency: 'info_only', nextSteps: ['Reply within 30 days'] }, 'texto', brain.jurisdiction)
    expect(cf.urgency).toBe('act_now')
    expect(cf.nextSteps).toEqual([lawyer, 'Reply within 30 days'])
    expect(lawyer).toMatch(/lawyer/)
  })
  test('never repeats the lawyer step', () => {
    const cf = validateCaseFile({ ...caseFile(), agency: 'tribunal', nextSteps: ['Gather the papers', lawyer] }, 'texto', brain.jurisdiction)
    expect(cf.nextSteps).toEqual([lawyer, 'Gather the papers'])
  })
  test('leaves other agencies alone', () => {
    const cf = validateCaseFile({ ...caseFile(), agency: 'seguranca_social', urgency: 'soon', nextSteps: ['Pay'] }, 'texto', brain.jurisdiction)
    expect(cf.urgency).toBe('soon')
    expect(cf.nextSteps).toEqual(['Pay'])
  })
})

test('source follows inferenceSource', async () => {
  fake.source = 'in_cloud'
  const text = letter('financas-coima')
  const out = await readLetter(text, redact(text, brain.redaction), LOCAL, brain)
  expect(out.source).toBe('in_cloud')
})

const storedLetter = (): Letter => {
  const text = letter('financas-coima')
  const red = redact(text, brain.redaction)
  return {
    id: 'l1', createdAt: 1, title: 'Coima', pages: [text], originalText: text, redaction: red,
    caseFile: caseFile({ summary: 'A fine for [NAME_1] about [PROCESS_1].' }), caseSource: 'in_cloud', doneSteps: [], qa: [],
  }
}

test('follow-up local uses the restored case file', async () => {
  fake.source = 'on_device'
  fake.text = 'You have 15 working days.'
  const out = await askFollowUp('How long do I have?', storedLetter(), LOCAL, brain)
  expect(fake.calls[0].mode).toBe('only_on_device')
  expect(fake.calls[0].prompt).toContain('Oleksandr Kovalenko')
  expect(out.receipt).toBeUndefined()
  expect(out.qa).toMatchObject({ question: 'How long do I have?', answer: 'You have 15 working days.', source: 'on_device' })
})

test('follow-up falls back to cloud with redacted case file only', async () => {
  fake.text = 'Yes, [NAME_1] can pay now.'
  const out = await askFollowUp('Can Oleksandr Kovalenko pay now?', storedLetter(), CLOUD, brain)
  const sent = squash(fake.calls[0].prompt)
  expect(fake.calls[0].mode).toBe('only_in_cloud')
  for (const v of piiOf('financas-coima')) expect(sent).not.toContain(squash(v))
  expect(sent).toContain('[NAME_1]')
  expect(out.qa.answer).toBe('Yes, Oleksandr Kovalenko can pay now.')
  expect(out.qa.question).toBe('Can Oleksandr Kovalenko pay now?')
  expect(out.receipt?.sentText).toBe(fake.calls[0].prompt)
})

test('reply draft is cloud, redacted, and restored locally', async () => {
  fake.text = JSON.stringify({ portuguese: '[NAME_1] solicita prorrogação do prazo.', english: '[NAME_1] asks for more time.' })
  const prompt = buildReplyPrompt('more_time', 'I was travelling', storedLetter(), brain)
  const out = await draftReply(prompt, brain)
  const sent = squash(fake.calls[0].prompt)
  expect(fake.calls[0].mode).toBe('only_in_cloud')
  expect(fake.calls[0].prompt).toBe(prompt.redacted)
  for (const v of piiOf('financas-coima')) expect(sent).not.toContain(squash(v))
  expect(out.portuguese).toBe('Oleksandr Kovalenko solicita prorrogação do prazo.')
  expect(out.english).toBe('Oleksandr Kovalenko asks for more time.')
  expect(out.receipt.kind).toBe('reply')
})

test('reply prompt seals a NIF typed in the note and names in any form', () => {
  const prompt = buildReplyPrompt('question', 'oleksandr kovalenko, NIF 245789111', storedLetter(), brain)
  expect(prompt.redacted.toLowerCase()).not.toContain('kovalenko')
  expect(prompt.redacted).not.toContain('245789111')
})

test('local read seals the name in any form before storing', async () => {
  fake.source = 'on_device'
  fake.text = JSON.stringify(caseFile({ summary: 'OLEKSANDR KOVALENKO must pay. Mr. kovalenko has 15 days.' }))
  const text = letter('financas-coima')
  const out = await readLetter(text, redact(text, brain.redaction), LOCAL, brain)
  expect(out.caseFile.summary.toLowerCase()).not.toContain('kovalenko')
  expect(restore(out.caseFile.summary, out.redaction.map)).toBe('OLEKSANDR KOVALENKO must pay. Mr. kovalenko has 15 days.')
})

test('cloud follow-up seals the name typed in another form', async () => {
  fake.text = 'Yes.'
  await askFollowUp('Can oleksandr kovalenko pay now?', storedLetter(), CLOUD, brain)
  expect(fake.calls[0].prompt.toLowerCase()).not.toContain('kovalenko')
})
