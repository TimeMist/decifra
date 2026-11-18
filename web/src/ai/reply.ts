import type { Brain, Letter, Redaction } from '../types'
import { sealKnown } from '../redact/redact'
import { restore } from '../redact/restore'
import { fill, generate, parseJson } from './models'
import type { ReceiptDraft } from './readLetter'

export type ReplyIntent = 'more_time' | 'send_documents' | 'dispute' | 'question'

export const INTENTS: Record<ReplyIntent, string> = {
  more_time: 'ask for more time to respond',
  send_documents: 'send the requested documents',
  dispute: 'disagree with the decision and ask for it to be reviewed',
  question: 'ask a question about the letter',
}

const REPLY_SCHEMA = {
  type: 'object',
  properties: { portuguese: { type: 'string' }, english: { type: 'string' } },
  required: ['portuguese', 'english'],
}

/** The exact, sealed prompt the review gate shows; the user can hide more before sending it. */
export function buildReplyPrompt(intent: ReplyIntent, note: string, letter: Letter, brain: Brain): Redaction {
  const raw = fill(brain.prompts.reply, {
    intent: INTENTS[intent],
    note: note.trim() || 'none',
    caseFile: JSON.stringify(letter.caseFile),
    letter: letter.redaction.redacted,
  })
  return sealKnown(raw, letter.redaction.map, brain.redaction)
}

/** Always cloud; sends `prompt.redacted` exactly as shown and restores the draft on the device. */
export async function draftReply(prompt: Redaction, brain: Brain): Promise<{ portuguese: string; english: string; receipt: ReceiptDraft }> {
  const out = await generate('cloud_redacted', prompt.redacted, brain, REPLY_SCHEMA)
  const draft = parseJson<{ portuguese: string; english: string }>(out.text)
  return {
    portuguese: restore(draft.portuguese, prompt.map),
    english: restore(draft.english, prompt.map),
    receipt: { kind: 'reply', model: brain.cloudModel, sentText: prompt.redacted },
  }
}
