import 'fake-indexeddb/auto'
import type { Letter, Receipt } from '../types'
import { deleteEverything, deleteLetter, getLetter, listLetters, saveLetter } from './letters'
import { addReceipt, listReceipts } from './receipts'

const mk = (id: string, createdAt: number) => ({ id, createdAt, title: id }) as Letter
const rc = (id: string, letterId: string, at: number): Receipt => ({ id, letterId, at, kind: 'read', model: 'm', sentText: 's' })

beforeEach(async () => { await deleteEverything() })

test('list newest first', async () => {
  await saveLetter(mk('a', 1))
  await saveLetter(mk('b', 2))
  expect((await listLetters()).map((l) => l.id)).toEqual(['b', 'a'])
})

test('getLetter returns a saved letter', async () => {
  await saveLetter(mk('a', 1))
  expect((await getLetter('a'))?.title).toBe('a')
  expect(await getLetter('nope')).toBeUndefined()
})

test('receipts are listed per letter, newest first', async () => {
  await addReceipt(rc('r1', 'a', 1))
  await addReceipt(rc('r2', 'a', 2))
  await addReceipt(rc('r3', 'b', 3))
  expect((await listReceipts('a')).map((r) => r.id)).toEqual(['r2', 'r1'])
})

test('deleteLetter removes its receipts', async () => {
  await saveLetter(mk('a', 1))
  await saveLetter(mk('b', 2))
  await addReceipt(rc('r1', 'a', 1))
  await addReceipt(rc('r2', 'b', 2))
  await deleteLetter('a')
  expect((await listLetters()).map((l) => l.id)).toEqual(['b'])
  expect(await listReceipts('a')).toEqual([])
  expect(await listReceipts('b')).toHaveLength(1)
})

test('deleteEverything empties both stores', async () => {
  await saveLetter(mk('a', 1))
  await addReceipt(rc('r1', 'a', 1))
  await deleteEverything()
  expect(await listLetters()).toEqual([])
  expect(await listReceipts('a')).toEqual([])
})
