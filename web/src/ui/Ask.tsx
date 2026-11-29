import { useState } from 'react'
import { askFollowUp } from '../ai/followUp'
import { deviceStatus, estimateTokens, routeFollowUp } from '../route/route'
import { addReceipt } from '../store/receipts'
import type { RouteDecision } from '../types'
import { getBrain } from './getBrain'
import { OfficialLinks } from './OfficialLinks'
import { RouteBadge } from './RouteBadge'
import { BackToLetter, Missing, useLetter } from './useLetter'

const FALLBACK: RouteDecision = { route: 'cloud_redacted', reason: "Your device couldn't answer right now" }

export function Ask({ id }: { id: string }) {
  const [letter, update] = useLetter(id)
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  if (letter === undefined) return <p className="status" role="status">Opening the letter…</p>
  if (letter === null) return <Missing />

  async function submit() {
    if (!letter || !question.trim()) return
    setBusy(true)
    setError(undefined)
    try {
      const brain = await getBrain(letter.country ?? 'pt')
      const decision = routeFollowUp({
        tokens: estimateTokens(JSON.stringify(letter.caseFile) + question, brain.routing),
        deviceReady: (await deviceStatus()) === 'ready',
      }, brain.routing)
      // If the device fails mid-session, retry in the cloud: askFollowUp then sends only the redacted case file.
      const out = await askFollowUp(question, letter, decision, brain)
        .catch((e) => { if (decision.route === 'local') return askFollowUp(question, letter, FALLBACK, brain); throw e })
      if (out.receipt) await addReceipt({ ...out.receipt, id: crypto.randomUUID(), letterId: letter.id, at: Date.now() })
      update({ ...letter, qa: [...letter.qa, out.qa] })
      setQuestion('')
    } catch (e) {
      setError(`No answer this time: ${(e as Error).message}. Try again in a moment.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="stack ask">
      <BackToLetter id={letter.id} />
      <h2 className="page-title">Ask about this letter</h2>
      <p className="lede">Answers come only from what the letter says. When your device can answer by itself, your question never leaves it.</p>
      {letter.qa.length > 0 && (
        <ol className="qa">
          {letter.qa.map((q) => (
            <li key={q.at}>
              <p className="q">{q.question}</p>
              <div className="a-card">
                <p className="a">{q.answer}</p>
                <OfficialLinks country={letter.country} texts={[q.question, q.answer]} title="Official pages for this" />
                <RouteBadge source={q.source} />
              </div>
            </li>
          ))}
        </ol>
      )}
      <form className="stack ask-form" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <label>
          <span className="label">Your question</span>
          <textarea rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Can I pay in instalments?" />
        </label>
        {error && <p className="error-card" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Thinking…' : 'Ask'}</button>
      </form>
      <p className="disclaimer">This is an explanation, not legal advice. Check with the agency.</p>
    </section>
  )
}
