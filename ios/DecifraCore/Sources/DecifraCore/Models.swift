import Foundation

public struct Redaction: Codable, Equatable, Sendable {
  public var redacted: String
  public var map: [String: String]
  public init(redacted: String, map: [String: String]) { self.redacted = redacted; self.map = map }
}

public enum Route: String, Codable, Sendable { case local, cloudRedacted }

public struct RouteDecision: Equatable, Sendable {
  public var route: Route
  public var reason: String
  public init(route: Route, reason: String) { self.route = route; self.reason = reason }
}

public enum InferenceSource: String, Codable, Sendable { case onDevice = "on_device", inCloud = "in_cloud" }

/// JSON: {"kind":"absolute",...} | {"kind":"relative",...}, as on the web.
public enum Deadline: Codable, Equatable, Sendable {
  case absolute(date: String, sourceQuote: String)
  case relative(count: Int, unit: String, from: String, sourceQuote: String)

  private enum Keys: String, CodingKey { case kind, date, count, unit, from, sourceQuote }

  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    switch try c.decode(String.self, forKey: .kind) {
    case "absolute":
      self = .absolute(date: try c.decode(String.self, forKey: .date), sourceQuote: try c.decode(String.self, forKey: .sourceQuote))
    case "relative":
      self = .relative(count: try c.decode(Int.self, forKey: .count), unit: try c.decode(String.self, forKey: .unit),
                       from: try c.decode(String.self, forKey: .from), sourceQuote: try c.decode(String.self, forKey: .sourceQuote))
    case let kind:
      throw DecodingError.dataCorruptedError(forKey: .kind, in: c, debugDescription: "Unknown deadline kind \(kind)")
    }
  }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: Keys.self)
    switch self {
    case let .absolute(date, quote):
      try c.encode("absolute", forKey: .kind); try c.encode(date, forKey: .date); try c.encode(quote, forKey: .sourceQuote)
    case let .relative(count, unit, from, quote):
      try c.encode("relative", forKey: .kind); try c.encode(count, forKey: .count); try c.encode(unit, forKey: .unit)
      try c.encode(from, forKey: .from); try c.encode(quote, forKey: .sourceQuote)
    }
  }
}

public struct Amount: Codable, Equatable, Sendable {
  public var value: Double
  public var currency: String
  public var sourceQuote: String
  public init(value: Double, currency: String, sourceQuote: String) { self.value = value; self.currency = currency; self.sourceQuote = sourceQuote }
}

public struct GlossaryEntry: Codable, Equatable, Sendable {
  public var term: String
  public var meaning: String
  public init(term: String, meaning: String) { self.term = term; self.meaning = meaning }
}

/// Same JSON keys as the web CaseFile.
public struct CaseFile: Codable, Equatable, Sendable {
  public var agency, letterType, summary, urgency: String
  public var deadline: Deadline?
  public var amount: Amount?
  public var explanation: String
  public var nextSteps, documents: [String]
  public var glossary: [GlossaryEntry]
  public var consequencesIfIgnored, confidenceNotes: String
  /// "deadline" / "amount" when the model gave one but the letter didn't confirm it. Only written when set,
  /// so the JSON matches the web's case file otherwise.
  public var unconfirmed: [String]?

  public init(agency: String, letterType: String, summary: String, urgency: String, deadline: Deadline?, amount: Amount?,
              explanation: String, nextSteps: [String], documents: [String], glossary: [GlossaryEntry],
              consequencesIfIgnored: String, confidenceNotes: String) {
    self.agency = agency; self.letterType = letterType; self.summary = summary; self.urgency = urgency
    self.deadline = deadline; self.amount = amount; self.explanation = explanation; self.nextSteps = nextSteps
    self.documents = documents; self.glossary = glossary; self.consequencesIfIgnored = consequencesIfIgnored
    self.confidenceNotes = confidenceNotes
  }

  // The web always writes deadline/amount (null when absent); encode them the same way.
  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: CodingKeys.self)
    try c.encode(agency, forKey: .agency); try c.encode(letterType, forKey: .letterType)
    try c.encode(summary, forKey: .summary); try c.encode(urgency, forKey: .urgency)
    try c.encode(deadline, forKey: .deadline); try c.encode(amount, forKey: .amount)
    try c.encode(explanation, forKey: .explanation); try c.encode(nextSteps, forKey: .nextSteps)
    try c.encode(documents, forKey: .documents); try c.encode(glossary, forKey: .glossary)
    try c.encode(consequencesIfIgnored, forKey: .consequencesIfIgnored); try c.encode(confidenceNotes, forKey: .confidenceNotes)
    try c.encodeIfPresent(unconfirmed, forKey: .unconfirmed)
  }
}

public struct QA: Codable, Equatable, Sendable {
  public var question, answer: String
  public var source: InferenceSource
  public var at: Date
  public init(question: String, answer: String, source: InferenceSource, at: Date) {
    self.question = question; self.answer = answer; self.source = source; self.at = at
  }
}

public struct Receipt: Codable, Equatable, Sendable {
  public var id: UUID
  public var letterId: UUID
  public var at: Date
  public var kind: String
  public var model: String
  public var sentText: String
  public init(id: UUID, letterId: UUID, at: Date, kind: String, model: String, sentText: String) {
    self.id = id; self.letterId = letterId; self.at = at; self.kind = kind; self.model = model; self.sentText = sentText
  }
}

public struct Letter: Codable, Equatable, Identifiable, Sendable {
  public var id: UUID
  public var createdAt: Date
  public var title: String
  public var pages: [String]
  public var originalText: String
  public var redaction: Redaction
  public var caseFile: CaseFile
  public var caseSource: InferenceSource
  public var receivedOn: String?
  public var doneSteps: [Int]
  public var qa: [QA]
  /// Jurisdiction pack id; nil on letters saved before packs existed, which are all "pt".
  public var country: String?
  public init(id: UUID, createdAt: Date, title: String, pages: [String], originalText: String, redaction: Redaction,
              caseFile: CaseFile, caseSource: InferenceSource, receivedOn: String?, doneSteps: [Int], qa: [QA], country: String? = nil) {
    self.id = id; self.createdAt = createdAt; self.title = title; self.pages = pages; self.originalText = originalText
    self.redaction = redaction; self.caseFile = caseFile; self.caseSource = caseSource; self.receivedOn = receivedOn
    self.doneSteps = doneSteps; self.qa = qa; self.country = country
  }
}

public struct ModelReply: Sendable {
  public var text: String
  public var source: InferenceSource
  public init(text: String, source: InferenceSource) { self.text = text; self.source = source }
}

public enum ReadOutcome: Sendable {
  case done(caseFile: CaseFile, redaction: Redaction, source: InferenceSource, receipt: Receipt?)
  /// Local failed: back to the gate, never auto-cloud. Cloud failed: `receipt` records what was already sent.
  case needsReview(reason: String, receipt: Receipt? = nil)
}

public enum FollowUpOutcome: Sendable {
  case answered(QA)
  /// The question needs the cloud: show `prompt` on the review gate, then `sendFollowUp`.
  case needsGate(prompt: Redaction, reason: String)
}

/// A cloud call failed after the prompt left the device; the receipt still has to be kept.
public struct CloudSendFailed: Error, LocalizedError {
  public let receipt: Receipt
  public let underlying: any Error
  public var errorDescription: String? { (underlying as? LocalizedError)?.errorDescription ?? "\(underlying)" }
}
