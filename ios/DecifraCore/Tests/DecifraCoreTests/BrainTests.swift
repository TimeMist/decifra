@testable import DecifraCore
import Foundation
import Testing

let caseFileKeys = ["agency", "letterType", "summary", "urgency", "deadline", "amount", "explanation",
                    "nextSteps", "documents", "glossary", "consequencesIfIgnored", "confidenceNotes"]

@Test func parseFallsBackPerParam() {
  let b = Brain.parse(values: ["cloud_model": "gemini-x", "routing": "{bad json"], defaults: .bundled)
  #expect(b.cloudModel == "gemini-x")
  #expect(b.routing == Brain.bundled.routing)
  #expect(b.prompts == Brain.bundled.prompts)
}

@Test func parseUsesValidJSONParams() {
  let b = Brain.parse(values: ["routing": #"{"chromeLocalLanguages":[],"onDeviceMaxTokens":100,"charsPerToken":3,"appleOnDeviceMaxTokens":50}"#], defaults: .bundled)
  #expect(b.routing == RoutingRules(chromeLocalLanguages: [], onDeviceMaxTokens: 100, charsPerToken: 3, appleOnDeviceMaxTokens: 50))
}

@Test func parseFillsFieldsMissingFromOlderRemoteValue() throws {
  let pack = try JSONSerialization.jsonObject(with: repoFile("shared/brain/jurisdictions/pt.json")) as! [String: Any]
  var old = pack["redaction"] as! [String: Any]
  old["nameParticles"] = nil
  let raw = String(decoding: try JSONSerialization.data(withJSONObject: ["pt": ["redaction": old, "currency": "XXX"]]), as: UTF8.self)
  let b = Brain.parse(values: ["jurisdictions": raw], defaults: .bundled)
  #expect(b.redaction.nameParticles == Brain.bundled.redaction.nameParticles)
  #expect(b.jurisdiction.currency == "XXX" && b.jurisdiction.holidays == Brain.bundled.jurisdiction.holidays)
  // An older routing value without appleOnDeviceMaxTokens keeps the bundled one.
  let r = Brain.parse(values: ["routing": #"{"onDeviceMaxTokens":100}"#], defaults: .bundled).routing
  #expect(r.appleOnDeviceMaxTokens == 3000 && r.onDeviceMaxTokens == 100)
}

@Test func parseIgnoresValueOfWrongType() {
  #expect(Brain.parse(values: ["routing": "[1,2]", "prompts_v2": #""x""#, "jurisdictions": #"{"pt":[1]}"#, "routing2": "{}"], defaults: .bundled) == Brain.bundled)
  #expect(Brain.parse(values: ["routing": #"{"charsPerToken":"four"}"#], defaults: .bundled).routing == Brain.bundled.routing)
}

@Test func bundledDefaults() throws {
  let b = Brain.bundled
  #expect(b.routing == RoutingRules(chromeLocalLanguages: ["en", "es", "de", "fr", "ja"], onDeviceMaxTokens: 6000, charsPerToken: 4, appleOnDeviceMaxTokens: 3000))
  #expect(b.cloudModel == "gemini-3.5-flash-lite")
  #expect(b.prompts.readLetter.contains("{{letter}}"))
  #expect(b.prompts.followUp.contains("{{caseFile}}") && b.prompts.followUp.contains("{{question}}"))
  #expect(b.prompts.reply.contains("{{intent}}"))
  let schema = try JSONSerialization.jsonObject(with: Data(b.caseFileSchemaJSON.utf8)) as! [String: Any]
  #expect(Set(schema["required"] as! [String]).isSuperset(of: caseFileKeys))
}

@Test func bundledBrainMatchesSharedBrain() throws {
  // Guards against forgetting scripts/sync-brain.sh after editing shared/brain.
  for name in ["prompts", "routing", "case-file.schema", "jurisdictions/pt"] {
    let shared = try JSONSerialization.jsonObject(with: repoFile("shared/brain/\(name).json")) as! NSDictionary
    let parts = name.split(separator: "/").map(String.init)
    let bundled = try JSONSerialization.jsonObject(with: parts.count == 2
      ? Brain.bundledFile(parts[1], in: "brain/\(parts[0])") : Brain.bundledFile(name)) as! NSDictionary
    #expect(shared == bundled, "\(name) out of sync: run scripts/sync-brain.sh")
  }
}

@Test("a redaction pattern that doesn't compile keeps all the bundled rules")
func parseRejectsBadRegex() throws {
  for bad in [#"{"patterns":[{"kind":"NIF","regex":"(unclosed","flags":"g"}]}"#,
              #"{"postcode":"[z-a]"}"#,
              #"{"labelled":[{"kind":"NIF","labels":["NIF"],"value":"(?<v>x"}]}"#,
              #"{"salutations":["Exmo("]}"#] {
    let b = Brain.parse(values: ["jurisdictions": #"{"pt":{"redaction":"# + bad + "}}"], defaults: .bundled)
    #expect(b.redaction == Brain.bundled.redaction, "\(bad)")
    _ = Redactor.redact("NIF 245789111", rules: b.redaction) // must not crash
  }
}

@Test("routing with a zero or negative token ratio keeps the bundled routing")
func parseRejectsBadRouting() {
  for v in ["0", "-1"] {
    let b = Brain.parse(values: ["routing": #"{"charsPerToken":"# + v + "}"], defaults: .bundled)
    #expect(b.routing == Brain.bundled.routing)
    _ = Router.estimateTokens("abc", rules: b.routing)
  }
}

@Test("the resolved Portuguese prompts name every Portuguese agency")
func resolvedPortuguesePrompts() {
  let p = Brain.bundled.prompts
  #expect(p.readLetter.contains("official letters from Finanças (the tax authority), AIMA (the immigration agency), Segurança Social"))
  #expect(p.readLetter.contains(#"- agency is "financas", "aima", "seguranca_social", "ansr""#))
  #expect(p.followUp.contains("about an official Portuguese letter"))
  #expect(p.reply.contains("in European Portuguese (formal register, as used with Portuguese public services) to"))
  for t in [p.readLetter, p.followUp, p.reply, p.extraNames] {
    for v in ["intro", "agencyRule", "letterOrigin", "replyLanguage"] { #expect(!t.contains("{{\(v)}}")) }
  }
  #expect(Brain.bundled.jurisdiction.agencies == ["financas", "aima", "seguranca_social", "ansr", "tribunal", "imt", "camara_municipal", "sns", "irn"] && Brain.bundled.jurisdiction.ocr.vision == "pt-PT")
}
