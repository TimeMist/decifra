import { useState } from 'react'
import { businessDaysLeft, daysLeft, estimateDeadline } from '../deadline/deadline'
import { packFor } from '../jurisdiction'
import type { Deadline } from '../types'

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const today = () => new Date().toISOString().slice(0, 10)

/** Working-day deadlines count working days left, matching the letter's own unit. */
function Left({ date, working, country }: { date: string; working?: boolean; country?: string }) {
  const n = working ? businessDaysLeft(date, today(), new Set(packFor(country).holidays)) : daysLeft(date, today())
  const unit = working ? 'working day' : 'day'
  return <span className="left">{n > 1 ? `${n} ${unit}s left` : n === 1 ? `1 ${unit} left` : n === 0 ? 'Due today' : 'Deadline passed'}</span>
}

/** Only a count that starts when the letter arrives can be turned into a date from the arrival date. */
export const countsFromArrival = (d: Extract<Deadline, { kind: 'relative' }>) => /receiv|notif|arriv|delivered|this letter/i.test(d.from)

/** The due date we can state, and whether it is our estimate rather than the letter's own date. */
export function dueDate(deadline: Deadline | null, receivedOn: string | undefined, country?: string): { date: string; estimate: boolean } | undefined {
  if (!deadline) return undefined
  if (deadline.kind === 'absolute') return { date: deadline.date, estimate: false }
  if (!receivedOn || !countsFromArrival(deadline)) return undefined
  return { date: estimateDeadline(deadline, receivedOn, new Set(packFor(country).holidays)), estimate: true }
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
  const fromArrival = countsFromArrival(deadline)
  const estimate = dueDate(deadline, received || undefined, country)?.date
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
          <Left date={estimate} working={deadline.unit === 'business_days'} country={country} />
          <p className="hint">Estimate — confirm with the agency</p>
        </>
      )}
    </div>
  )
}
