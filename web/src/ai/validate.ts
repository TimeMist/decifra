import type { CaseFile } from '../types'

const squash = (s: string) => s.replace(/\s+/g, ' ').trim()
const quoted = (quote: unknown, text: string) => typeof quote === 'string' && quote.trim() !== '' && squash(text).includes(squash(quote))
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** Never show a deadline or amount the letter doesn't contain; coerce anything malformed to safe values. */
export function validateCaseFile(cf: CaseFile, letterText: string): CaseFile {
  const d = cf.deadline
  const deadline =
    d && quoted(d.sourceQuote, letterText) &&
    ((d.kind === 'absolute' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)) ||
      (d.kind === 'relative' && Number.isInteger(d.count) && d.count > 0 && ['business_days', 'calendar_days'].includes(d.unit)))
      ? d
      : null
  const a = cf.amount
  const amount = a && typeof a.value === 'number' && quoted(a.sourceQuote, letterText) ? { ...a, currency: 'EUR' as const } : null
  return {
    agency: ['financas', 'aima'].includes(cf.agency) ? cf.agency : 'other',
    letterType: str(cf.letterType) || 'other',
    summary: str(cf.summary),
    urgency: ['act_now', 'soon', 'info_only'].includes(cf.urgency) ? cf.urgency : 'info_only',
    deadline,
    amount,
    explanation: str(cf.explanation),
    nextSteps: strings(cf.nextSteps),
    documents: strings(cf.documents),
    glossary: Array.isArray(cf.glossary) ? cf.glossary.filter((g) => g && typeof g.term === 'string' && typeof g.meaning === 'string') : [],
    consequencesIfIgnored: str(cf.consequencesIfIgnored),
    confidenceNotes: str(cf.confidenceNotes),
  }
}
