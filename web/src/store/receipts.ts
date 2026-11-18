import { clear, createStore, del, entries, set } from 'idb-keyval'
import type { Receipt } from '../types'

const store = createStore('decifra-receipts', 'receipts')

export const addReceipt = (r: Receipt) => set(r.id, r, store)

export async function listReceipts(letterId: string): Promise<Receipt[]> {
  return (await entries<string, Receipt>(store)).map(([, r]) => r).filter((r) => r.letterId === letterId).sort((a, b) => b.at - a.at)
}

export async function deleteReceiptsOf(letterId: string) {
  for (const r of await listReceipts(letterId)) await del(r.id, store)
}

export const clearReceipts = () => clear(store)
