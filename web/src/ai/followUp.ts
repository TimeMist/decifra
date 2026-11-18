import type { Brain, Letter, QA, RouteDecision } from '../types'
import { restore, restoreDeep } from '../redact/restore'
import { fill, generate, reRedact } from './models'
import type { ReceiptDraft } from './readLetter'

/** Local: restored case file. Cloud: redacted case file and a redacted question; the answer is restored here. */
export async function askFollowUp(question: string, letter: Letter, decision: RouteDecision, brain: Brain):
  Promise<{ qa: QA; receipt?: ReceiptDraft }> {
  const { map } = letter.redaction
  const local = decision.route === 'local'
  const caseFile = local ? restoreDeep(letter.caseFile, map) : letter.caseFile
  const prompt = fill(brain.prompts.followUp, {
    caseFile: JSON.stringify(caseFile),
    question: local ? question : reRedact(question, map),
  })
  const out = await generate(decision.route, prompt, brain)
  return {
    qa: { question, answer: restore(out.text.trim(), map), source: out.source, at: Date.now() },
    receipt: local ? undefined : { kind: 'followup', model: brain.cloudModel, sentText: prompt },
  }
}
