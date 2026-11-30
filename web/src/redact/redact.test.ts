import { defaultBrain } from '../brain'
import { packFor } from '../jurisdiction'
import { letter, piiOf, SAMPLE_NAMES, samplesOf, squash } from '../../test/fixtures'
import { isValidNif } from './nif'
import { addCustomRedaction, redact, sealKnown } from './redact'
import { restore, restoreDeep } from './restore'

const rules = defaultBrain.redaction
const r = (text: string) => redact(text, rules)

test('isValidNif', () => {
  expect(isValidNif('123456789')).toBe(true)
  expect(isValidNif('123456780')).toBe(false)
})

test('there are thirteen Portuguese samples', () => {
  expect(SAMPLE_NAMES).toHaveLength(13)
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

describe('addressee layouts (final review #1)', () => {
  const sealed = (text: string, ...values: string[]) => {
    const out = r(text).redacted
    for (const v of values) expect(out).not.toContain(v)
    return out
  }

  test('block with no salutation', () => {
    sealed('AUTORIDADE TRIBUTÁRIA\n\nMARIA SANTOS\nRUA DO OURO, 10\n1000-001 LISBOA\n\nAssunto: aviso\n', 'MARIA', 'SANTOS', 'RUA DO OURO')
  })

  test('greeting "Exmo. Senhor," in the body is not taken as the name', () => {
    const out = sealed('MARIA SANTOS\nRua do Ouro, 10\n1000-001 Lisboa\n\nExmo. Senhor,\nVenho informar que o prazo termina.\n', 'MARIA', 'Rua do Ouro')
    expect(out).toContain('Venho informar que o prazo termina.')
  })

  test('"Exmo. Senhor" followed by a body sentence does not seal body words', () => {
    const out = r('Exmo. Senhor\nVenho por este meio informar que o prazo termina amanhã.\n').redacted
    expect(out).toContain('prazo')
  })

  test('"Exma. Sra. Maria Santos" captures the whole name only', () => {
    const red = r('Exma. Sra. Maria Santos\nRua do Ouro, 10\n1000-001 Lisboa\n')
    expect(red.map['[NAME_1]']).toBe('Maria Santos')
  })

  test('"Exmo(a). Senhor(a)" is recognised', () => {
    sealed('Exmo(a). Senhor(a)\nJoão Pereira\nRua A, 1\n2000-001 Santarém\n', 'João', 'Pereira', 'Rua A')
  })

  test('hyphenated and short name tokens recur sealed', () => {
    const out = r('Exmo. Senhor\nAna Al-Hassan Sá\nRua B, 2\n3000-001 Coimbra\n\nSr. Al-Hassan e a Sra. Ana e o Sr. Sá, de acordo.\n').redacted
    expect(out).not.toMatch(/Al-Hassan|\bAna\b|\bSá\b/)
    expect(out).toContain('de acordo')
  })
})

describe('NIF variants (final review #4)', () => {
  test.each([
    'Número de Identificação Fiscal: 123456780',
    'N.I.F.: 123456780',
    'NIPC: 123456780',
    'NIF:\n123456780',
    'NIF: 123 456 780',
    'NIF: 12345678O',
  ])('seals %j', (text) => {
    expect(r(text + '\n').redacted).toMatch(/\[NIF_1\]/)
  })

  test('label inside another word does not seal a number', () => {
    expect(r('manifesto 123456780\n').redacted).toContain('123456780')
  })
})

test('a date after the word "processo" is not taken as a process number', () => {
  expect(r('O processo até 15/12/2026 deve ser regularizado.\n').redacted).toContain('15/12/2026')
})

test('names with decomposed accents are sealed in both forms', () => {
  const out = r('Exmo. Senhor\nJosé Silva\nRua C, 3\n4000-001 Porto\n\nO Sr. José Silva e o Sr. José devem pagar.\n').redacted
  expect(out.normalize('NFC')).not.toMatch(/José|Silva/)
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

describe('sealKnown (final review #3)', () => {
  const map = { '[NAME_1]': 'João Silva', '[NIF_1]': '245789111' }

  test('seals known values in any case and accent form', () => {
    const out = sealKnown('joao silva, JOÃO SILVA e o Sr. Silva', map, rules)
    expect(out.redacted.toLowerCase()).not.toMatch(/silva|jo[ãa]o/)
    expect(restore(out.redacted, out.map)).toBe('joao silva, JOÃO SILVA e o Sr. Silva')
  })

  test('reuses existing keys for exact values', () => {
    expect(sealKnown('NIF 245789111 de João Silva', map, rules).redacted).toBe('NIF [NIF_1] de [NAME_1]')
  })

  test('seals a new NIF typed by the user', () => {
    const out = sealKnown('o meu NIF é 123456780', map, rules)
    expect(out.redacted).not.toContain('123456780')
    expect(out.map['[NIF_2]']).toBe('123456780')
  })

  test('leaves existing placeholders and plain words alone', () => {
    expect(sealKnown('Pagar até [NAME_1] amanhã', map, rules).redacted).toBe('Pagar até [NAME_1] amanhã')
  })
})

test('restoreDeep restores nested strings', () => {
  const map = { '[NAME_1]': 'Rahul' }
  expect(restoreDeep({ a: ['Hi [NAME_1]'], b: { c: '[NAME_1]' }, n: 3, z: null }, map))
    .toEqual({ a: ['Hi Rahul'], b: { c: 'Rahul' }, n: 3, z: null })
})

describe('Spain pack', () => {
  const es = packFor('es').redaction
  test('has three samples', () => expect(samplesOf('es')).toHaveLength(3))
  test.each(samplesOf('es'))('no PII survives in %s', (name) => {
    const out = squash(redact(letter(name), es).redacted)
    for (const value of piiOf(name)) expect(out).not.toContain(squash(value))
  })
  test.each(samplesOf('es'))('restore round-trips %s', (name) => {
    const r = redact(letter(name), es)
    expect(restore(r.redacted, r.map)).toBe(letter(name))
  })
  test.each(samplesOf('es'))('keeps amounts and dates in %s', (name) => {
    const out = redact(letter(name), es).redacted
    for (const m of letter(name).matchAll(/\d{1,3}(?:\.\d{3})*,\d{2} euros|\d{2}\/\d{2}\/\d{4}|\d+ días/g)) expect(out).toContain(m[0])
  })
  test('DNI, NIE and Spanish phones without a label', () => {
    const r = redact('DNI 12345678Z, NIE X-1234567-L, móvil 612 345 678, fijo 91 234 56 78.\n', es)
    expect(r.redacted).toBe('DNI [NIF_1], NIE [NIF_2], móvil [PHONE_1], fijo [PHONE_2].\n')
  })
  test('a five-digit number is a postcode only before a place name', () => {
    expect(redact('Importe 15000 euros\n', es).redacted).toBe('Importe 15000 euros\n')
    expect(redact('Asunto: aviso\n\nVive en la calle Mayor, 28013 Madrid\n', es).redacted).not.toContain('28013')
  })
  test('a Portuguese NIF checksum is not applied to Spanish numbers', () => {
    expect(redact('N.I.F.: 00000000T\n', es).redacted).toBe('N.I.F.: [NIF_1]\n')
  })
})

describe('OCR misreads found on the live site', () => {
  const out = (t: string) => redact(t, rules)
  test('a letterhead glued to the reference column does not make the banner the name', () => {
    const r = out('SAMPLE — FICTIONAL LETTER\n\nN.º de processo: AIMA-2026/0458812 Exmo.(a) Sr.(a)\nData de nascimento: 14/03/1991 Bishnu Prasad Adhikari\nNIF: 259336718 Rua de São Bento, 220, R/C\n\n1200-821 Lisboa\n')
    expect(r.map).toEqual({ '[PROCESS_1]': 'AIMA-2026/0458812', '[DOB_1]': '14/03/1991', '[NAME_1]': 'Bishnu Prasad Adhikari', '[NIF_1]': '259336718', '[ADDRESS_1]': 'Rua de São Bento, 220, R/C\n\n1200-821 Lisboa' })
  })
  test('a misread value glued in front of the street stays sealed with the address', () => {
    expect(out('SAMPLE — FICTIONAL LETTER\n\nData de nascimento: 14/03/1991 Bishnu Prasad Adhikari\nNIF: 2593B6718 Rua de São Bento, 220, R/C\n1200-821 Lisboa\n').redacted).not.toContain('6718')
  })
  test('a labelled plate with a misread letter', () => expect(out('Matrícula: 45-Q7-87\n').redacted).toBe('Matrícula: [PLATE_1]\n'))
  test('a labelled email with a misread @', () => expect(out('Email: m.hossain(a example.pt\n').redacted).toBe('Email: [EMAIL_1]\n'))
})
