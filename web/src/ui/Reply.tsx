import { useState } from 'react'
import { buildReplyPrompt, draftReply, type ReplyIntent } from '../ai/reply'
import { addReceipt } from '../store/receipts'
import type { Redaction } from '../types'
import { packFor } from '../jurisdiction'
import { getBrain } from './getBrain'
import { ReviewGate } from './ReviewGate'
import { Icon } from './Icons'
import { BackToLetter, Missing, useLetter } from './useLetter'

const OPTIONS: { value: ReplyIntent; label: string }[] = [
  { value: 'more_time', label: 'Ask for more time' },
  { value: 'send_documents', label: 'Send the documents they asked for' },
  { value: 'dispute', label: 'Disagree and ask for a review' },
  { value: 'question', label: 'Ask a question' },
]

type Stage = { name: 'form' } | { name: 'review'; redaction: Redaction } | { name: 'drafting' } | { name: 'done'; portuguese: string; english: string } | { name: 'error'; message: string }

export function Reply({ id }: { id: string }) {
  const [letter] = useLetter(id)
  const [intent, setIntent] = useState<ReplyIntent>()
  const [note, setNote] = useState('')
  const [stage, setStage] = useState<Stage>({ name: 'form' })
  const [copied, setCopied] = useState(false)

  if (letter === undefined) return <p className="status" role="status">Opening the letter…</p>
  if (letter === null) return <Missing />
  const lang = packFor(letter.country).replyLanguageName

  async function send(prompt: Redaction) {
    if (!letter) return
    setStage({ name: 'drafting' })
    try {
      const out = await draftReply(prompt, await getBrain(letter.country ?? 'pt'))
      await addReceipt({ ...out.receipt, id: crypto.randomUUID(), letterId: letter.id, at: Date.now() })
      setStage({ name: 'done', portuguese: out.portuguese, english: out.english })
    } catch (e) {
      setStage({ name: 'error', message: `The reply couldn't be drafted: ${(e as Error).message}. Try again.` })
    }
  }

  const back = <BackToLetter id={letter.id} />

  if (stage.name === 'review') {
    return (
      <>
        {back}
        <ReviewGate redaction={stage.redaction} reason="Replies are written in the cloud" sendLabel="Send to draft the reply"
          onChange={(redaction) => setStage({ name: 'review', redaction })}
          onSend={() => void send(stage.redaction)} onCancel={() => setStage({ name: 'form' })} />
      </>
    )
  }
  if (stage.name === 'drafting') return <p className="status working" role="status">Drafting your reply in {lang}…</p>
  if (stage.name === 'done') {
    return (
      <section className="stack reply-done">
        {back}
        <h2 className="page-title">Your reply in {lang}</h2>
        <div className="reply-sheet">
          <div className="sheet sheet-reply">{stage.portuguese}</div>
          <aside className="note reply-note">
            <img className="pin" src="/plates/pin.png" alt="" width={56} height={56} />
            <h3>What it says in English</h3>
            <p>{stage.english}</p>
          </aside>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => void navigator.clipboard.writeText(stage.portuguese).then(() => setCopied(true))}>
          <Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copied' : `Copy the ${lang} reply`}
        </button>
        <p className="disclaimer">Read it before you send it. This is a draft, not legal advice.</p>
      </section>
    )
  }

  return (
    <section className="stack">
      {back}
      <h2 className="page-title">Draft a reply</h2>
      <p className="lede">Choose what you want to say. Decifra writes it in formal {lang} and shows you the English.</p>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (intent) void getBrain(letter.country ?? 'pt').then((b) => setStage({ name: 'review', redaction: buildReplyPrompt(intent, note, letter, b) })) }}>
        <fieldset className="choices">
          <legend className="label">What do you want to do?</legend>
          {OPTIONS.map((o) => (
            <label key={o.value} className="choice choice-card">
              <input type="radio" name="intent" value={o.value} checked={intent === o.value} onChange={() => setIntent(o.value)} />
              <span>{o.label}</span>
            </label>
          ))}
        </fieldset>
        <label>
          <span className="label">Anything to add? (optional)</span>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="I was abroad until 2 December." />
        </label>
        {stage.name === 'error' && <p className="error-card" role="alert">{stage.message}</p>}
        <button type="submit" className="btn btn-primary" disabled={!intent}>Draft a reply</button>
      </form>
    </section>
  )
}
