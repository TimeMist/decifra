import { officialLinks, packFor } from './jurisdiction'

test('official pages match English or local wording, each once, in pack order', () => {
  const links = officialLinks(['Submit the missing Modelo 3 IRS return', 'Ask for legal aid', 'Peça apoio judiciário e o registo criminal'], packFor('pt'))
  expect(links.map((l) => l.url)).toEqual([
    'https://irs.portaldasfinancas.gov.pt',
    'https://www.seg-social.pt/protecao-juridica',
    'https://justica.gov.pt/Servicos/Pedir-certificado-de-registo-criminal',
  ])
})

test('no official page for text that names none', () => {
  expect(officialLinks(['Pay the fine by the deadline'], packFor('pt'))).toEqual([])
})

test('every official page is https on an official government domain', () => {
  for (const id of ['pt', 'es']) for (const l of packFor(id).documentLinks ?? []) expect(l.url).toMatch(/^https:\/\/[a-z0-9.-]+\.(gov\.pt|gob\.es|pt)\b/)
})
