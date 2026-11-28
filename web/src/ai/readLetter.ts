import { sealKnown, spansOf } from '../redact/redact'
import type { Brain, CaseFile, InferenceSourceValue, Receipt, Redaction, RouteDecision } from '../types'
import { fill, generate, parseJson } from './models'
import { validateCaseFile } from './validate'

export type ReceiptDraft = Omit<Receipt, 'id' | 'letterId' | 'at'>

/**
 * Local: original text on the device. Cloud: redacted text only.
 * The case file comes back redacted either way; `redaction` may gain keys for new surface forms (e.g. "MR. SILVA").
 */
export async function readLetter(text: string, red: Redaction, decision: RouteDecision, brain: Brain):
  Promise<{ caseFile: CaseFile; redaction: Redaction; source: InferenceSourceValue; receipt?: ReceiptDraft }> {
  const local = decision.route === 'local'
  const letterText = local ? text : red.redacted
  const prompt = fill(brain.prompts.readLetter, { letter: letterText })
  const out = await generate(decision.route, prompt, brain, brain.caseFileSchema)
  const valid = validateCaseFile(parseJson<CaseFile>(out.text), letterText, brain.jurisdiction)
  if (!local) return { caseFile: valid, redaction: red, source: out.source, receipt: { kind: 'read', model: brain.cloudModel, sentText: prompt } }

  let map = red.map
  const seal = (v: unknown): unknown => {
    if (typeof v === 'string') { const s = sealKnown(v, map, brain.redaction); map = s.map; return s.redacted }
    if (Array.isArray(v)) return v.map(seal)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, seal(x)]))
    return v
  }
  const caseFile = seal(valid) as CaseFile
  return { caseFile, redaction: { ...red, map, spans: spansOf(red.redacted, map) }, source: out.source }
}
