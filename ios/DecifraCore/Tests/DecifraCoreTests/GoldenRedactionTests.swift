import DecifraCore
import Foundation
import Testing

// samples/redaction-golden.json is written by web/src/redact/golden.test.ts; Swift must match it byte for byte.
struct Golden: Decodable {
  struct Case: Decodable, CustomTestStringConvertible, Sendable {
    let name, input, redacted: String
    let map: [String: String]
    let known: [String: String]?
    let phrase: String?
    var testDescription: String { name }
  }
  let cases, seal, custom: [Case]
}

let golden = try! JSONDecoder().decode(Golden.self, from: repoFile("samples/redaction-golden.json"))

@Test(arguments: golden.cases) func goldenRedactMatchesWeb(_ c: Golden.Case) {
  let r = Redactor.redact(c.input, rules: testRules)
  expectSame(r, c)
}

@Test(arguments: golden.seal) func goldenSealMatchesWeb(_ c: Golden.Case) {
  let r = Redactor.sealKnown(c.input, known: c.known!, rules: testRules)
  expectSame(r, c)
}

@Test(arguments: golden.custom) func goldenCustomMatchesWeb(_ c: Golden.Case) {
  let r = Redactor.addCustom(Redactor.redact(c.input, rules: testRules), phrase: c.phrase!)
  expectSame(r, c)
}

@Test func goldenFileHasEveryCase() {
  #expect(golden.cases.count == 32 && golden.seal.count == 4 && golden.custom.count == 2)
}

/// Byte-level comparison: Swift `==` on String ignores composed vs decomposed accents, which is exactly what must match.
func expectSame(_ r: Redaction, _ c: Golden.Case) {
  #expect(Array(r.redacted.utf16) == Array(c.redacted.utf16), "\(r.redacted.debugDescription)")
  #expect(r.map.mapValues { Array($0.utf16) } == c.map.mapValues { Array($0.utf16) }, "\(r.map)")
}
