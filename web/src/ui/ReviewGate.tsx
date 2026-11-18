import { useState } from 'react'
import { addCustomRedaction } from '../redact/redact'
import type { Redaction } from '../types'
import { RedactedText } from './RedactedText'

interface Props {
  redaction: Redaction
  reason: string
  sendLabel?: string
  onChange: (r: Redaction) => void
  onSend: () => void
  onCancel: () => void
}

/** Always shown before letter text goes to the cloud. Nothing is sent until the user taps Send. */
export function ReviewGate({ redaction, reason, sendLabel = 'Send redacted letter', onChange, onSend, onCancel }: Props) {
  const [phrase, setPhrase] = useState('')
  const hide = (p: string) => { if (p.trim()) onChange(addCustomRedaction(redaction, p)) }
  const count = Object.keys(redaction.map).length
  return (
    <section className="gate" aria-labelledby="gate-title">
      <h2 id="gate-title">Check what leaves your device</h2>
      <p className="lede">{reason}, so this letter is explained in the cloud. This is exactly what will be sent: {count} personal {count === 1 ? 'detail is' : 'details are'} replaced by blue seals and stay on this device.</p>
      {!Object.keys(redaction.map).some((k) => k.startsWith('[NAME_')) && (
        <p className="notice" role="alert">We couldn't find your name automatically. If it's in the letter, tap it to hide it before sending.</p>
      )}
      <p className="hint">See something personal that isn't sealed? Tap the word to hide it.</p>
      <RedactedText text={redaction.redacted} onHide={hide} />
      <form className="row" onSubmit={(e) => { e.preventDefault(); hide(phrase); setPhrase('') }}>
        <label className="grow">
          <span className="label">Hide a word or phrase</span>
          <input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="e.g. your employer's name" />
        </label>
        <button type="submit" className="btn">Hide</button>
      </form>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onSend}>{sendLabel}</button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  )
}
