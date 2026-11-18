export const PLACEHOLDER = /\[([A-Z]+)_(\d+)\]/g

export function restore(s: string, map: Record<string, string>): string {
  return s.replace(PLACEHOLDER, (m) => map[m] ?? m)
}

/** Restores every string inside an object or array. */
export function restoreDeep<T>(value: T, map: Record<string, string>): T {
  if (typeof value === 'string') return restore(value, map) as T
  if (Array.isArray(value)) return value.map((v) => restoreDeep(v, map)) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restoreDeep(v, map)])) as T
  }
  return value
}
