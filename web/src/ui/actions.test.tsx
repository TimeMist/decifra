import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Ask } from './Ask'
import { Reply } from './Reply'
import { Receipts } from './Receipts'
import { Settings } from './Settings'
import type { CaseFile, Letter } from '../types'

const m = vi.hoisted(() => ({
  askFollowUp: vi.fn(),
  draftReply: vi.fn(),
  status: 'ready',
  saveLetter: vi.fn(),
  addReceipt: vi.fn(),
  deleteEverything: vi.fn(),
  receipts: [] as unknown[],
}))

vi.mock('../ai/followUp', () => ({ askFollowUp: m.askFollowUp }))
vi.mock('../ai/reply', async (orig) => ({ ...(await orig<object>()), draftReply: m.draftReply }))
vi.mock('../route/route', async (orig) => ({ ...(await orig<object>()), deviceStatus: async () => m.status }))
vi.mock('../store/receipts', () => ({ addReceipt: m.addReceipt, listReceipts: async () => m.receipts }))
vi.mock('../brain', async (orig) => {
  const real = await orig<typeof import('../brain')>()
  return { ...real, loadBrain: async () => real.defaultBrain }
})

const cf = { agency: 'financas', letterType: 'coima', summary: 'A fine for [NAME_1].', urgency: 'soon', deadline: null, amount: null, explanation: '', nextSteps: [], documents: [], glossary: [], consequencesIfIgnored: '', confidenceNotes: '' } as CaseFile
const letter: Letter = {
  id: 'l1', createdAt: 1, title: 'A fine', pages: ['t'], originalText: 'Pague, Oleksandr Kovalenko.',
  redaction: { redacted: 'Pague, [NAME_1].', map: { '[NAME_1]': 'Oleksandr Kovalenko' }, spans: [] },
  caseFile: cf, caseSource: 'in_cloud', doneSteps: [], qa: [],
}
vi.mock('../store/letters', () => ({ getLetter: async () => letter, saveLetter: m.saveLetter, deleteEverything: m.deleteEverything }))

beforeEach(() => {
  vi.clearAllMocks()
  m.status = 'ready'
  m.receipts = []
})

async function ask(q: string) {
  render(<Ask id="l1" />)
  await userEvent.type(await screen.findByLabelText('Your question'), q)
  await userEvent.click(screen.getByRole('button', { name: 'Ask' }))
}

test('follow-up answer shows its badge', async () => {
  m.askFollowUp.mockResolvedValue({ qa: { question: 'How long?', answer: '15 working days.', source: 'on_device', at: 1 } })
  await ask('How long?')
  expect(await screen.findByText('15 working days.')).toBeInTheDocument()
  expect(screen.getByText('On your device')).toBeInTheDocument()
  expect(m.askFollowUp.mock.calls[0][2].route).toBe('local')
  expect(m.saveLetter).toHaveBeenCalledWith(expect.objectContaining({ qa: [expect.objectContaining({ answer: '15 working days.' })] }))
})

test('follow-up retries in the cloud when the device fails', async () => {
  m.askFollowUp
    .mockRejectedValueOnce(new Error('BUSY'))
    .mockResolvedValueOnce({ qa: { question: 'How long?', answer: 'Fifteen.', source: 'in_cloud', at: 1 }, receipt: { kind: 'followup', model: 'm', sentText: 'p' } })
  await ask('How long?')
  expect(await screen.findByText('Fifteen.')).toBeInTheDocument()
  expect(m.askFollowUp.mock.calls[1][2].route).toBe('cloud_redacted')
  expect(m.addReceipt).toHaveBeenCalledWith(expect.objectContaining({ letterId: 'l1', sentText: 'p' }))
})

test('reply waits for Send', async () => {
  m.draftReply.mockResolvedValue({ portuguese: 'Venho por este meio…', english: 'I am writing…', receipt: { kind: 'reply', model: 'm', sentText: 'p' } })
  render(<Reply id="l1" />)
  await userEvent.click(await screen.findByLabelText('Ask for more time'))
  await userEvent.click(screen.getByRole('button', { name: 'Draft a reply' }))
  expect(await screen.findByText(/This is exactly what will be sent/)).toBeInTheDocument()
  expect(m.draftReply).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Send to draft the reply' }))
  expect(await screen.findByText('Venho por este meio…')).toBeInTheDocument()
  expect(m.draftReply.mock.calls[0][0].redacted).toContain('ask for more time')
  expect(m.draftReply.mock.calls[0][0].redacted).not.toContain('Kovalenko')
  expect(m.addReceipt).toHaveBeenCalled()
})

test('receipts list shows exact sent text', async () => {
  m.receipts = [{ id: 'r1', letterId: 'l1', at: 1, kind: 'read', model: 'gemini-x', sentText: 'Leia isto, [NAME_1].' }]
  render(<Receipts id="l1" />)
  expect(await screen.findByText(/Leia isto,/)).toBeInTheDocument()
  expect(screen.getByText('your name')).toBeInTheDocument()
  expect(screen.getByText(/gemini-x/)).toBeInTheDocument()
})

test('receipts empty state', async () => {
  render(<Receipts id="l1" />)
  expect(await screen.findByText('Nothing from this letter has left your device.')).toBeInTheDocument()
})

test('delete everything clears the list after confirm', async () => {
  vi.stubGlobal('confirm', () => true)
  m.deleteEverything.mockResolvedValue(undefined)
  render(<Settings />)
  await userEvent.click(screen.getByRole('button', { name: 'Delete everything' }))
  await waitFor(() => expect(m.deleteEverything).toHaveBeenCalled())
  expect(await screen.findByText('Everything is deleted from this device.')).toBeInTheDocument()
  vi.unstubAllGlobals()
})
