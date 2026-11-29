import type { Deadline } from '../types'

const DAY = 86_400_000
const parse = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const isBusinessDay = (t: number, holidays: ReadonlySet<string>) => {
  const wd = new Date(t).getUTCDay()
  return wd !== 0 && wd !== 6 && !holidays.has(iso(t))
}

/**
 * Counting starts the day after `receivedOn`. A calendar-day deadline that lands on a non-business day moves forward.
 * `holidays` is the letter's jurisdiction pack's list.
 */
export function estimateDeadline(d: Extract<Deadline, { kind: 'relative' }>, receivedOn: string, holidays: ReadonlySet<string>): string {
  let t = parse(receivedOn)
  if (d.unit === 'business_days') {
    for (let left = d.count; left > 0;) { t += DAY; if (isBusinessDay(t, holidays)) left-- }
  } else {
    t += d.count * DAY
    while (!isBusinessDay(t, holidays)) t += DAY
  }
  return iso(t)
}

export const daysLeft = (dateISO: string, today: string) => Math.round((parse(dateISO) - parse(today)) / DAY)

/** Working days after `today` up to and including `dateISO`; 0 when due today, negative days count as passed (-1). */
export function businessDaysLeft(dateISO: string, today: string, holidays: ReadonlySet<string>): number {
  const end = parse(dateISO)
  let t = parse(today)
  if (end < t) return -1
  let n = 0
  while (t < end) { t += DAY; if (isBusinessDay(t, holidays)) n++ }
  return n
}
