import { fireEvent, render, screen } from '@testing-library/react'
import { LetterView } from './LetterView'
import type { CaseFile, Letter } from '../types'

const m = vi.hoisted(() => ({ letter: undefined as Letter | undefined, saveLetter: vi.fn() }))
vi.mock('../store/letters', () => ({ getLetter: async () => m.letter, saveLetter: m.saveLetter, deleteLetter: vi.fn() }))
vi.mock('../catalogue', () => ({ getCatalogueEntry: async () => null }))

const base: CaseFile = {
  agency: 'financas', letterType: 'coima', summary: 'A fine for [NAME_1].', urgency: 'soon',
  deadline: null, amount: null, explanation: 'You did not file on time.', nextSteps: ['Pay the fine'], documents: ['The notice'],
  glossary: [{ term: 'coima', meaning: 'fine' }], consequencesIfIgnored: 'More costs.', confidenceNotes: '',
}

const mk = (cf: Partial<CaseFile>): Letter => ({
  id: 'l1', createdAt: 1, title: 'A fine', pages: ['texto'], originalText: 'Pague a coima, Oleksandr Kovalenko.',
  redaction: { redacted: 'Pague a coima, [NAME_1].', map: { '[NAME_1]': 'Oleksandr Kovalenko' }, spans: [] },
  caseFile: { ...base, ...cf }, caseSource: 'in_cloud', doneSteps: [], qa: [],
})

test('shows disclaimer', async () => {
  m.letter = mk({})
  render(<LetterView id="l1" />)
  expect(await screen.findByText('This is an explanation, not legal advice. Check with the agency.')).toBeInTheDocument()
})

test('missing deadline shows "Not found in the letter"', async () => {
  m.letter = mk({})
  render(<LetterView id="l1" />)
  expect(await screen.findAllByText('Not found in the letter')).not.toHaveLength(0)
})

test('relative deadline shows no date until received date entered', async () => {
  m.letter = mk({ deadline: { kind: 'relative', count: 15, unit: 'business_days', from: 'receiving this letter', sourceQuote: '15 dias úteis a contar da notificação' } })
  render(<LetterView id="l1" />)
  expect(await screen.findByText(/15 dias úteis a contar da notificação/)).toBeInTheDocument()
  expect(screen.queryByText('15 Dec 2026')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('When did you receive this letter?'), { target: { value: '2026-11-20' } })
  expect(await screen.findByText('15 Dec 2026')).toBeInTheDocument()
  expect(screen.getByText('Estimate — confirm with the agency')).toBeInTheDocument()
})

test('relative deadline counted from another event offers no arrival-date estimate', async () => {
  m.letter = mk({ deadline: { kind: 'relative', count: 30, unit: 'calendar_days', from: 'the expiration date of the title', sourceQuote: 'nos 30 dias anteriores ao termo da validade do título' } })
  render(<LetterView id="l1" />)
  expect(await screen.findByText(/nos 30 dias anteriores/)).toBeInTheDocument()
  expect(screen.queryByLabelText('When did you receive this letter?')).not.toBeInTheDocument()
  expect(screen.getByText(/check the date it counts from/)).toBeInTheDocument()
})

test('absolute deadline shows the date and the quote', async () => {
  m.letter = mk({ deadline: { kind: 'absolute', date: '2026-12-15', sourceQuote: 'até 15/12/2026' } })
  render(<LetterView id="l1" />)
  expect(await screen.findByText('15 Dec 2026')).toBeInTheDocument()
  expect(screen.getByText(/até 15\/12\/2026/)).toBeInTheDocument()
})

test('shows not-a-letter notice', async () => {
  m.letter = mk({ agency: 'other' })
  render(<LetterView id="l1" />)
  expect(await screen.findByText("This doesn't look like an official letter from Finanças, AIMA, Segurança Social, ANSR or a court.")).toBeInTheDocument()
})

test('shows real values, not placeholders', async () => {
  m.letter = mk({})
  render(<LetterView id="l1" />)
  expect(await screen.findByText('A fine for Oleksandr Kovalenko.')).toBeInTheDocument()
  expect(screen.queryByText(/\[NAME_1\]/)).not.toBeInTheDocument()
})

test('checking a step saves it', async () => {
  m.letter = mk({})
  render(<LetterView id="l1" />)
  fireEvent.click(await screen.findByLabelText('Pay the fine'))
  expect(m.saveLetter).toHaveBeenCalledWith(expect.objectContaining({ doneSteps: [0] }))
})
