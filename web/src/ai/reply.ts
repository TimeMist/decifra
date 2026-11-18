import type { Brain, Letter } from '../types'
import { restore } from '../redact/restore'
import { fill, generate, parseJson, reRedact } from './models'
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

/** Always cloud, always redacted; the draft is restored on the device. */
export async function draftReply(intent: ReplyIntent, note: string, letter: Letter, brain: Brain):
  Promise<{ portuguese: string; english: string; receipt: ReceiptDraft }> {
  const { map, redacted } = letter.redaction
  const prompt = fill(brain.prompts.reply, {
    intent: INTENTS[intent],
    note: reRedact(note.trim() || 'none', map),
    caseFile: JSON.stringify(letter.caseFile),
    letter: redacted,
  })
  const out = await generate('cloud_redacted', prompt, brain, REPLY_SCHEMA)
  const draft = parseJson<{ portuguese: string; english: string }>(out.text)
  return {
    portuguese: restore(draft.portuguese, map),
    english: restore(draft.english, map),
    receipt: { kind: 'reply', model: brain.cloudModel, sentText: prompt },
  }
}
