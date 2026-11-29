import { Fragment } from 'react'
import type { PlaceholderKind } from '../types'
import { Icon } from './Icons'

export const KIND_LABEL: Record<PlaceholderKind, string> = {
  NIF: 'tax number', NISS: 'social security no.', IBAN: 'bank account', POSTCODE: 'postcode', PHONE: 'phone',
  EMAIL: 'email', PROCESS: 'process number', DOCREF: 'reference', DOB: 'date of birth', NAME: 'your name',
  ADDRESS: 'your address', PLATE: 'number plate', LICENCE: 'driving licence', UTENTE: 'health number', CUSTOM: 'hidden by you',
}

const TOKEN = /(\[[A-Z]+_\d+\])/

/** Placeholders render as seals; with `onHide`, every other word becomes a button that hides it. */
export function RedactedText({ text, onHide }: { text: string; onHide?: (word: string) => void }) {
  return (
    <div className="sheet sheet-redacted">
      {text.split(TOKEN).map((part, i) => {
        const m = /^\[([A-Z]+)_(\d+)\]$/.exec(part)
        if (m) return <span key={i} className="seal" title={`Hidden: ${KIND_LABEL[m[1] as PlaceholderKind] ?? part}`}><Icon name="lock" size={14} />{KIND_LABEL[m[1] as PlaceholderKind] ?? part}</span>
        if (!onHide) return <Fragment key={i}>{part}</Fragment>
        return (
          <Fragment key={i}>
            {part.split(/(\s+)/).map((w, j) => {
              const word = w.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '')
              if (!word) return w
              const [pre, post] = w.split(word)
              return (
                <Fragment key={j}>
                  {pre}
                  <button type="button" className="word" onClick={() => onHide(word)} aria-label={`Hide “${word}”`}>{word}</button>
                  {post}
                </Fragment>
              )
            })}
          </Fragment>
        )
      })}
    </div>
  )
}
