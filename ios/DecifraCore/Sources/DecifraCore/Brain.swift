import Foundation

/// shared/brain/redaction-rules.json. Patterns are JavaScript regex source; `JSRegex` compiles them with JS semantics.
public struct RedactionRules: Codable, Equatable, Sendable {
  public struct Pattern: Codable, Equatable, Sendable { public var kind, regex, flags: String }
  public struct Labelled: Codable, Equatable, Sendable { public var kind: String; public var labels: [String]; public var value: String }
  public var patterns: [Pattern]
  public var labelled: [Labelled]
  public var salutations: [String]
  public var postcode: String
  public var addressLine: String
  public var nameParticles: [String]
}

/// shared/brain/routing.json. `chromeLocalLanguages`/`onDeviceMaxTokens` are the web's; the iPhone uses `appleOnDeviceMaxTokens`.
extension RedactionRules {
  /// Every regex the redactor builds from these rules compiles. A remote rule set with one bad pattern is
  /// rejected whole: dropping a single rule would quietly weaken redaction.
  var compiles: Bool {
    do {
      _ = try JSRegex.compile(postcode, flags: "u")
      _ = try JSRegex.compile(addressLine, flags: "iu")
      for s in salutations { _ = try JSRegex.compile(s, flags: "iu") }
      for l in labelled { _ = try JSRegex.compile(Redactor.labelledSource(l), flags: "iu") }
      for p in patterns { _ = try JSRegex.compile(p.regex, flags: p.flags) }
      return true
    } catch { return false }
  }
}

public struct RoutingRules: Codable, Equatable, Sendable {
  public var chromeLocalLanguages: [String]
  public var onDeviceMaxTokens: Int
  public var charsPerToken: Int
  public var appleOnDeviceMaxTokens: Int
  public init(chromeLocalLanguages: [String], onDeviceMaxTokens: Int, charsPerToken: Int, appleOnDeviceMaxTokens: Int) {
    self.chromeLocalLanguages = chromeLocalLanguages; self.onDeviceMaxTokens = onDeviceMaxTokens
    self.charsPerToken = charsPerToken; self.appleOnDeviceMaxTokens = appleOnDeviceMaxTokens
  }
}

public struct Prompts: Codable, Equatable, Sendable { public var readLetter, followUp, reply, extraNames: String }

/// Prompts, schema, rules and cloud model: bundled defaults, overridden by the same Remote Config params as the web.
public struct Brain: Equatable, Sendable {
  public var prompts: Prompts
  public var caseFileSchemaJSON: String
  public var redaction: RedactionRules
  public var routing: RoutingRules
  public var cloudModel: String

  static func bundledFile(_ name: String) -> Data {
    try! Data(contentsOf: Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "brain")!)
  }

  public static let bundled: Brain = {
    let d = JSONDecoder()
    return Brain(
      prompts: try! d.decode(Prompts.self, from: bundledFile("prompts")),
      caseFileSchemaJSON: String(decoding: bundledFile("case-file.schema"), as: UTF8.self),
      redaction: try! d.decode(RedactionRules.self, from: bundledFile("redaction-rules")),
      routing: try! d.decode(RoutingRules.self, from: bundledFile("routing")),
      cloudModel: "gemini-3.5-flash-lite")
  }()

  /// A remote JSON object merged over its default's top-level keys; anything else (bad JSON, wrong type) keeps the default.
  static func mergedObject(_ raw: String?, over fallback: Data) -> Data? {
    guard let raw, !raw.isEmpty,
          let remote = try? JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any],
          var base = try? JSONSerialization.jsonObject(with: fallback) as? [String: Any] else { return nil }
    base.merge(remote) { _, new in new }
    return try? JSONSerialization.data(withJSONObject: base, options: [.sortedKeys])
  }

  static func merged<T: Codable>(_ raw: String?, _ fallback: T) -> T {
    guard let base = try? JSONEncoder().encode(fallback), let data = mergedObject(raw, over: base),
          let v = try? JSONDecoder().decode(T.self, from: data) else { return fallback }
    return v
  }

  /// Each Remote Config param falls back to its default on its own.
  public static func parse(values: [String: String], defaults: Brain) -> Brain {
    Brain(
      prompts: merged(values["prompts"], defaults.prompts),
      caseFileSchemaJSON: mergedObject(values["case_file_schema"], over: Data(defaults.caseFileSchemaJSON.utf8))
        .map { String(decoding: $0, as: UTF8.self) } ?? defaults.caseFileSchemaJSON,
      redaction: { let r = merged(values["redaction_rules"], defaults.redaction); return r.compiles ? r : defaults.redaction }(),
      routing: { let r = merged(values["routing"], defaults.routing); return r.charsPerToken > 0 ? r : defaults.routing }(),
      cloudModel: values["cloud_model"].flatMap { $0.isEmpty ? nil : $0 } ?? defaults.cloudModel)
  }
}
