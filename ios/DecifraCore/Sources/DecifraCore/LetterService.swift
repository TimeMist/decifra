import Foundation

/// Reads letters and answers follow-ups (port of web readLetter.ts / followUp.ts).
/// Unredacted text only goes to `.local`; every cloud prompt is sealed with `Redactor.sealKnown` right before sending.
public struct LetterService: Sendable {
  public let model: ModelClient
  public let brain: Brain

  public init(model: ModelClient, brain: Brain) { self.model = model; self.brain = brain }

  static let localFailed = "The on-device model couldn't read this letter"
  static let cloudFailed = "The cloud model couldn't read this letter. Check your connection and try again."

  private static let placeholderVar = try! NSRegularExpression(pattern: #"\{\{(\w+)\}\}"#)
  static func fill(_ template: String, _ vars: [String: String]) -> String {
    var out = ""
    var at = 0
    for m in placeholderVar.all(template) {
      let key = template.slice(m.range(at: 1).location, m.range(at: 1).location + m.range(at: 1).length)
      out += template.slice(at, m.range.location) + (vars[key] ?? template.slice(m.range.location, m.range.location + m.range.length))
      at = m.range.location + m.range.length
    }
    return out + template.slice(at)
  }

  private static let fenceOpen = try! NSRegularExpression(pattern: #"^```(?:json)?\s*"#, options: .caseInsensitive)
  private static let fenceClose = try! NSRegularExpression(pattern: #"\s*```$"#)
  static func parseJSON<T: Decodable>(_ text: String, as: T.Type) throws -> T {
    var s = text.trimmingCharacters(in: .whitespacesAndNewlines)
    s = fenceOpen.stringByReplacingMatches(in: s, range: NSRange(location: 0, length: s.u16), withTemplate: "")
    s = fenceClose.stringByReplacingMatches(in: s, range: NSRange(location: 0, length: s.u16), withTemplate: "")
    return try JSONDecoder().decode(T.self, from: Data(s.utf8))
  }

  static func json(_ cf: CaseFile) -> String {
    let e = JSONEncoder()
    e.outputFormatting = [.withoutEscapingSlashes]
    return String(decoding: try! e.encode(cf), as: UTF8.self)
  }

  /// Local: original text on the device, result sealed before it is stored. Cloud: sealed redacted text only, with a receipt.
  /// Never falls back from local to cloud: a local failure goes back to the review gate.
  public func read(text: String, redaction: Redaction, decision: RouteDecision, letterId: UUID = UUID()) async -> ReadOutcome {
    let isLocal = decision.route == .local
    let letterText = isLocal ? text : redaction.redacted
    var prompt = Self.fill(brain.prompts.readLetter, ["letter": letterText])
    var map = redaction.map
    if !isLocal {
      let sealed = Redactor.sealKnown(prompt, known: map, rules: brain.redaction)
      prompt = sealed.redacted
      map = sealed.map
    }
    let caseFile: CaseFile
    let source: InferenceSource
    do {
      let out = try await model.readCaseFile(prompt, route: decision.route)
      caseFile = Validator.validate(try Self.parseJSON(out.text, as: CaseFile.self), letterText: letterText)
      source = out.source
    } catch {
      return .needsReview(reason: isLocal ? Self.localFailed : Self.cloudFailed)
    }
    if !isLocal {
      let receipt = Receipt(id: UUID(), letterId: letterId, at: Date(), kind: "read", model: brain.cloudModel, sentText: prompt)
      return .done(caseFile: caseFile, redaction: Redaction(redacted: redaction.redacted, map: map), source: source, receipt: receipt)
    }
    let (sealedCF, sealedMap) = Redactor.seal(caseFile, known: map, rules: brain.redaction)
    return .done(caseFile: sealedCF, redaction: Redaction(redacted: redaction.redacted, map: sealedMap), source: source, receipt: nil)
  }

  /// On device when it fits (multi-turn, with the restored case file); otherwise, or if the device fails, once in the
  /// cloud with the sealed case file and no history.
  public func askFollowUp(_ q: String, letter: Letter, appleModel: AppleModelState) async throws -> (QA, Receipt?) {
    let map = letter.redaction.map
    let localPrompt = Self.fill(brain.prompts.followUp, ["caseFile": Self.json(Redactor.restore(letter.caseFile, map: map)), "question": q])
    let history = letter.qa.map { $0.question + "\n" + $0.answer }.joined(separator: "\n")
    let decision = Router.routeFollowUp(tokens: Router.estimateTokens(localPrompt + history, rules: brain.routing),
                                        appleModel: appleModel, rules: brain.routing)
    if decision.route == .local, let out = try? await model.respond(localPrompt, route: .local, history: letter.qa) {
      return (QA(question: q, answer: Redactor.restore(out.text.trimmingCharacters(in: .whitespacesAndNewlines), map: map),
                 source: out.source, at: Date()), nil)
    }
    let raw = Self.fill(brain.prompts.followUp, ["caseFile": Self.json(letter.caseFile), "question": q])
    let sealed = Redactor.sealKnown(raw, known: map, rules: brain.redaction)
    let out = try await model.respond(sealed.redacted, route: .cloudRedacted, history: [])
    let qa = QA(question: q, answer: Redactor.restore(out.text.trimmingCharacters(in: .whitespacesAndNewlines), map: sealed.map),
                source: out.source, at: Date())
    return (qa, Receipt(id: UUID(), letterId: letter.id, at: Date(), kind: "followup", model: brain.cloudModel, sentText: sealed.redacted))
  }

  /// On device only: asks the system model for names the rules missed and seals each one that occurs in the text.
  public func extraNamePass(_ r: Redaction) async -> Redaction {
    guard let out = try? await model.respond(Self.fill(brain.prompts.extraNames, ["text": r.redacted]), route: .local, history: []),
          let names = try? Self.parseJSON(out.text, as: [String].self) else { return r }
    return names.reduce(r) { acc, name in
      let n = name.jsTrim
      return n.u16 >= 2 && !Fold.findWord(acc.redacted, n).isEmpty ? Redactor.addCustom(acc, phrase: n) : acc
    }
  }
}
