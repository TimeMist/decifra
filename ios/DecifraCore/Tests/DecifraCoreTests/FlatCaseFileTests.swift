import DecifraCore
import Testing

func flat(_ change: (inout FlatCaseFile) -> Void = { _ in }) -> FlatCaseFile {
  var f = FlatCaseFile(agency: "financas", letterType: "coima", summary: "s", urgency: "soon",
                       deadlineKind: "relative", deadlineDate: "", deadlineCount: 15, deadlineUnit: "business_days",
                       deadlineFrom: "receiving this letter", deadlineQuote: "15 dias úteis", amountValue: 150, amountQuote: "€ 150,00",
                       explanation: "e", nextSteps: ["Pay"], documents: ["Notice"], glossary: [GlossaryEntry(term: "coima", meaning: "fine")],
                       consequencesIfIgnored: "c", confidenceNotes: "n")
  change(&f)
  return f
}

@Test func flatRelativeDeadlineAndAmount() {
  let cf = flat().caseFile
  #expect(cf.deadline == .relative(count: 15, unit: "business_days", from: "receiving this letter", sourceQuote: "15 dias úteis"))
  #expect(cf.amount == Amount(value: 150, currency: "EUR", sourceQuote: "€ 150,00"))
  #expect(cf.nextSteps == ["Pay"] && cf.glossary.count == 1 && cf.letterType == "coima")
}

@Test func flatAbsoluteDeadline() {
  #expect(flat { $0.deadlineKind = "absolute"; $0.deadlineDate = "2026-12-09"; $0.deadlineQuote = "9 de dezembro de 2026" }.caseFile.deadline
    == .absolute(date: "2026-12-09", sourceQuote: "9 de dezembro de 2026"))
}

@Test func flatMissingPiecesBecomeNull() {
  // What the spike saw on device: relative with no count, and amountQuote "null".
  #expect(flat { $0.deadlineCount = nil }.caseFile.deadline == nil)
  #expect(flat { $0.deadlineKind = "none" }.caseFile.deadline == nil)
  #expect(flat { $0.deadlineKind = "absolute"; $0.deadlineDate = "" }.caseFile.deadline == nil)
  #expect(flat { $0.amountValue = nil }.caseFile.amount == nil)
  #expect(flat { $0.amountQuote = "null" }.caseFile.amount == nil)
  // Guided generation fills required numbers with 0 for "none".
  #expect(flat { $0.deadlineCount = 0 }.caseFile.deadline == nil)
  #expect(flat { $0.amountValue = 0 }.caseFile.amount == nil)
}
