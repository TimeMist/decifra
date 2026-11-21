export type PlaceholderKind =
  | 'NIF' | 'NISS' | 'IBAN' | 'POSTCODE' | 'PHONE' | 'EMAIL'
  | 'PROCESS' | 'DOCREF' | 'DOB' | 'NAME' | 'ADDRESS' | 'CUSTOM'

/** Offsets are in the redacted text. */
export interface Span { placeholder: string; kind: PlaceholderKind; start: number; end: number }

/** `map` is placeholder → real value; it never leaves the device. */
export interface Redaction { redacted: string; map: Record<string, string>; spans: Span[] }

export type Route = 'local' | 'cloud_redacted'
export interface RouteDecision { route: Route; reason: string }

export type InferenceSourceValue = 'on_device' | 'in_cloud'

export type Deadline =
  | { kind: 'absolute'; date: string; sourceQuote: string }
  | { kind: 'relative'; count: number; unit: 'business_days' | 'calendar_days'; from: string; sourceQuote: string }

export interface CaseFile {
  agency: 'financas' | 'aima' | 'other'
  letterType: string
  summary: string
  urgency: 'act_now' | 'soon' | 'info_only'
  deadline: Deadline | null
  amount: { value: number; currency: 'EUR'; sourceQuote: string } | null
  explanation: string
  nextSteps: string[]
  documents: string[]
  glossary: { term: string; meaning: string }[]
  consequencesIfIgnored: string
  confidenceNotes: string
}

export interface QA { question: string; answer: string; source: InferenceSourceValue; at: number }

export interface Letter {
  id: string
  createdAt: number
  title: string
  pages: string[]
  originalText: string
  redaction: Redaction
  /** Stored redacted; restore with `redaction.map` at render time. */
  caseFile: CaseFile
  caseSource: InferenceSourceValue
  receivedOn?: string
  doneSteps: number[]
  qa: QA[]
}

export interface Receipt {
  id: string
  letterId: string
  at: number
  kind: 'read' | 'followup' | 'reply'
  model: string
  sentText: string
}

export interface RedactionRules {
  patterns: { kind: PlaceholderKind; regex: string; flags: string }[]
  /** `value` is the regex for the token that follows one of the labels. */
  labelled: { kind: PlaceholderKind; labels: string[]; value: string }[]
  /** Regexes for the line that opens the addressee block. */
  salutations: string[]
  postcode: string
  /** Regex for a line that looks like part of a street address. */
  addressLine: string
  /** Lowercase words inside names that are never sealed on their own. */
  nameParticles: string[]
}

export interface RoutingRules {
  chromeLocalLanguages: string[]
  onDeviceMaxTokens: number
  charsPerToken: number
  /** iPhone only (Apple on-device model); unused on the web. */
  appleOnDeviceMaxTokens?: number
}

export interface Brain {
  prompts: { readLetter: string; followUp: string; reply: string }
  caseFileSchema: Record<string, unknown>
  redaction: RedactionRules
  routing: RoutingRules
  cloudModel: string
}
