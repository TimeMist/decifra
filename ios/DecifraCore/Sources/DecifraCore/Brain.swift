import Foundation

/// A jurisdiction pack's `redaction`. Patterns are JavaScript regex source; `JSRegex` compiles them with JS semantics.
public struct RedactionRules: Codable, Equatable, Sendable {
  /// `check: "nif_pt"` keeps only matches with a valid Portuguese NIF check digit.
  public struct Pattern: Codable, Equatable, Sendable { public var kind, regex, flags: String; public var check: String? }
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

public struct Prompts: Codable, Equatable, Sendable {
  public var readLetter, followUp, reply, extraNames: String
  /// A pack's prompt vars filled in, leaving per-call vars such as {{letter}} in place.
  func resolved(_ vars: [String: String]) -> Prompts {
    let f = { (t: String) in LetterService.fill(t, vars) }
    return Prompts(readLetter: f(readLetter), followUp: f(followUp), reply: f(reply), extraNames: f(extraNames))
  }
}

/// shared/brain/jurisdictions/<id>.json: everything that is specific to one country.
public struct Jurisdiction: Codable, Equatable, Sendable {
  public struct OCRLanguages: Codable, Equatable, Sendable { public var tesseract, vision: String }
  public var id, country, name, currency, replyLanguageName, agenciesLabel: String
  public var ocr: OCRLanguages
  public var agencies: [String]
  public var letterTypes: String
  public var promptVars: [String: String]
  public var holidays: [String]
  public var redaction: RedactionRules
  /// Agencies whose letters are always urgent, with the first next step the user must see (a court: a lawyer).
  public struct AlwaysActNow: Codable, Equatable, Sendable { public var agency, firstStep: String }
  public var alwaysActNow: [AlwaysActNow]?
  /// Official pages for forms, documents and services letters mention (`match` is a case-insensitive regex).
  public struct DocumentLink: Codable, Equatable, Sendable { public var match, title, url: String }
  public var documentLinks: [DocumentLink]?

  /// The pack's official pages whose names appear in any of `texts`, in pack order, each once.
  public func officialLinks(_ texts: [String]) -> [DocumentLink] {
    let all = texts.joined(separator: "\n")
    return (documentLinks ?? []).filter { JSRegex.make($0.match, flags: "iu").test(all) }
  }

  public static let defaultID = "pt"
  /// Bundled packs by id. Holidays and OCR language are read from these, not Remote Config, so they work offline.
  public static let bundled: [String: Jurisdiction] = Dictionary(uniqueKeysWithValues: ["pt", "es"].map {
    ($0, try! JSONDecoder().decode(Jurisdiction.self, from: Brain.bundledFile($0, in: "brain/jurisdictions")))
  })
  public static func forID(_ id: String?) -> Jurisdiction { bundled[id ?? defaultID] ?? bundled[defaultID]! }
}

/// Prompts, schema, rules and cloud model: bundled defaults, overridden by the same Remote Config params as the web.
public struct Brain: Equatable, Sendable {
  public var prompts: Prompts
  public var caseFileSchemaJSON: String
  public var redaction: RedactionRules
  public var routing: RoutingRules
  public var cloudModel: String
  public var jurisdiction: Jurisdiction

  static func bundledFile(_ name: String, in dir: String = "brain") -> Data {
    try! Data(contentsOf: Bundle.module.url(forResource: name, withExtension: "json", subdirectory: dir)!)
  }

  static let bundledTemplates = try! JSONDecoder().decode(Prompts.self, from: bundledFile("prompts"))

  public static let bundled = bundled(Jurisdiction.defaultID)

  /// The bundled brain for one pack (an unknown id gets Portugal's).
  public static func bundled(_ id: String) -> Brain {
    let pack = Jurisdiction.forID(id)
    return Brain(
      prompts: bundledTemplates.resolved(pack.promptVars),
      caseFileSchemaJSON: String(decoding: bundledFile("case-file.schema"), as: UTF8.self),
      redaction: pack.redaction,
      routing: try! JSONDecoder().decode(RoutingRules.self, from: bundledFile("routing")),
      cloudModel: "gemini-3.5-flash-lite",
      jurisdiction: pack)
  }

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

  /// The remote pack for `defaults.jurisdiction.id` merged over the bundled one, one level deeper for its redaction rules.
  /// A remote rule set with a bad regex keeps the bundled rules whole.
  static func pack(_ raw: String?, _ base: Jurisdiction) -> Jurisdiction {
    guard let raw, let all = try? JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any],
          let remote = all[base.id] as? [String: Any],
          var merged = try? JSONSerialization.jsonObject(with: JSONEncoder().encode(base)) as? [String: Any] else { return base }
    var red = merged["redaction"] as! [String: Any]
    if let r = remote["redaction"] as? [String: Any] { red.merge(r) { _, new in new } }
    merged.merge(remote) { _, new in new }
    merged["redaction"] = red
    merged["id"] = base.id
    guard let data = try? JSONSerialization.data(withJSONObject: merged),
          var p = try? JSONDecoder().decode(Jurisdiction.self, from: data) else { return base }
    if !p.redaction.compiles { p.redaction = base.redaction }
    return p
  }

  /// Each Remote Config param falls back to its default on its own. `prompts_v2` (templates) and `jurisdictions`
  /// replaced `prompts` and `redaction_rules`, which stay in the template, resolved for Portugal, for builds already shipped.
  public static func parse(values: [String: String], defaults: Brain) -> Brain {
    let p = pack(values["jurisdictions"], defaults.jurisdiction)
    return Brain(
      prompts: merged(values["prompts_v2"], bundledTemplates).resolved(p.promptVars),
      caseFileSchemaJSON: mergedObject(values["case_file_schema"], over: Data(defaults.caseFileSchemaJSON.utf8))
        .map { String(decoding: $0, as: UTF8.self) } ?? defaults.caseFileSchemaJSON,
      redaction: p.redaction,
      routing: { let r = merged(values["routing"], defaults.routing); return r.charsPerToken > 0 ? r : defaults.routing }(),
      cloudModel: values["cloud_model"].flatMap { $0.isEmpty ? nil : $0 } ?? defaults.cloudModel,
      jurisdiction: p)
  }
}
