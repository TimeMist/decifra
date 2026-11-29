import { useState } from 'react'
import { addCustomRedaction } from '../redact/redact'
import type { PlaceholderKind, Redaction } from '../types'
import { Icon } from './Icons'
import { KIND_LABEL, RedactedText } from './RedactedText'

interface Props {
  redaction: Redaction
  reason: string
  sendLabel?: string
  onChange: (r: Redaction) => void
  onSend: () => void
  onCancel: () => void
}

/** Always shown before letter text goes to the cloud. Nothing is sent until the user taps Send. */
export function ReviewGate({ redaction, reason, sendLabel = 'Send with my details hidden', onChange, onSend, onCancel }: Props) {
  const [phrase, setPhrase] = useState('')
  const hide = (p: string) => { if (p.trim()) onChange(addCustomRedaction(redaction, p)) }
  const count = Object.keys(redaction.map).length
  // What was sealed, by kind, so the user can check nothing personal slipped through.
  const kinds = Object.keys(redaction.map).reduce<Record<string, number>>((acc, k) => {
    const kind = /^\[([A-Z]+)_/.exec(k)?.[1] ?? 'CUSTOM'
    acc[kind] = (acc[kind] ?? 0) + 1
    return acc
  }, {})
  return (
    <section className="gate" aria-labelledby="gate-title">
      <h2 id="gate-title">Check what leaves your device</h2>
      <p className="lede">{reason}, so it will be explained online. This is exactly what will be sent: {count} personal {count === 1 ? 'detail is' : 'details are'} hidden behind blue labels and stay on your device.</p>
      {count > 0 && (
        <ul className="legend" aria-label="Hidden before sending">
          {Object.entries(kinds).map(([kind, n]) => (
            <li key={kind}><span className="seal"><Icon name="lock" size={14} />{KIND_LABEL[kind as PlaceholderKind] ?? kind}</span>{n > 1 && <span className="legend-n">×{n}</span>}</li>
          ))}
        </ul>
      )}
      {!Object.keys(redaction.map).some((k) => k.startsWith('[NAME_')) && (
        <p className="notice" role="alert">We couldn't find your name automatically. If it's in the letter, tap it to hide it before sending.</p>
      )}
      <p className="hint">See something personal that isn't hidden? Tap the word to hide it.</p>
      <RedactedText text={redaction.redacted} onHide={hide} />
      <form className="row" onSubmit={(e) => { e.preventDefault(); hide(phrase); setPhrase('') }}>
        <label className="grow">
          <span className="label">Hide a word or phrase</span>
          <input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="e.g. your employer's name" />
        </label>
        <button type="submit" className="btn">Hide</button>
      </form>
      <div className="actions gate-actions">
        <button type="button" className="btn btn-primary btn-large" onClick={onSend}><Icon name="cloud" />{sendLabel}</button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  )
}
