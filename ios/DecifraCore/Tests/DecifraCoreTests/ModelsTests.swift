import DecifraCore
import Foundation
import Testing

// Same as caseFile() in web/src/ai/ai.test.ts.
let webCaseFileJSON = #"""
{"agency":"financas","letterType":"coima","summary":"A fine for [NAME_1].","urgency":"soon",
"deadline":{"kind":"relative","count":15,"unit":"business_days","from":"receiving this letter","sourceQuote":"15 dias úteis a contar da notificação"},
"amount":{"value":150,"currency":"EUR","sourceQuote":"€ 150,00"},
"explanation":"x","nextSteps":["Pay"],"documents":[],"glossary":[{"term":"coima","meaning":"fine"}],
"consequencesIfIgnored":"y","confidenceNotes":""}
"""#

@Test func caseFileDecodesWebJSON() throws {
  let cf = try JSONDecoder().decode(CaseFile.self, from: Data(webCaseFileJSON.utf8))
  #expect(cf.deadline == .relative(count: 15, unit: "business_days", from: "receiving this letter", sourceQuote: "15 dias úteis a contar da notificação"))
  #expect(cf.amount == Amount(value: 150, currency: "EUR", sourceQuote: "€ 150,00"))
  #expect(cf.glossary == [GlossaryEntry(term: "coima", meaning: "fine")])
}

@Test func caseFileDecodesNullDeadline() throws {
  let json = webCaseFileJSON.replacingOccurrences(of: #"{"kind":"relative","count":15,"unit":"business_days","from":"receiving this letter","sourceQuote":"15 dias úteis a contar da notificação"}"#, with: "null")
  #expect(try JSONDecoder().decode(CaseFile.self, from: Data(json.utf8)).deadline == nil)
}

@Test func deadlineRoundTripsKind() throws {
  let d = Deadline.absolute(date: "2026-12-15", sourceQuote: "x")
  let data = try JSONEncoder().encode(d)
  let obj = try JSONSerialization.jsonObject(with: data) as! [String: Any]
  #expect(obj["kind"] as? String == "absolute")
  #expect(obj["date"] as? String == "2026-12-15")
  #expect(try JSONDecoder().decode(Deadline.self, from: data) == d)
}

@Test func letterRoundTrips() throws {
  let cf = try JSONDecoder().decode(CaseFile.self, from: Data(webCaseFileJSON.utf8))
  let letter = Letter(
    id: UUID(), createdAt: Date(timeIntervalSince1970: 1_000), title: "A fine", pages: ["texto"], originalText: "texto",
    redaction: Redaction(redacted: "[NAME_1]", map: ["[NAME_1]": "Ana"]), caseFile: cf, caseSource: .onDevice,
    receivedOn: "2026-11-20", doneSteps: [0],
    qa: [QA(question: "q", answer: "a", source: .inCloud, at: Date(timeIntervalSince1970: 2_000))])
  let data = try JSONEncoder().encode(letter)
  #expect(try JSONDecoder().decode(Letter.self, from: data) == letter)
  #expect(String(decoding: data, as: UTF8.self).contains(#""caseSource":"on_device""#))
}
