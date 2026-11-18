import { useState } from 'react'

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The original letter (it never leaves the device), with glossary terms you can tap. */
export function OriginalText({ text, glossary }: { text: string; glossary: { term: string; meaning: string }[] }) {
  const [open, setOpen] = useState<{ term: string; meaning: string }>()
  const terms = glossary.filter((g) => g.term.trim()).sort((a, b) => b.term.length - a.term.length)
  const parts = terms.length ? text.split(new RegExp(`(${terms.map((g) => escape(g.term)).join('|')})`, 'giu')) : [text]
  return (
    <div className="original">
      <h3>The original letter</h3>
      {open && <p className="term-meaning" role="status"><strong>{open.term}</strong>: {open.meaning}</p>}
      <div className="sheet">
        {parts.map((p, i) => {
          const g = terms.find((t) => t.term.toLowerCase() === p.toLowerCase())
          return g
            ? <button key={i} type="button" className="term" onClick={() => setOpen(g)} aria-label={`${p}: what it means`}>{p}</button>
            : p
        })}
      </div>
    </div>
  )
}
