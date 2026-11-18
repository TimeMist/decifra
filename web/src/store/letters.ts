import { clear, createStore, del, get, set, values } from 'idb-keyval'
import type { Letter } from '../types'
import { clearReceipts, deleteReceiptsOf } from './receipts'

// Letters, placeholder maps and case files live only in this browser's IndexedDB.
const store = createStore('decifra-letters', 'letters')

export const saveLetter = (l: Letter) => set(l.id, l, store)
export const getLetter = (id: string) => get<Letter>(id, store)
export const listLetters = async () => (await values<Letter>(store)).sort((a, b) => b.createdAt - a.createdAt)

export async function deleteLetter(id: string) {
  await deleteReceiptsOf(id)
  await del(id, store)
}

export async function deleteEverything() {
  await clearReceipts()
  await clear(store)
}
