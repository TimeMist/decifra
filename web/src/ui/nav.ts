import { useSyncExternalStore } from 'react'

// Hash routing: a static host serves one page and nothing about a letter ever reaches a server URL.
const subscribe = (cb: () => void) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb) }
const current = () => window.location.hash.slice(1) || '/'

export const useRoute = () => useSyncExternalStore(subscribe, current)
export const go = (path: string) => { window.location.hash = path }
