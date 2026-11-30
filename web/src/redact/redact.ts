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
  // Combining marks are optional after every letter, so "José" matches both its composed and decomposed spellings.
  const body = [...fold(needle).replace(/\p{M}/gu, '')].map((c) => `${escape(c)}\\p{M}*`).join('')
  const re = new RegExp(`(?<![\\p{L}\\p{M}\\d])${body}(?![\\p{L}\\p{M}\\d])`, 'gu')
  return [...fold(text).matchAll(re)].map((m) => [m.index, m.index + m[0].length])
}

/** 2–6 words, each capitalised or a name particle, no digits: "Maria Santos", "ANA DA SILVA". */
function nameLike(s: string, rules: RedactionRules): boolean {
  const words = s.trim().split(/\s+/)
  return words.length >= 2 && words.length <= 6 && !/\d/.test(s) &&
    words.every((w) => /^\p{Lu}[\p{L}\p{M}'’.-]*$/u.test(w) || rules.nameParticles.includes(w.toLowerCase()))
}

/**
 * The whole line if it is a name, else the longest name-like run at its end. OCR of a two-column letterhead glues the
 * left column (references, labels) onto the front of the addressee's line: "Data: 14/03/1991 Bishnu Prasad Adhikari".
 */
function trailingName(s: string, rules: RedactionRules): string {
  const words = s.trim().split(/\s+/)
  for (let k = Math.max(0, words.length - 6); k <= words.length - 2; k++) {
    const cand = words.slice(k).join(' ')
    if (/^\p{Lu}/u.test(cand) && nameLike(cand, rules)) return cand
  }
  return ''
}

/**
 * Where a glued left column ("NIF: 259336718 Rua…") ends on this line: just after a labelled value that will be sealed
 * on its own, or 0. A value the rules can't read is not a column, so it stays sealed with the rest of the line.
 */
function columnEnd(line: string, rules: RedactionRules): number {
  const ends = patternHits(line, rules).filter((h) => /^[^:]{2,30}:[ \t]*$/.test(line.slice(0, h.start))).map((h) => h.end)
  return ends.length ? line.length - line.slice(Math.max(...ends)).trimStart().length : 0
}

function addresseeHits(text: string, rules: RedactionRules): { hits: Hit[]; name?: string } {
  const lines = text.split('\n')
  const offsets: number[] = []
  lines.reduce((o, l) => (offsets.push(o), o + l.length + 1), 0)
  const postcode = new RegExp(rules.postcode, 'u')
  const addressLine = new RegExp(rules.addressLine, 'iu')
  const nextFilled = (from: number) => lines.findIndex((l, j) => j >= from && l.trim() !== '')
  const nameHit = (line: number, name: string, from = 0): Hit => {
    const start = offsets[line] + lines[line].indexOf(name, from)
    return { start, end: start + name.length, kind: 'NAME', priority: 0 }
  }

  // 1. A salutation ("Exmo. Senhor", "Destinatário:") followed by a name-like line, then the address down to the postcode.
  for (let i = 0; i < lines.length; i++) {
    const m = rules.salutations.map((s) => new RegExp(s, 'iu').exec(lines[i])).find(Boolean)
    if (!m) continue
    const rest = lines[i].slice(m.index + m[0].length).replace(/^[\s,.:;]+/, '').trim()
    let nameLine = i
    let name = rest
    if (!name) {
      nameLine = nextFilled(i + 1)
      name = nameLine < 0 ? '' : lines[nameLine].trim()
    }
    name = trailingName(name, rules)
    if (!name) break // a greeting, not an address block: fall back below
    const hits: Hit[] = [nameHit(nameLine, name, nameLine === i ? m.index + m[0].length : 0)]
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

  // 2. No usable salutation: the address lines just above the first postcode near the top, and a name-like line above them.
  const pc = lines.findIndex((l, j) => j < 30 && postcode.test(l))
  if (pc < 0) return { hits: [] }
  let first = pc
  let glued: Hit | undefined
  let gluedName = ''
  for (let j = pc - 1, seen = 0; j >= 0 && seen < 3; j--) {
    if (!lines[j].trim()) continue
    // A left-column "label: value" glued to the name is the addressee's line, not an address line.
    const cut = columnEnd(lines[j], rules)
    gluedName = cut > 0 ? trailingName(lines[j].slice(cut), rules) : ''
    // A street after the column ("NIF: … Rua Nova") is capitalised like a name.
    if (gluedName && !addressLine.test(gluedName)) { glued = nameHit(j, gluedName, cut); break }
    if (!addressLine.test(lines[j])) break
    first = j
    seen++
  }
  const hits: Hit[] = [{ start: offsets[first] + (glued ? columnEnd(lines[first], rules) : 0), end: offsets[pc] + lines[pc].length, kind: 'ADDRESS', priority: 0 }]
  if (glued) return { hits: [...hits, glued], name: gluedName }
  let above = first - 1
  while (above >= 0 && !lines[above].trim()) above--
  const name = above >= 0 ? trailingName(lines[above], rules) : ''
  if (!name) return { hits }
  hits.push(nameHit(above, name))
  return { hits, name }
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

function nameTokens(name: string, rules: RedactionRules): string[] {
  const tokens = name.split(/\s+/).flatMap((t) => (t.includes('-') ? [t, ...t.split('-')] : [t]))
  return tokens.filter((t) => /^[\p{L}\p{M}'’-]{2,}$/u.test(t) && !rules.nameParticles.includes(t.toLowerCase()))
}

/** Levenshtein distance between two short strings. */
function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

/** A label regex read as the text it matches, for near-matching: "N\\.?[ºo°] de referencia" → "N.º de referencia". */
const plainLabel = (l: string) => l.replace(/\[(.)[^\]]*\]/g, '$1').replace(/\\s\??/g, ' ').replace(/\\(.)/g, '$1').replace(/[?*+]/g, '')

/** Labelled values (NIF: …) and free patterns (IBAN, email, NIF checksum…). */
function patternHits(text: string, rules: RedactionRules): Hit[] {
  const hits: Hit[] = []
  const folded = fold(text)
  for (const rule of rules.labelled) {
    // Whole-word labels; the value may sit on the next line.
    // On accent-folded text (same offsets), so OCR that drops an accent ("residencia") still finds the label.
    const re = new RegExp(`(?<![\\p{L}])(?:${rule.labels.map(fold).join('|')})(?![\\p{L}])[^\\n\\d]{0,40}?(?:\\n[^\\n\\d]{0,20}?)?(?<v>${rule.value})`, 'dgiu')
    for (const m of folded.matchAll(re)) {
      const [s, e] = m.indices!.groups!.v
      hits.push({ start: s, end: e, kind: rule.kind, priority: 1 })
    }
    // Near-match: OCR damages labels ("Data d imento:" for "Data de nascimento:"). A "label: value" line whose value fits
    // the rule counts when its label is within 35% edits of a plain label.
    const labels = rule.labels.filter((l) => !/[()|{}^$]/.test(l)).map((l) => fold(plainLabel(l)))
    if (!labels.length) continue
    for (const m of text.matchAll(new RegExp(`^[ \\t]*(?<l>[^\\n:]{4,40}?)[ \\t]*:?[ \\t]+(?<v>${rule.value})`, 'dgimu'))) {
      const got = fold(m.groups!.l.trim())
      if (!labels.some((l) => editDistance(got, l) <= Math.floor(l.length * 0.35))) continue
      const [s, e] = m.indices!.groups!.v
      hits.push({ start: s, end: e, kind: rule.kind, priority: 1.5 })
    }
  }
  rules.patterns.forEach((rule, i) => {
    for (const m of text.matchAll(new RegExp(rule.regex, rule.flags.includes('g') ? rule.flags : rule.flags + 'g'))) {
      if (rule.check === 'nif_pt' && !isValidNif(m[0])) continue
      hits.push({ start: m.index, end: m.index + m[0].length, kind: rule.kind, priority: 2 + i / 100 })
    }
  })
  return hits
}

/** Words after an honorific that are titles, not names ("Exmo. Senhor", "Sr. Director"). */
const TITLES = ['senhor', 'senhora', 'senor', 'senora', 'director', 'directora', 'diretor', 'diretora', 'chefe', 'jefe', 'jefa']

/**
 * Names after an honorific in the body ("Sra. Olena Kovalenko", "Sr. Thompson"). Used only when no addressee block
 * was found, e.g. when OCR garbled the address window: the letter usually names the person again.
 */
function honorificNames(text: string, rules: RedactionRules): string[] {
  const word = `\\p{Lu}[\\p{L}\\p{M}'’-]+`
  const particles = rules.nameParticles.map(escape).join('|')
  const re = new RegExp(`(?<![\\p{L}])(?:(?:Sr|Sra|Srª|Dña|Dª|Don|Doña|Exm[oa])\\.?|D\\.)[ \\t]+(${word}(?:[ \\t]+(?:(?:${particles})[ \\t]+)?${word}){0,3})`, 'gu')
  return [...new Set([...text.matchAll(re)].map((m) => m[1]).filter((n) => !TITLES.includes(fold(n.split(/\s+/)[0]).normalize('NFD').replace(/\p{M}/gu, ''))))]
}

export function redact(text: string, rules: RedactionRules): Redaction {
  const { hits, name } = addresseeHits(text, rules)
  for (const n of name ? [name] : honorificNames(text, rules)) {
    for (const [s, e] of findWord(text, n)) hits.push({ start: s, end: e, kind: 'NAME', priority: 1 })
    for (const token of nameTokens(n, rules)) {
      for (const [s, e] of findWord(text, token)) hits.push({ start: s, end: e, kind: 'NAME', priority: 3 })
    }
  }
  hits.push(...patternHits(text, rules))
  const map: Record<string, string> = {}
  const redacted = apply(text, hits, map)
  return { redacted, map, spans: spansOf(redacted, map) }
}

/**
 * Seal anything that must not leave the device: every known value in any case or accent form (and name tokens),
 * plus new identifiers (NIF, IBAN…) the user typed. Run over every cloud prompt right before sending.
 */
export function sealKnown(text: string, known: Record<string, string>, rules: RedactionRules): Redaction {
  const hits: Hit[] = []
  for (const [key, value] of Object.entries(known)) {
    const kind = key.slice(1, key.lastIndexOf('_')) as PlaceholderKind
    for (const [s, e] of findWord(text, value)) hits.push({ start: s, end: e, kind, priority: 0 })
    if (kind === 'NAME') for (const t of nameTokens(value, rules)) for (const [s, e] of findWord(text, t)) hits.push({ start: s, end: e, kind, priority: 3 })
  }
  hits.push(...patternHits(text, rules))
  const taken = spansOf(text, known)
  const map = { ...known }
  const redacted = apply(text, hits.filter((h) => !taken.some((t) => h.start < t.end && h.end > t.start)), map)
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
