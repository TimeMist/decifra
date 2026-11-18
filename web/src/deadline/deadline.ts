import type { Deadline } from '../types'
import { PT_HOLIDAYS } from './holidays'

const DAY = 86_400_000
const parse = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const isBusinessDay = (t: number) => {
  const wd = new Date(t).getUTCDay()
  return wd !== 0 && wd !== 6 && !PT_HOLIDAYS.has(iso(t))
}

/** Counting starts the day after `receivedOn`. A calendar-day deadline that lands on a non-business day moves forward. */
export function estimateDeadline(d: Extract<Deadline, { kind: 'relative' }>, receivedOn: string): string {
  let t = parse(receivedOn)
  if (d.unit === 'business_days') {
    for (let left = d.count; left > 0;) { t += DAY; if (isBusinessDay(t)) left-- }
  } else {
    t += d.count * DAY
    while (!isBusinessDay(t)) t += DAY
  }
  return iso(t)
}

export const daysLeft = (dateISO: string, today: string) => Math.round((parse(dateISO) - parse(today)) / DAY)
