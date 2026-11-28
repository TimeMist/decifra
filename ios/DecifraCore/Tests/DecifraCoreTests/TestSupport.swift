import DecifraCore
import Foundation

/// The repository root, found from this file's path (Tests/DecifraCoreTests/ → ios/DecifraCore → repo).
let repoRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
  .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

func repoFile(_ path: String) -> Data { try! Data(contentsOf: repoRoot.appendingPathComponent(path)) }

let testRules = try! JSONDecoder().decode(Jurisdiction.self, from: repoFile("shared/brain/jurisdictions/pt.json")).redaction
let pt = Jurisdiction.forID("pt")

/// Sample letters as web/test/fixtures.ts reads them.
enum Samples {
  static let all: [String] = try! FileManager.default
    .contentsOfDirectory(atPath: repoRoot.appendingPathComponent("samples/letters").path)
    .filter { $0.hasSuffix(".txt") }.map { String($0.dropLast(4)) }.sorted()
  /// `<id>-name.txt` per pack, except Portugal's, which predate packs and have no prefix (web/test/fixtures.ts).
  static func of(_ country: String) -> [String] {
    country == "pt" ? all.filter { !$0.hasPrefix("es-") } : all.filter { $0.hasPrefix("\(country)-") }
  }
  static let names = of("pt")
  static func raw(_ n: String) -> String { String(decoding: repoFile("samples/letters/\(n).txt"), as: UTF8.self) }
  static func letter(_ n: String) -> String {
    var body = raw(n).components(separatedBy: "--- PII ---")[0]
    while let last = body.unicodeScalars.last, CharacterSet.whitespacesAndNewlines.contains(last) { body.unicodeScalars.removeLast() }
    return body + "\n"
  }
  static func pii(_ n: String) -> [String] {
    raw(n).components(separatedBy: "--- PII ---")[1].components(separatedBy: "\n")
      .map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
  }
}

func squash(_ s: String) -> String { s.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression) }
