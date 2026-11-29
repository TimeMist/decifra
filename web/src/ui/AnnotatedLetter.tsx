import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { PlaceholderKind } from '../types'
import { Icon } from './Icons'
import { KIND_LABEL } from './RedactedText'

export interface Note { id: string; title: string; body: ReactNode; quote?: string }

type Range = { start: number; end: number } & ({ type: 'seal'; token: string; kind: PlaceholderKind } | { type: 'mark'; id: string } | { type: 'term'; term: string; meaning: string })

const overlaps = (a: Range, list: Range[]) => list.some((b) => a.start < b.end && b.start < a.end)

/** Splits the redacted letter into plain text, sealed details, highlighted quotes and glossary terms. */
export function annotate(text: string, notes: Note[], glossary: { term: string; meaning: string }[]): Range[] {
  const out: Range[] = []
  for (const m of text.matchAll(/\[([A-Z]+)_\d+\]/g)) out.push({ type: 'seal', token: m[0], kind: m[1] as PlaceholderKind, start: m.index, end: m.index + m[0].length })
  const lower = text.toLowerCase()
  for (const n of notes) {
    const q = n.quote?.trim()
    if (!q) continue
    // The model quotes with single spaces; the letter may wrap the same words across lines.
    const m = new RegExp(q.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'iu').exec(text)
    const r: Range | undefined = m ? { type: 'mark', id: n.id, start: m.index, end: m.index + m[0].length } : undefined
    if (r && !overlaps(r, out)) out.push(r)
  }
  for (const g of [...glossary].filter((g) => g.term.trim()).sort((a, b) => b.term.length - a.term.length)) {
    const t = g.term.toLowerCase()
    for (let i = lower.indexOf(t); i >= 0; i = lower.indexOf(t, i + t.length)) {
      const r: Range = { type: 'term', term: g.term, meaning: g.meaning, start: i, end: i + t.length }
      if (!overlaps(r, out)) out.push(r)
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

function Seal({ token, kind, value }: { token: string; kind: PlaceholderKind; value?: string }) {
  const [shown, setShown] = useState(false)
  const label = KIND_LABEL[kind] ?? token
  return (
    <button type="button" className={`seal${shown ? ' seal-open' : ''}`} aria-pressed={shown} onClick={() => setShown(!shown)}
      aria-label={shown ? `${value}: shown on this device only. Hide it` : `${label}: sealed, never sent. Show it`}>
      {!shown && <Icon name="lock" size={14} />}
      {shown ? value : label}
    </button>
  )
}

/** Phones put each note under its paragraph instead of in a margin. */
function useNarrow() {
  const q = '(max-width: 520px)'
  const [narrow, setNarrow] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches)
  useLayoutEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const m = matchMedia(q)
    const on = () => setNarrow(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return narrow
}

interface Placed { id: string; top: number; from?: { x: number; y: number }; toX?: number }

/** The original letter as the user received it, sealed where it was redacted, with notes pinned in its margin. */
export function AnnotatedLetter({ text: raw, map, glossary, notes }: { text: string; map: Record<string, string>; glossary: { term: string; meaning: string }[]; notes: Note[] }) {
  // Scans and PDFs hard-wrap every line; rejoin a line that continues mid-sentence, keep address and heading breaks.
  const text = raw.replace(/([^\n])\n(?=\p{Ll})/gu, '$1 ')
  const [term, setTerm] = useState<{ term: string; meaning: string }>()
  const [placed, setPlaced] = useState<Placed[]>([])
  const narrow = useNarrow()
  const wrap = useRef<HTMLDivElement>(null)
  const ranges = annotate(text, notes, glossary)
  const marked = new Set(ranges.flatMap((r) => (r.type === 'mark' ? [r.id] : [])))

  // Pin each note level with its highlight, pushed down so notes never overlap; notes without a highlight follow on.
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el || narrow) return
    const layout = () => {
      const box = el.getBoundingClientRect()
      let next = 0
      const out: Placed[] = []
      for (const n of notes) {
        const mark = el.querySelector<HTMLElement>(`[data-mark="${n.id}"]`)
        const note = el.querySelector<HTMLElement>(`[data-note="${n.id}"]`)
        // A highlight can wrap; the connector leaves from the end of its last line.
        const lines = mark?.getClientRects()
        const r = lines?.length ? lines[lines.length - 1] : undefined
        const want = r ? r.top - box.top - 28 : next
        const top = Math.max(want, next)
        const toX = note ? note.getBoundingClientRect().left - box.left : undefined
        // Leave from the sheet's edge, level with the highlight, so the line never crosses the letter's words.
        const sheet = el.querySelector<HTMLElement>('.sheet-letter')
        const edge = (sheet ? sheet.getBoundingClientRect().right - parseFloat(getComputedStyle(sheet).paddingRight) + 4 : box.right) - box.left
        out.push({ id: n.id, top, toX, from: r && { x: edge, y: r.top - box.top + r.height / 2 } })
        next = top + (note?.offsetHeight ?? 120) + 20
      }
      setPlaced(out)
    }
    layout()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(layout)
    ro.observe(el)
    return () => ro.disconnect()
  }, [text, narrow, notes.map((n) => n.id).join()]) // eslint-disable-line react-hooks/exhaustive-deps

  // Build the letter line by line, so it can be set as a document: letterhead, paragraphs, and notes after their paragraph on phones.
  const lines: ReactNode[][] = [[]]
  const lineText: string[] = ['']
  const markLine: Record<string, number> = {}
  const sealLines = new Set<number>()
  const push = (node: ReactNode, raw: string) => { lines[lines.length - 1].push(node); lineText[lineText.length - 1] += raw }
  const pushText = (t: string, key: string) => t.split('\n').forEach((part, j) => {
    if (j > 0) { lines.push([]); lineText.push('') }
    if (part) push(<Fragment key={`${key}-${j}`}>{part}</Fragment>, part)
  })
  let at = 0
  ranges.forEach((r, i) => {
    if (r.start > at) pushText(text.slice(at, r.start), `t${i}`)
    const s = text.slice(r.start, r.end).replace(/\s*\n\s*/g, ' ')
    if (r.type === 'seal') sealLines.add(lines.length - 1)
    if (r.type === 'seal') push(<Seal key={i} token={r.token} kind={r.kind} value={map[r.token]} />, KIND_LABEL[r.kind] ?? r.token)
    if (r.type === 'mark') { markLine[r.id] = lines.length - 1; push(<mark key={i} className="hl" data-mark={r.id}>{s}</mark>, s) }
    at = r.end
    if (r.type === 'term') {
      // Keep the word and the punctuation after it together, so a lone "." never wraps onto its own line.
      const tail = /^[.,;:!?)»”]+/.exec(text.slice(at, ranges.find((o) => o.start >= at)?.start))?.[0] ?? ''
      at += tail.length
      push(<span key={i} className="nowrap"><button type="button" className="term" onClick={() => setTerm(r)} aria-label={`${s}: what it means`}>{s}</button>{tail}</span>, s + tail)
    }
  })
  pushText(text.slice(at), 'end')

  // A letterhead line is mostly capitals (the agency's name); a paragraph ends where a sentence does.
  const isHead = (t: string) => { const letters = t.replace(/[^\p{L}]/gu, ''); return letters.length > 3 && letters === letters.toUpperCase() }
  const noteEl = (n: Note, inline: boolean) => (
    <section key={n.id} className={`note${inline ? ' note-inline' : ''}`} data-note={n.id} style={inline ? undefined : { top: placed.find((p) => p.id === n.id)?.top ?? 0 }}>
      <img className="pin" src="/plates/pin.png" alt="" width={56} height={56} />
      <h4>{n.title}</h4>
      <div className="note-body">{n.body}</div>
    </section>
  )
  // The letterhead is the capitals lines plus the office line right after them (no sentence punctuation, nothing sealed).
  const head = lineText.map((l) => isHead(l.trim()))
  const last = head.lastIndexOf(true)
  if (last >= 0 && last + 1 < lineText.length && !/[.:;]$/.test(lineText[last + 1].trim()) && !sealLines.has(last + 1) && lineText[last + 1].trim()) head[last + 1] = true
  const body = lines.map((l, i) => {
    const t = lineText[i].trim()
    const cls = head[i] ? (head[i + 1] ? 'ln ln-head' : 'ln ln-head ln-head-end') : /[.:;]$/.test(t) ? 'ln ln-par' : 'ln'
    return (
      <Fragment key={i}>
        {t ? <div className={cls}>{l}</div> : <div className="ln ln-blank" aria-hidden="true" />}
        {narrow && notes.filter((n) => markLine[n.id] === i).map((n) => noteEl(n, true))}
      </Fragment>
    )
  })

  const bottom = narrow ? 0 : Math.max(0, ...placed.map((p) => p.top + 160))
  return (
    <div className={`annotated${narrow ? ' annotated-narrow' : ''}`} ref={wrap} style={{ minHeight: bottom }}>
      <div className="sheet sheet-letter">
        {term && <p className="term-meaning" role="status"><strong>{term.term}</strong>: {term.meaning}</p>}
        {body}
        {narrow && notes.filter((n) => markLine[n.id] === undefined).map((n) => noteEl(n, true))}
      </div>
      {!narrow && (
        <>
          <svg className="connectors" aria-hidden="true">
            {placed.filter((p) => p.from && p.toX !== undefined && marked.has(p.id)).map((p) => {
              const { x, y } = p.from!
              const tx = p.toX! - 2
              const ty = p.top + 44
              return <path key={p.id} d={`M ${x} ${y} C ${x + 14} ${y}, ${tx - 14} ${ty}, ${tx} ${ty} m -6 -4 l 6 4 l -6 4`} />
            })}
          </svg>
          <aside className="notes" aria-label="Notes on this letter">{notes.map((n) => noteEl(n, false))}</aside>
        </>
      )}
    </div>
  )
}
