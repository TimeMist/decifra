import type { CaseFile, Jurisdiction } from '../types'

const squash = (s: string) => s.replace(/\s+/g, ' ').trim()
const quoted = (quote: unknown, text: string): quote is string =>
  typeof quote === 'string' && squash(quote).length >= 4 && squash(text).includes(squash(quote))

const realDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}

/** A dd/mm/yyyy in the quote must be the date; otherwise a 4-digit year in the quote must be its year. */
function dateMatchesQuote(iso: string, quote: string) {
  const dmy = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(quote)
  if (dmy) return iso === `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
  const year = /\b(\d{4})\b/.exec(quote)
  return !year || iso.startsWith(year[1])
}

/** Numbers in a quote, read as Portuguese ("1.234,56") or plain ("150.00"). */
function numbersIn(quote: string): number[] {
  return [...quote.matchAll(/\d[\d.,]*/g)].map(([n]) => {
    const clean = n.replace(/[.,]$/, '')
    if (clean.includes(',')) return Number(clean.replace(/\./g, '').replace(',', '.'))
    return /\.\d{3}(?:\.|$)/.test(clean) ? Number(clean.replace(/\./g, '')) : Number(clean)
  })
}
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** Working days only when the letter says so, in the quote or right after it (a quote may stop at "10 dias"). */
function unitOf(quote: string, text: string): 'business_days' | 'calendar_days' {
  const t = squash(text)
  const q = squash(quote)
  const at = t.indexOf(q)
  return /[uú]teis|h[aá]biles|working days|business days/iu.test(q + t.slice(at + q.length, at + q.length + 10)) ? 'business_days' : 'calendar_days'
}

/** Never show a deadline or amount the letter doesn't contain; coerce anything malformed to safe values. */
export function validateCaseFile(cf: CaseFile, letterText: string, pack: Pick<Jurisdiction, 'agencies' | 'currency' | 'alwaysActNow'>): CaseFile {
  const d = cf.deadline
  const deadline =
    d && quoted(d.sourceQuote, letterText) &&
    ((d.kind === 'absolute' && realDate(d.date) && dateMatchesQuote(d.date, d.sourceQuote)) ||
      (d.kind === 'relative' && Number.isInteger(d.count) && d.count > 0 && ['business_days', 'calendar_days'].includes(d.unit) &&
        // Written-out counts ("quinze dias") have no digits to check against.
        (!/\d/.test(d.sourceQuote) || numbersIn(d.sourceQuote).includes(d.count))))
      ? d.kind === 'relative' ? { ...d, unit: unitOf(d.sourceQuote, letterText) } : d
      : null
  const a = cf.amount
  const amount = a && typeof a.value === 'number' && quoted(a.sourceQuote, letterText) &&
    numbersIn(a.sourceQuote).some((n) => Math.abs(n - a.value) < 0.005) ? { ...a, currency: pack.currency } : null
  const agency = pack.agencies.includes(cf.agency) ? cf.agency : 'other'
  // Some letters (a court's) are always urgent and must lead with a fixed first step, whatever the model said.
  const must = pack.alwaysActNow?.find((r) => r.agency === agency)
  const steps = strings(cf.nextSteps)
  return {
    agency,
    letterType: /^[a-z_]{1,40}$/.test(str(cf.letterType)) ? cf.letterType : 'other',
    summary: str(cf.summary),
    urgency: must ? 'act_now' : ['act_now', 'soon', 'info_only'].includes(cf.urgency) ? cf.urgency : 'info_only',
    deadline,
    amount,
    explanation: str(cf.explanation),
    nextSteps: must ? [must.firstStep, ...steps.filter((s) => s !== must.firstStep)] : steps,
    documents: strings(cf.documents),
    glossary: Array.isArray(cf.glossary) ? cf.glossary.filter((g) => g && typeof g.term === 'string' && typeof g.meaning === 'string') : [],
    consequencesIfIgnored: str(cf.consequencesIfIgnored),
    confidenceNotes: str(cf.confidenceNotes),
  }
}
