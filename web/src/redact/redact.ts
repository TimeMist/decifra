import type { PlaceholderKind, Redaction, RedactionRules, Span } from '../types'
import { isValidNif } from './nif'
import { PLACEHOLDER } from './restore'

interface Hit { start: number; end: number; kind: PlaceholderKind; priority: number }

/** Lowercase and strip accents one UTF-16 unit at a time, so indices match the original. */
function fold(s: string): string {
  let out = ''
  for (const c of s) {
    const base = c.normalize('NFD')[0]
    const low = base.toLowerCase()
    const f = low.length === base.length ? low : base
    out += f.length === c.length ? f : c
  }
  return out
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Whole-word, accent- and case-insensitive occurrences of `needle` in `text`. */
function findWord(text: string, needle: string): [number, number][] {
  const re = new RegExp(`(?<![\\p{L}\\d])${escape(fold(needle))}(?![\\p{L}\\d])`, 'gu')
  return [...fold(text).matchAll(re)].map((m) => [m.index, m.index + m[0].length])
}

function addresseeHits(text: string, rules: RedactionRules): { hits: Hit[]; name?: string } {
  const lines = text.split('\n')
  const offsets: number[] = []
  lines.reduce((o, l) => (offsets.push(o), o + l.length + 1), 0)
  const postcode = new RegExp(rules.postcode, 'u')
  for (let i = 0; i < lines.length; i++) {
    const m = rules.salutations.map((s) => new RegExp(s, 'iu').exec(lines[i])).find(Boolean)
    if (!m) continue
    let nameLine = i
    let nameStart = offsets[i] + m.index + m[0].length
    let name = lines[i].slice(m.index + m[0].length).trim()
    if (!name) {
      nameLine = lines.findIndex((l, j) => j > i && l.trim() !== '')
      if (nameLine < 0) return { hits: [] }
      name = lines[nameLine].trim()
      nameStart = offsets[nameLine]
    }
    nameStart += (nameLine === i ? lines[i].slice(m.index + m[0].length) : lines[nameLine]).indexOf(name)
    const hits: Hit[] = [{ start: nameStart, end: nameStart + name.length, kind: 'NAME', priority: 0 }]
    // Up to 4 address lines; OCR output puts blank lines between them, so skip those.
    let first = -1
    for (let j = nameLine + 1, seen = 0; j < lines.length && seen < 4; j++) {
      if (!lines[j].trim()) continue
      if (first < 0) first = j
      seen++
      if (postcode.test(lines[j])) {
        hits.push({ start: offsets[first], end: offsets[j] + lines[j].length, kind: 'ADDRESS', priority: 0 })
        break
      }
    }
    return { hits, name }
  }
  return { hits: [] }
}

export function spansOf(redacted: string, map: Record<string, string>): Span[] {
  return [...redacted.matchAll(PLACEHOLDER)]
    .filter((m) => m[0] in map)
    .map((m) => ({ placeholder: m[0], kind: m[1] as PlaceholderKind, start: m.index, end: m.index + m[0].length }))
}

/** Replace the chosen hits with placeholders; one placeholder per (kind, exact value). */
function apply(text: string, hits: Hit[], map: Record<string, string>): string {
  const byValue = new Map(Object.entries(map).map(([k, v]) => [`${k.slice(1, k.lastIndexOf('_'))}|${v}`, k]))
  const counts: Record<string, number> = {}
  for (const k of Object.keys(map)) { const kind = k.slice(1, k.lastIndexOf('_')); counts[kind] = (counts[kind] ?? 0) + 1 }
  const chosen = [...hits]
    .sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start) || a.priority - b.priority)
    .reduce<Hit[]>((acc, h) => (acc.length && h.start < acc[acc.length - 1].end ? acc : [...acc, h]), [])
  let out = ''
  let at = 0
  for (const h of chosen) {
    const value = text.slice(h.start, h.end)
    let key = byValue.get(`${h.kind}|${value}`)
    if (!key) {
      counts[h.kind] = (counts[h.kind] ?? 0) + 1
      key = `[${h.kind}_${counts[h.kind]}]`
      byValue.set(`${h.kind}|${value}`, key)
      map[key] = value
    }
    out += text.slice(at, h.start) + key
    at = h.end
  }
  return out + text.slice(at)
}

export function redact(text: string, rules: RedactionRules): Redaction {
  const { hits, name } = addresseeHits(text, rules)
  if (name) {
    for (const [s, e] of findWord(text, name)) hits.push({ start: s, end: e, kind: 'NAME', priority: 1 })
    for (const token of name.split(/\s+/).filter((t) => /^\p{L}{4,}$/u.test(t))) {
      for (const [s, e] of findWord(text, token)) hits.push({ start: s, end: e, kind: 'NAME', priority: 3 })
    }
  }
  for (const rule of rules.labelled) {
    const re = new RegExp(`(?:${rule.labels.join('|')})[^\\n\\d]{0,40}?(?<v>${rule.value})`, 'dgiu')
    for (const m of text.matchAll(re)) {
      const [s, e] = m.indices!.groups!.v
      hits.push({ start: s, end: e, kind: rule.kind, priority: 1 })
    }
  }
  rules.patterns.forEach((rule, i) => {
    for (const m of text.matchAll(new RegExp(rule.regex, rule.flags.includes('g') ? rule.flags : rule.flags + 'g'))) {
      if (rule.kind === 'NIF' && !isValidNif(m[0])) continue
      hits.push({ start: m.index, end: m.index + m[0].length, kind: rule.kind, priority: 2 + i / 100 })
    }
  })
  const map: Record<string, string> = {}
  const redacted = apply(text, hits, map)
  return { redacted, map, spans: spansOf(redacted, map) }
}

/** Redact every whole-word occurrence of `phrase` the user tapped, leaving existing placeholders alone. */
export function addCustomRedaction(r: Redaction, phrase: string): Redaction {
  const taken = spansOf(r.redacted, r.map)
  const hits: Hit[] = findWord(r.redacted, phrase.trim())
    .filter(([s, e]) => !taken.some((t) => s < t.end && e > t.start))
    .map(([start, end]) => ({ start, end, kind: 'CUSTOM', priority: 0 }))
  const map = { ...r.map }
  const redacted = apply(r.redacted, hits, map)
  return { redacted, map, spans: spansOf(redacted, map) }
}
