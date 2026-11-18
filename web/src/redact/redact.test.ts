import { defaultBrain } from '../brain'
import { letter, piiOf, SAMPLE_NAMES, squash } from '../../test/fixtures'
import { isValidNif } from './nif'
import { addCustomRedaction, redact } from './redact'
import { restore, restoreDeep } from './restore'

const rules = defaultBrain.redaction
const r = (text: string) => redact(text, rules)

test('isValidNif', () => {
  expect(isValidNif('123456789')).toBe(true)
  expect(isValidNif('123456780')).toBe(false)
})

test('there are six samples', () => {
  expect(SAMPLE_NAMES).toHaveLength(6)
})

test.each(SAMPLE_NAMES)('no PII survives in %s', (name) => {
  const out = squash(r(letter(name)).redacted)
  for (const value of piiOf(name)) expect(out).not.toContain(squash(value))
})

test.each(SAMPLE_NAMES)('restore round-trips %s', (name) => {
  const text = letter(name)
  const red = r(text)
  expect(restore(red.redacted, red.map)).toBe(text)
})

test('redacts labelled NIF even when checksum fails', () => {
  const out = r('NIF: 123456780\n').redacted
  expect(out).toContain('[NIF_1]')
  expect(out).not.toContain('123456780')
})

test('redacts unlabelled NIF with valid checksum', () => {
  expect(r('o número 245789111 consta\n').redacted).toBe('o número [NIF_1] consta\n')
})

test('does not redact unlabelled 9-digit number with invalid checksum', () => {
  expect(r('Montante 123456780\n').redacted).toBe('Montante 123456780\n')
})

test('redacts recurring name in any case and accent form', () => {
  const text = 'Exmo. Senhor\nJOÃO SILVA\nRua Direita, 1\n1000-001 Lisboa\n\nCaro Sr. João Silva, o senhor silva e o Sr. Joao devem responder.\n'
  const out = r(text).redacted
  expect(out.toLowerCase()).not.toMatch(/jo[ãa]o|silva/)
  expect(restore(out, r(text).map)).toBe(text)
})

test('redacts addressee block with OCR blank lines', () => {
  const text = 'Exmo. Senhor\n\nOleksandr Kovalenko\n\nAvenida da Boavista, 1500, 2.º\n\n4100-114 Porto\n\nNIF: 123456780\n'
  const out = r(text).redacted
  expect(out).toBe('Exmo. Senhor\n\n[NAME_1]\n\n[ADDRESS_1]\n\nNIF: [NIF_1]\n')
})

test('keeps amounts, dates and agency names', () => {
  const text = 'Autoridade Tributária: pagar € 1.234,56 até 15/12/2026.\n'
  expect(r(text).redacted).toBe(text)
})

test('same value same placeholder', () => {
  const out = r('NIF: 245789111 e depois 245789111\n').redacted
  expect(out).toBe('NIF: [NIF_1] e depois [NIF_1]\n')
})

test('redacts IBAN, phone, email and date of birth', () => {
  const out = r('IBAN PT50 0002 0123 1234 5678 9015 4, tel. +351 934 567 890, x@example.pt\nData de nascimento: 14/03/1991\n').redacted
  expect(out).toBe('IBAN [IBAN_1], tel. [PHONE_1], [EMAIL_1]\nData de nascimento: [DOB_1]\n')
})

test('spans point at placeholders in the redacted text', () => {
  const red = r('NIF: 245789111\n')
  expect(red.spans).toEqual([{ placeholder: '[NIF_1]', kind: 'NIF', start: 5, end: 12 }])
})

test('addCustomRedaction redacts every occurrence', () => {
  const red = addCustomRedaction(r('A Quinta do Lago e a quinta do lago.\n'), 'Quinta do Lago')
  expect(red.redacted).toBe('A [CUSTOM_1] e a [CUSTOM_2].\n')
  expect(restore(red.redacted, red.map)).toBe('A Quinta do Lago e a quinta do lago.\n')
})

test('addCustomRedaction keeps existing placeholders', () => {
  const red = addCustomRedaction(r('NIF: 245789111 Lago\n'), 'lago')
  expect(red.redacted).toBe('NIF: [NIF_1] [CUSTOM_1]\n')
  expect(red.spans.map((s) => s.kind)).toEqual(['NIF', 'CUSTOM'])
})

test('restoreDeep restores nested strings', () => {
  const map = { '[NAME_1]': 'Rahul' }
  expect(restoreDeep({ a: ['Hi [NAME_1]'], b: { c: '[NAME_1]' }, n: 3, z: null }, map))
    .toEqual({ a: ['Hi Rahul'], b: { c: 'Rahul' }, n: 3, z: null })
})
