import DecifraCore
import Foundation
import Testing

@Test func thereAreThirteenSamples() { #expect(Samples.names.count == 13) }

@Test(arguments: Samples.names) func noSamplePIISurvives(_ name: String) {
  let out = squash(Redactor.redact(Samples.letter(name), rules: testRules).redacted)
  for value in Samples.pii(name) { #expect(!out.contains(squash(value)), "\(value) survived") }
}

@Test(arguments: Samples.names) func restoreRoundTrips(_ name: String) {
  let text = Samples.letter(name)
  let r = Redactor.redact(text, rules: testRules)
  #expect(Redactor.restore(r.redacted, map: r.map) == text)
}

@Test func restoreLeavesUnknownPlaceholders() {
  #expect(Redactor.restore("Hi [NAME_1] and [NAME_9]", map: ["[NAME_1]": "Rahul"]) == "Hi Rahul and [NAME_9]")
}

@Test func caseFileRestoreAndSeal() throws {
  let cf = try JSONDecoder().decode(CaseFile.self, from: Data(webCaseFileJSON.utf8))
  let map = ["[NAME_1]": "Oleksandr Kovalenko"]
  let restored = Redactor.restore(cf, map: map)
  #expect(restored.summary == "A fine for Oleksandr Kovalenko.")
  let (sealed, newMap) = Redactor.seal(restored, known: map, rules: testRules)
  #expect(sealed == cf)
  #expect(newMap == map)
}
