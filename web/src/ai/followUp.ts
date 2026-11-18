import type { Brain, Letter, QA, RouteDecision } from '../types'
import { sealKnown } from '../redact/redact'
import { restore, restoreDeep } from '../redact/restore'
import { fill, generate } from './models'
import type { ReceiptDraft } from './readLetter'

/** Local: restored case file. Cloud: the whole prompt is sealed right before sending; the answer is restored here. */
export async function askFollowUp(question: string, letter: Letter, decision: RouteDecision, brain: Brain):
  Promise<{ qa: QA; receipt?: ReceiptDraft }> {
  const local = decision.route === 'local'
  const caseFile = local ? restoreDeep(letter.caseFile, letter.redaction.map) : letter.caseFile
  const raw = fill(brain.prompts.followUp, { caseFile: JSON.stringify(caseFile), question })
  const { redacted: prompt, map } = local ? { redacted: raw, map: letter.redaction.map } : sealKnown(raw, letter.redaction.map, brain.redaction)
  const out = await generate(decision.route, prompt, brain)
  return {
    qa: { question, answer: restore(out.text.trim(), map), source: out.source, at: Date.now() },
    receipt: local ? undefined : { kind: 'followup', model: brain.cloudModel, sentText: prompt },
  }
}
