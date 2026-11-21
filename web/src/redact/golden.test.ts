// Writes/checks samples/redaction-golden.json, the contract the iOS redaction port must match byte for byte.
// Regenerate after an intended redaction change: UPDATE_GOLDEN=1 npx vitest run src/redact/golden.test.ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defaultBrain } from '../brain'
import { letter, SAMPLE_NAMES } from '../../test/fixtures'
import { addCustomRedaction, redact, sealKnown } from './redact'

const rules = defaultBrain.redaction
const file = resolve(process.cwd(), '../samples/redaction-golden.json')

const INPUTS: Record<string, string> = {
  ...Object.fromEntries(SAMPLE_NAMES.map((n) => [`sample:${n}`, letter(n)])),
  labelledBadNif: 'NIF: 123456780\n',
  unlabelledValidNif: 'o número 245789111 consta\n',
  unlabelledBadNif: 'Montante 123456780\n',
  recurringName: 'Exmo. Senhor\nJOÃO SILVA\nRua Direita, 1\n1000-001 Lisboa\n\nCaro Sr. João Silva, o senhor silva e o Sr. Joao devem responder.\n',
  ocrBlankLines: 'Exmo. Senhor\n\nOleksandr Kovalenko\n\nAvenida da Boavista, 1500, 2.º\n\n4100-114 Porto\n\nNIF: 123456780\n',
  noSalutation: 'AUTORIDADE TRIBUTÁRIA\n\nMARIA SANTOS\nRUA DO OURO, 10\n1000-001 LISBOA\n\nAssunto: aviso\n',
  greetingInBody: 'MARIA SANTOS\nRua do Ouro, 10\n1000-001 Lisboa\n\nExmo. Senhor,\nVenho informar que o prazo termina.\n',
  salutationThenSentence: 'Exmo. Senhor\nVenho por este meio informar que o prazo termina amanhã.\n',
  exmaSra: 'Exma. Sra. Maria Santos\nRua do Ouro, 10\n1000-001 Lisboa\n',
  exmoA: 'Exmo(a). Senhor(a)\nJoão Pereira\nRua A, 1\n2000-001 Santarém\n',
  hyphenShortTokens: 'Exmo. Senhor\nAna Al-Hassan Sá\nRua B, 2\n3000-001 Coimbra\n\nSr. Al-Hassan e a Sra. Ana e o Sr. Sá, de acordo.\n',
  nifFullLabel: 'Número de Identificação Fiscal: 123456780\n',
  nifDotted: 'N.I.F.: 123456780\n',
  nipc: 'NIPC: 123456780\n',
  nifNextLine: 'NIF:\n123456780\n',
  nifSpaced: 'NIF: 123 456 780\n',
  nifLetterO: 'NIF: 12345678O\n',
  labelInsideWord: 'manifesto 123456780\n',
  dateAfterProcesso: 'O processo até 15/12/2026 deve ser regularizado.\n',
  keepsAmounts: 'Autoridade Tributária: pagar € 1.234,56 até 15/12/2026.\n',
  samePlaceholder: 'NIF: 245789111 e depois 245789111\n',
  ibanPhoneEmailDob: 'IBAN PT50 0002 0123 1234 5678 9015 4, tel. +351 934 567 890, x@example.pt\nData de nascimento: 14/03/1991\n',
  // Parity cases for the Swift port (iOS plan Review Focus #3).
  decomposedAccent: 'Exmo. Senhor\nJosé Silva\nRua C, 3\n4000-001 Porto\n\nO Sr. José Silva deve pagar.\n',
  emojiBeforeNif: '📄 NIF: 245789111 📄\n',
  ordinalAsO: 'N.o de contribuinte: 245789111\n',
  // JS \b and \w are ASCII-only; ICU's are Unicode. These pin the JS meaning.
  asciiWordBoundary: 'nº245789111 e joão@x.pt\n',
}

const SEAL = [
  { name: 'anyCaseAccent', input: 'joao silva, JOÃO SILVA e o Sr. Silva', known: { '[NAME_1]': 'João Silva', '[NIF_1]': '245789111' } },
  { name: 'exactKeys', input: 'NIF 245789111 de João Silva', known: { '[NAME_1]': 'João Silva', '[NIF_1]': '245789111' } },
  { name: 'newNif', input: 'o meu NIF é 123456780', known: { '[NAME_1]': 'João Silva', '[NIF_1]': '245789111' } },
  { name: 'keepsPlaceholders', input: 'Pagar até [NAME_1] amanhã', known: { '[NAME_1]': 'João Silva', '[NIF_1]': '245789111' } },
]

const CUSTOM = [
  { name: 'everyOccurrence', input: 'A Quinta do Lago e a quinta do lago.\n', phrase: 'Quinta do Lago' },
  { name: 'keepsExisting', input: 'NIF: 245789111 Lago\n', phrase: 'lago' },
]

function build() {
  return {
    cases: Object.entries(INPUTS).map(([name, input]) => {
      const { redacted, map } = redact(input, rules)
      return { name, input, redacted, map }
    }),
    seal: SEAL.map(({ name, input, known }) => {
      const { redacted, map } = sealKnown(input, known, rules)
      return { name, input, known, redacted, map }
    }),
    custom: CUSTOM.map(({ name, input, phrase }) => {
      const { redacted, map } = addCustomRedaction(redact(input, rules), phrase)
      return { name, input, phrase, redacted, map }
    }),
  }
}

test('golden file matches current redaction', () => {
  const golden = build()
  if (process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(golden, null, 2) + '\n')
  expect(existsSync(file)).toBe(true)
  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(golden)
})
