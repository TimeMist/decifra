import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddLetter } from './AddLetter'
import { RouteBadge } from './RouteBadge'
import type { CaseFile } from '../types'

const m = vi.hoisted(() => ({
  readLetter: vi.fn(),
  status: 'unavailable' as string,
  language: 'pt',
  saveLetter: vi.fn(),
  addReceipt: vi.fn(),
}))

vi.mock('../ai/readLetter', () => ({ readLetter: m.readLetter }))
vi.mock('../route/route', async (orig) => ({ ...(await orig<object>()), deviceStatus: async () => { if (m.status === 'boom') throw new Error('boom'); return m.status } }))
vi.mock('../route/language', () => ({ detectLanguage: async () => m.language }))
vi.mock('../store/letters', () => ({ saveLetter: m.saveLetter }))
vi.mock('../store/receipts', () => ({ addReceipt: m.addReceipt }))
vi.mock('../brain', async (orig) => {
  const real = await orig<typeof import('../brain')>()
  return { ...real, loadBrain: async () => real.defaultBrain }
})

const cf = { agency: 'financas', letterType: 'coima', summary: 's', urgency: 'soon', deadline: null, amount: null, explanation: '', nextSteps: [], documents: [], glossary: [], consequencesIfIgnored: '', confidenceNotes: '' } as CaseFile

beforeEach(() => {
  vi.clearAllMocks()
  m.readLetter.mockImplementation(async (_t: string, redaction: unknown) => ({ caseFile: cf, redaction, source: 'in_cloud', receipt: { kind: 'read', model: 'm', sentText: 'p' } }))
  m.status = 'unavailable'
  m.language = 'pt'
})

async function pasteAndContinue(text: string) {
  render(<AddLetter />)
  await userEvent.click(screen.getByRole('button', { name: 'Paste the text instead' }))
  await userEvent.type(screen.getByLabelText('Letter text'), text)
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
}

test('cloud read waits for Send', async () => {
  await pasteAndContinue('NIF: 245789111 deve pagar.')
  expect(await screen.findByText(/This is exactly what will be sent/)).toBeInTheDocument()
  expect(screen.queryByText('245789111')).not.toBeInTheDocument()
  expect(m.readLetter).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Send with my details hidden' }))
  await waitFor(() => expect(m.readLetter).toHaveBeenCalledTimes(1))
  expect(m.readLetter.mock.calls[0][2].route).toBe('cloud_redacted')
  await waitFor(() => expect(m.saveLetter).toHaveBeenCalled())
  expect(m.addReceipt).toHaveBeenCalled()
})

test('tapping a word redacts it before sending', async () => {
  await pasteAndContinue('Moro na Quinta do Lago.')
  await userEvent.click(await screen.findByRole('button', { name: 'Hide “Lago”' }))
  await userEvent.click(screen.getByRole('button', { name: 'Send with my details hidden' }))
  await waitFor(() => expect(m.readLetter).toHaveBeenCalled())
  const red = m.readLetter.mock.calls[0][1]
  expect(red.redacted).not.toContain('Lago')
  expect(Object.values(red.map)).toContain('Lago')
})

test('gate warns when no name was found', async () => {
  await pasteAndContinue('Deve pagar a coima.')
  expect(await screen.findByText(/We couldn't find your name/)).toBeInTheDocument()
})

test('gate does not warn when the name was sealed', async () => {
  await pasteAndContinue('Exmo. Senhor\nMaria Santos\nRua do Ouro, 1\n1000-001 Lisboa\n')
  await screen.findByText(/This is exactly what will be sent/)
  expect(screen.queryByText(/We couldn't find your name/)).not.toBeInTheDocument()
})

test('an error while preparing shows a message instead of hanging', async () => {
  m.status = 'boom'
  await pasteAndContinue('x')
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't be prepared/)
})

test('local read skips the gate', async () => {
  m.status = 'ready'
  m.language = 'en'
  m.readLetter.mockImplementation(async (_t: string, redaction: unknown) => ({ caseFile: cf, redaction, source: 'on_device' }))
  await pasteAndContinue('Dear resident, your permit expires soon.')
  await waitFor(() => expect(m.readLetter).toHaveBeenCalled())
  expect(m.readLetter.mock.calls[0][2].route).toBe('local')
  expect(screen.queryByRole('button', { name: 'Send with my details hidden' })).not.toBeInTheDocument()
  expect(m.addReceipt).not.toHaveBeenCalled()
})

test('RouteBadge shows "Cloud, redacted"', () => {
  render(<RouteBadge source="in_cloud" />)
  expect(screen.getByText('Online, details hidden')).toBeInTheDocument()
})

test('RouteBadge shows "On this device"', () => {
  render(<RouteBadge source="on_device" reason="Answered on this device" />)
  expect(screen.getByText('On your device')).toBeInTheDocument()
})
