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
  var old = try JSONSerialization.jsonObject(with: repoFile("shared/brain/redaction-rules.json")) as! [String: Any]
  old["nameParticles"] = nil
  let raw = String(decoding: try JSONSerialization.data(withJSONObject: old), as: UTF8.self)
  #expect(Brain.parse(values: ["redaction_rules": raw], defaults: .bundled).redaction.nameParticles == Brain.bundled.redaction.nameParticles)
  // An older routing value without appleOnDeviceMaxTokens keeps the bundled one.
  let r = Brain.parse(values: ["routing": #"{"onDeviceMaxTokens":100}"#], defaults: .bundled).routing
  #expect(r.appleOnDeviceMaxTokens == 3000 && r.onDeviceMaxTokens == 100)
}

@Test func parseIgnoresValueOfWrongType() {
  #expect(Brain.parse(values: ["routing": "[1,2]", "prompts": #""x""#, "routing2": "{}"], defaults: .bundled) == Brain.bundled)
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
  for name in ["prompts", "redaction-rules", "routing", "case-file.schema"] {
    let shared = try JSONSerialization.jsonObject(with: repoFile("shared/brain/\(name).json")) as! NSDictionary
    let bundled = try JSONSerialization.jsonObject(with: Brain.bundledFile(name)) as! NSDictionary
    #expect(shared == bundled, "\(name) out of sync: run scripts/sync-brain.sh")
  }
}
