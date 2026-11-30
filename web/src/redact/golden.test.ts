// Writes/checks samples/redaction-golden.json (Portugal) and redaction-golden.<id>.json (other packs), the contract the iOS redaction port must match byte for byte.
// Regenerate after an intended redaction change: UPDATE_GOLDEN=1 npx vitest run src/redact/golden.test.ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defaultBrain } from '../brain'
import { packFor } from '../jurisdiction'
import { letter, SAMPLE_NAMES, samplesOf } from '../../test/fixtures'
import { addCustomRedaction, redact, sealKnown } from './redact'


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
  // OCR of a photographed two-column letterhead: labels damaged, columns glued onto one line.
  ocrTwoColumns: 'N.º de processo: AIMA-2026/0458812\nData d imento: 14/03/1991 Exmo: (s) Se(s)\neta oe ppeciame o: Bishnu Prasad Adhikari\ner: 259336718 Rua de São Bento, 220, R/C\n1200-821 Lisboa\n',
  // The live photo: the salutation is glued to the reference column, so the banner must not become the addressee.
  ocrGluedSalutation: 'SAMPLE — FICTIONAL LETTER\n\nN.º de processo: AIMA-2026/0458812 Exmo.(a) Sr.(a)\nData de nascimento: 14/03/1991 Bishnu Prasad Adhikari\nNIF: 259336718 Rua de São Bento, 220, R/C\n\n1200-821 Lisboa\nAssunto: Convocatória\n',
  ocrGluedSalutationBadNif: 'SAMPLE — FICTIONAL LETTER\n\nData de nascimento: 14/03/1991 Bishnu Prasad Adhikari\nNIF: 2593B6718 Rua de São Bento, 220, R/C\n1200-821 Lisboa\n',
  ocrPlateMisread: 'Matrícula: 45-Q7-87\no veículo com a matrícula 45-QZ-87, de que é titular\n',
  ocrEmailMisread: 'Email: m.hossain(a example.pt\nEmail: m.hossain(Qexample.pt\nEmail: m.hossain/@example.pt\n',
  ocrIbanS: 'IBAN registado para reembolsos: PTS0 0002 0123 1234 5678 9015 4\n',
  nearLabelTooFar: 'Data da reunião: 14/03/1991\n',
  labelWithoutAccent: 'Titulo de residencia n.º P123456789\n',
  // OCR'd an identifier's short code label wrong and added a digit ("NIF: 287553116").
  ocrShortCodeLabel: 'NIE: 2875531161\n',
  // A payment reference whose label OCR lost, digit groups alone on a line; a phone (3 groups) and an amount stay.
  // OCR garbled a short label into lowercase noise ("N.º de utente:" → "ré te:").
  ocrGarbledShortLabel: 'ré te: 487 152039\n',
  // OCR read digits into a label ("Data de nascimento:" → "Data de nascim 00:") and added one to the year.
  ocrDigitsInLabel: 'Data de nascim 00: 22/07/19891\n',
  ocrLoneSpacedReference: 'Centro Distrital\n400 123 456 789 012\nLigue 912 345 678 ou pague 1 234,56 euros.\n',
  // A reference whose label OCR lost, alone on its line.
  ocrLoneReference: 'Assunto: aviso\n2026GRC29150001234X\nO valor é 1.264,80 euros.\n',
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

const ES_INPUTS: Record<string, string> = {
  ...Object.fromEntries(samplesOf('es').map((n) => [`sample:${n}`, letter(n)])),
  dniNieUnlabelled: 'DNI 12345678Z y NIE X-1234567-L\n',
  phones: 'móvil 612 345 678, fijo 91 234 56 78, +34 934 567 890\n',
  postcodeOnlyBeforePlace: 'Importe 15000 euros.\nTeléfono de la oficina en Madrid.\n',
  postcodeInBody: 'Asunto: aviso\n\nSu oficina está en la calle Mayor, 28013 Madrid, y abre a las 9.\n',
  nussSlashes: 'NUSS: 28/12345678/90\n',
  matricula: 'Matrícula: 1234 BCD\n',
  donSalutation: 'Don Pedro van der Berg\nCalle Mayor, 1\n28013 Madrid\n\nEl Sr. Van der Berg debe pagar.\n',
  carrerNoSalutation: 'GENERALITAT\n\nJORDI PUJOL VIDAL\nCARRER DE BALMES, 10\n08007 BARCELONA\n\nAssumpte: avís\n',
  ibanEmailDob: 'IBAN ES91 2100 0418 4502 0005 1332, x@example.es\nFecha de nacimiento: 14/03/1991\n',
  expedienteWords: 'Expediente de extranjería n.º 080020260012345\n',
  ocrIbanS: 'IBAN ESS1 2100 0418 4502 0005 1332\n',
  ocrNearLabel: 'Fecha d nacimento: 14/03/1991\n',
  ocrTruncatedLabel: 'N.° de referenc : 202610023456789X\n',
  ocrLabelExtraLetter: 'Pasaportes Z1234567\n',
  // OCR garbled the address window, so only the body names the person.
  honorificDon: 'Ne de 1 2026 002340700 D. Mark Edward Thompson\n\nH rencia: Y\n\nSr. Thompson, le recordamos que puede pedir cita.\n',
  honorificFallback: 'N.I.E.: X9876543K Dña. ol Kevaleon\nña. Olena \'alen\n\nSra. Olena Kovalenko, si ya ha realizado el pago, ignore esta comunicación. La Sra. Kovalenko puede pedir cita.\n',
}

const ES_SEAL = [
  { name: 'anyCaseAccent', input: 'olena kovalenko, OLENA KOVALENKO y la Sra. Kovalenko', known: { '[NAME_1]': 'Olena Kovalenko', '[NIF_1]': 'X9876543K' } },
  { name: 'newNie', input: 'mi NIE es Y1234567X', known: { '[NAME_1]': 'Olena Kovalenko', '[NIF_1]': 'X9876543K' } },
]

const SETS = [
  { file: '../samples/redaction-golden.json', rules: defaultBrain.redaction, inputs: INPUTS, seal: SEAL, custom: CUSTOM },
  { file: '../samples/redaction-golden.es.json', rules: packFor('es').redaction, inputs: ES_INPUTS, seal: ES_SEAL, custom: [] as typeof CUSTOM },
]

function build({ rules, inputs, seal, custom }: (typeof SETS)[number]) {
  return {
    cases: Object.entries(inputs).map(([name, input]) => {
      const { redacted, map } = redact(input, rules)
      return { name, input, redacted, map }
    }),
    seal: seal.map(({ name, input, known }) => {
      const { redacted, map } = sealKnown(input, known, rules)
      return { name, input, known, redacted, map }
    }),
    custom: custom.map(({ name, input, phrase }) => {
      const { redacted, map } = addCustomRedaction(redact(input, rules), phrase)
      return { name, input, phrase, redacted, map }
    }),
  }
}

test.each(SETS)('golden file $file matches current redaction', (set) => {
  const file = resolve(process.cwd(), set.file)
  const golden = build(set)
  if (process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(golden, null, 2) + '\n')
  expect(existsSync(file)).toBe(true)
  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(golden)
})
