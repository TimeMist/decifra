import Foundation

/// The flat shape the app's `@Generable GenCaseFile` produces (guided generation has no `anyOf`), mapped to `CaseFile`.
/// Incomplete deadlines or amounts become nil; `Validator` then checks what remains against the letter.
public struct FlatCaseFile: Equatable, Sendable {
  public var agency, letterType, summary, urgency: String
  public var deadlineKind, deadlineDate: String
  public var deadlineCount: Int?
  public var deadlineUnit, deadlineFrom, deadlineQuote: String
  public var amountValue: Double?
  public var amountQuote: String
  public var explanation: String
  public var nextSteps, documents: [String]
  public var glossary: [GlossaryEntry]
  public var consequencesIfIgnored, confidenceNotes: String

  public init(agency: String, letterType: String, summary: String, urgency: String, deadlineKind: String, deadlineDate: String,
              deadlineCount: Int?, deadlineUnit: String, deadlineFrom: String, deadlineQuote: String, amountValue: Double?,
              amountQuote: String, explanation: String, nextSteps: [String], documents: [String], glossary: [GlossaryEntry],
              consequencesIfIgnored: String, confidenceNotes: String) {
    self.agency = agency; self.letterType = letterType; self.summary = summary; self.urgency = urgency
    self.deadlineKind = deadlineKind; self.deadlineDate = deadlineDate; self.deadlineCount = deadlineCount
    self.deadlineUnit = deadlineUnit; self.deadlineFrom = deadlineFrom; self.deadlineQuote = deadlineQuote
    self.amountValue = amountValue; self.amountQuote = amountQuote; self.explanation = explanation
    self.nextSteps = nextSteps; self.documents = documents; self.glossary = glossary
    self.consequencesIfIgnored = consequencesIfIgnored; self.confidenceNotes = confidenceNotes
  }

  public var caseFile: CaseFile {
    let deadline: Deadline? = switch deadlineKind {
    case "absolute" where !deadlineDate.isEmpty: .absolute(date: deadlineDate, sourceQuote: deadlineQuote)
    case "relative": deadlineCount.flatMap { $0 <= 0 ? nil : .relative(count: $0, unit: deadlineUnit, from: deadlineFrom, sourceQuote: deadlineQuote) }
    default: nil
    }
    let quote = amountQuote.trimmingCharacters(in: .whitespaces)
    let amount = amountValue.flatMap { v in v <= 0 || quote.isEmpty || quote == "null" ? nil : Amount(value: v, currency: "EUR", sourceQuote: amountQuote) }
    return CaseFile(agency: agency, letterType: letterType, summary: summary, urgency: urgency, deadline: deadline, amount: amount,
                    explanation: explanation, nextSteps: nextSteps, documents: documents, glossary: glossary,
                    consequencesIfIgnored: consequencesIfIgnored, confidenceNotes: confidenceNotes)
  }
}
