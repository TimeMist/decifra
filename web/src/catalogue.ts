import { doc, getDoc } from 'firebase/firestore'
import { initFirebase } from './firebase'

export interface CatalogueEntry { title: string; typicalDocuments: string[]; officialUrl: string }

const cache = new Map<string, Promise<CatalogueEntry | null>>()

/** Public, read-only letter-type catalogue (no user data is ever written to Firestore). */
export function getCatalogueEntry(agency: string, letterType: string): Promise<CatalogueEntry | null> {
  const id = `${agency}_${letterType}`
  if (!/^[a-z_]+$/.test(id)) return Promise.resolve(null)
  if (!cache.has(id)) {
    cache.set(id, getDoc(doc(initFirebase().db, 'catalogue', id))
      .then((s) => (s.exists() ? (s.data() as CatalogueEntry) : null))
      .catch(() => null))
  }
  return cache.get(id)!
}
