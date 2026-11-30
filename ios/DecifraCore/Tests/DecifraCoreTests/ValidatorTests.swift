import DecifraCore
import Foundation
import Testing

let baseCF = try! JSONDecoder().decode(CaseFile.self, from: Data(webCaseFileJSON.utf8))
let quoteLetter = "Pague € 150,00 no prazo de 15 dias úteis, até 15/12/2026. Total: € 1.234,56."

func v(_ change: (inout CaseFile) -> Void) -> CaseFile {
  var cf = baseCF
  change(&cf)
  return Validator.validate(cf, letterText: quoteLetter, jurisdiction: pt)
}

@Test func dropsImpossibleDate() { #expect(v { $0.deadline = .absolute(date: "2031-13-45", sourceQuote: "até 15/12/2026") }.deadline == nil) }
@Test func dropsDateContradictingQuote() { #expect(v { $0.deadline = .absolute(date: "2026-12-16", sourceQuote: "até 15/12/2026") }.deadline == nil) }
@Test func keepsDateMatchingQuote() { #expect(v { $0.deadline = .absolute(date: "2026-12-15", sourceQuote: "até 15/12/2026") }.deadline != nil) }
@Test func dropsTooShortQuote() { #expect(v { $0.deadline = .absolute(date: "2026-12-15", sourceQuote: "a") }.deadline == nil) }
@Test func dropsCountNotInQuote() {
  #expect(v { $0.deadline = .relative(count: 90, unit: "business_days", from: "x", sourceQuote: "15 dias úteis") }.deadline == nil)
}
@Test func keepsCountInQuote() {
  #expect(v { $0.deadline = .relative(count: 15, unit: "business_days", from: "x", sourceQuote: "15 dias úteis") }.deadline != nil)
}
@Test("working days only when the letter says so: the unit follows the letter, not the model") func unitFollowsLetter() {
  func unit(_ text: String, _ unit: String, _ quote: String) -> Deadline? {
    Validator.validate({ var c = baseCF; c.deadline = .relative(count: 10, unit: unit, from: "x", sourceQuote: quote); return c }(), letterText: text, jurisdiction: pt).deadline
  }
  func want(_ unit: String, _ quote: String) -> Deadline { .relative(count: 10, unit: unit, from: "x", sourceQuote: quote) }
  #expect(unit("no prazo de 10 dias a contar da receção", "business_days", "10 dias a contar da receção") == want("calendar_days", "10 dias a contar da receção"))
  #expect(unit("no prazo de 10 dias úteis a contar", "calendar_days", "10 dias úteis") == want("business_days", "10 dias úteis"))
  #expect(unit("no prazo de 10 dias úteis a contar", "business_days", "10 dias") == want("business_days", "10 dias"))
  #expect(unit("en el plazo de 10 días hábiles", "business_days", "10 días hábiles") == want("business_days", "10 días hábiles"))
}
@Test func dropsBadUnitOrZeroCount() {
  #expect(v { $0.deadline = .relative(count: 15, unit: "weeks", from: "x", sourceQuote: "15 dias úteis") }.deadline == nil)
  #expect(v { $0.deadline = .relative(count: 0, unit: "business_days", from: "x", sourceQuote: "15 dias úteis") }.deadline == nil)
}
@Test func dropsQuoteNotInLetter() { #expect(v { $0.deadline = .absolute(date: "2026-12-15", sourceQuote: "até 15/12/2026 sem falta") }.deadline == nil) }
@Test func dropsAmountNotInQuote() { #expect(v { $0.amount = Amount(value: 99999, currency: "EUR", sourceQuote: "€ 150,00") }.amount == nil) }
@Test func keepsPortugueseNumberFormat() {
  #expect(v { $0.amount = Amount(value: 1234.56, currency: "USD", sourceQuote: "€ 1.234,56") }.amount == Amount(value: 1234.56, currency: "EUR", sourceQuote: "€ 1.234,56"))
}
@Test func letterTypeNotPlainIdBecomesOther() {
  #expect(Validator.validate({ var c = baseCF; c.letterType = "coima/../x"; return c }(), letterText: "texto", jurisdiction: pt).letterType == "other")
  #expect(Validator.validate({ var c = baseCF; c.letterType = "coima, falta_entrega"; return c }(), letterText: "texto", jurisdiction: pt).letterType == "other")
}
@Test func marksNonLettersAsOther() {
  let cf = Validator.validate({ var c = baseCF; c.agency = "zzz"; c.urgency = "whenever"; return c }(), letterText: "texto", jurisdiction: pt)
  #expect(cf.agency == "other" && cf.urgency == "info_only")
}
@Test func quoteMatchIgnoresWhitespaceDifferences() {
  #expect(Validator.validate({ var c = baseCF; c.deadline = .absolute(date: "2026-12-15", sourceQuote: "até\n15/12/2026") ; return c }(), letterText: quoteLetter, jurisdiction: pt).deadline != nil)
}

@Test("a deadline or amount the model gave but the letter doesn't confirm is flagged, not shown as absent")
func flagsUnconfirmedValues() throws {
  let dropped = v { $0.deadline = .absolute(date: "2026-12-16", sourceQuote: "até 15/12/2026"); $0.amount = Amount(value: 99999, currency: "EUR", sourceQuote: "€ 150,00") }
  #expect(dropped.deadline == nil && dropped.amount == nil)
  #expect(dropped.unconfirmed == ["deadline", "amount"])
  // Survives storage.
  let back = try JSONDecoder().decode(CaseFile.self, from: JSONEncoder().encode(dropped))
  #expect(back.unconfirmed == ["deadline", "amount"])
}

@Test("nothing dropped means no flag, and the JSON stays the web's shape")
func noFlagWhenConfirmed() throws {
  var none = baseCF
  none.deadline = nil
  none.amount = nil
  let out = Validator.validate(none, letterText: "", jurisdiction: pt)
  #expect(out.unconfirmed == nil)
  let keys = try JSONSerialization.jsonObject(with: JSONEncoder().encode(out)) as! [String: Any]
  #expect(keys["unconfirmed"] == nil)
}

// A court letter is always urgent and leads with a lawyer (plan §3a), as on the web.
@Test func courtLetterIsActNowWithLawyerFirst() {
  let lawyer = pt.alwaysActNow!.first { $0.agency == "tribunal" }!.firstStep
  let cf = v { $0.agency = "tribunal"; $0.letterType = "citacao"; $0.urgency = "info_only"; $0.nextSteps = ["Reply within 30 days"] }
  #expect(cf.urgency == "act_now")
  #expect(cf.nextSteps == [lawyer, "Reply within 30 days"])
  #expect(lawyer.contains("lawyer"))
}
@Test func courtLawyerStepNeverRepeats() {
  let lawyer = pt.alwaysActNow!.first { $0.agency == "tribunal" }!.firstStep
  #expect(v { $0.agency = "tribunal"; $0.nextSteps = ["Gather the papers", lawyer] }.nextSteps == [lawyer, "Gather the papers"])
}
@Test func otherAgenciesKeepTheirUrgency() {
  let cf = v { $0.agency = "seguranca_social"; $0.urgency = "soon"; $0.nextSteps = ["Pay"] }
  #expect(cf.urgency == "soon" && cf.nextSteps == ["Pay"])
}
