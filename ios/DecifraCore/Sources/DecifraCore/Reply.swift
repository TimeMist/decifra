import Foundation

/// What the user wants their reply to say (same choices and wording as web/src/ai/reply.ts).
public enum ReplyIntent: String, CaseIterable, Sendable {
  case moreTime = "more_time", sendDocuments = "send_documents", dispute, question

  /// Goes into the prompt.
  public var instruction: String {
    switch self {
    case .moreTime: "ask for more time to respond"
    case .sendDocuments: "send the requested documents"
    case .dispute: "disagree with the decision and ask for it to be reviewed"
    case .question: "ask a question about the letter"
    }
  }

  /// Shown to the user.
  public var label: String {
    switch self {
    case .moreTime: "Ask for more time"
    case .sendDocuments: "Send the documents they asked for"
    case .dispute: "Disagree and ask for a review"
    case .question: "Ask a question"
    }
  }
}

public struct ReplyDraft: Sendable {
  public let portuguese, english: String
  public let receipt: Receipt
}

extension LetterService {
  /// The exact, sealed prompt the review gate shows; the user can hide more before sending it.
  public func buildReplyPrompt(_ intent: ReplyIntent, note: String, letter: Letter) -> Redaction {
    let trimmed = note.trimmingCharacters(in: .whitespacesAndNewlines)
    let raw = Self.fill(brain.prompts.reply, [
      "intent": intent.instruction,
      "note": trimmed.isEmpty ? "none" : trimmed,
      "caseFile": Self.json(letter.caseFile),
      "letter": letter.redaction.redacted,
    ])
    return Redactor.sealKnown(raw, known: letter.redaction.map, rules: brain.redaction)
  }

  /// Always cloud; sends `prompt.redacted` exactly as shown and restores the draft on the device.
  public func draftReply(_ prompt: Redaction, letterId: UUID) async throws -> ReplyDraft {
    struct Out: Decodable { let portuguese, english: String }
    let receipt = Receipt(id: UUID(), letterId: letterId, at: Date(), kind: "reply", model: brain.cloudModel, sentText: prompt.redacted)
    do {
      let out = try await model.respond(prompt.redacted, route: .cloudRedacted, history: [])
      let draft = try Self.parseJSON(out.text, as: Out.self)
      return ReplyDraft(portuguese: Redactor.restore(draft.portuguese, map: prompt.map),
                        english: Redactor.restore(draft.english, map: prompt.map), receipt: receipt)
    } catch { throw CloudSendFailed(receipt: receipt, underlying: error) }
  }
}
