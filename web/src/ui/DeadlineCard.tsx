import { useState } from 'react'
import { daysLeft, estimateDeadline } from '../deadline/deadline'
import { packFor } from '../jurisdiction'
import type { Deadline } from '../types'

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const today = () => new Date().toISOString().slice(0, 10)

function Left({ date }: { date: string }) {
  const n = daysLeft(date, today())
  return <span className="left">{n > 1 ? `${n} days left` : n === 1 ? '1 day left' : n === 0 ? 'Due today' : 'Deadline passed'}</span>
}

export function DeadlineCard({ deadline, receivedOn, country, onReceived }: { deadline: Deadline | null; receivedOn?: string; country?: string; onReceived: (d: string) => void }) {
  const [received, setReceived] = useState(receivedOn ?? '')
  if (!deadline) {
    return (
      <div className="fact">
        <h3>Deadline</h3>
        <p className="fact-value">Not found in the letter</p>
      </div>
    )
  }
  if (deadline.kind === 'absolute') {
    return (
      <div className="fact">
        <h3>Deadline</h3>
        <p className="fact-value">{formatDate(deadline.date)}</p>
        <Left date={deadline.date} />
        <p className="quote">“{deadline.sourceQuote}”</p>
      </div>
    )
  }
  // Only a count that starts when the letter arrives can be turned into a date from the arrival date.
  const fromArrival = /receiv|notif|arriv|delivered|this letter/i.test(deadline.from)
  const estimate = fromArrival && received ? estimateDeadline(deadline, received, new Set(packFor(country).holidays)) : undefined
  return (
    <div className="fact">
      <h3>Deadline</h3>
      <p>{deadline.count} {deadline.unit === 'business_days' ? 'working days' : 'days'}, counted from {deadline.from}.</p>
      <p className="quote">“{deadline.sourceQuote}”</p>
      {fromArrival ? (
        <label>
          <span className="label">When did you receive this letter?</span>
          <input type="date" value={received} onChange={(e) => { setReceived(e.target.value); if (e.target.value) onReceived(e.target.value) }} />
        </label>
      ) : (
        <p className="hint">This doesn't count from when the letter arrived, so no date is estimated: check the date it counts from.</p>
      )}
      {estimate && (
        <>
          <p className="fact-value">{formatDate(estimate)}</p>
          <Left date={estimate} />
          <p className="hint">Estimate — confirm with the agency</p>
        </>
      )}
    </div>
  )
}
