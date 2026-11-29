import type { CaseFile } from '../types'

export const URGENCY = { act_now: 'Act now', soon: 'Act soon', info_only: 'For your information' } as const

/** How urgent a letter is, as a plain label: red to act now, amber soon, outlined when it is only information. */
export function Stamp({ urgency, small }: { urgency: CaseFile['urgency']; small?: boolean }) {
  return <span className={`urgency-tag urgency-tag-${urgency}${small ? ' urgency-tag-small' : ''}`}>{URGENCY[urgency]}</span>
}
