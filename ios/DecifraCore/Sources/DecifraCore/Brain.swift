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
