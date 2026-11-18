import type { Brain, CaseFile, InferenceSourceValue, Receipt, Redaction, RouteDecision } from '../types'
import { fill, generate, parseJson, reRedact } from './models'
import { validateCaseFile } from './validate'

export type ReceiptDraft = Omit<Receipt, 'id' | 'letterId' | 'at'>

/** Local: original text on the device. Cloud: redacted text only. The case file comes back redacted either way. */
export async function readLetter(text: string, red: Redaction, decision: RouteDecision, brain: Brain):
  Promise<{ caseFile: CaseFile; source: InferenceSourceValue; receipt?: ReceiptDraft }> {
  const local = decision.route === 'local'
  const letterText = local ? text : red.redacted
  const prompt = fill(brain.prompts.readLetter, { letter: letterText })
  const out = await generate(decision.route, prompt, brain, brain.caseFileSchema)
  const valid = validateCaseFile(parseJson<CaseFile>(out.text), letterText)
  const caseFile = local ? reRedactDeep(valid, red.map) : valid
  return { caseFile, source: out.source, receipt: local ? undefined : { kind: 'read', model: brain.cloudModel, sentText: prompt } }
}

function reRedactDeep<T>(value: T, map: Record<string, string>): T {
  const walk = (v: unknown): unknown =>
    typeof v === 'string' ? reRedact(v, map)
      : Array.isArray(v) ? v.map(walk)
        : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v
  return walk(value) as T
}
