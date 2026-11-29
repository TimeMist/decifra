import type { CaseFile } from '../types'

export const URGENCY = { act_now: 'Act now', soon: 'Act soon', info_only: 'For your information' } as const

/** The urgency as a rubber stamp. "Act now" is the inked plate; the calmer levels are set in type in the same ink. */
export function Stamp({ urgency }: { urgency: CaseFile['urgency'] }) {
  if (urgency === 'act_now') return <img className="stamp stamp-plate" src="/plates/stamp.png" alt={URGENCY.act_now} width={284} height={170} />
  return <span className={`stamp stamp-set stamp-${urgency}`}>{URGENCY[urgency]}</span>
}
