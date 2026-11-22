import DecifraCore
import Foundation
import Observation

/// Letters and receipts as JSON files in the app sandbox, written with complete file protection.
@Observable @MainActor
final class LetterStore {
  private(set) var letters: [Letter] = []
  private let root: URL
  private var letterDir: URL { root.appendingPathComponent("Letters", isDirectory: true) }
  private var receiptDir: URL { root.appendingPathComponent("Receipts", isDirectory: true) }

  static let urgencyOrder = ["act_now": 0, "soon": 1, "info_only": 2]

  init(root: URL = URL.applicationSupportDirectory) {
    self.root = root
    for var dir in [letterDir, receiptDir] {
      try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      // Letters hold the original text and personal details: keep them out of iCloud and computer backups.
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? dir.setResourceValues(values)
    }
    let files = (try? FileManager.default.contentsOfDirectory(at: letterDir, includingPropertiesForKeys: nil)) ?? []
    letters = files.compactMap { try? decoder.decode(Letter.self, from: Data(contentsOf: $0)) }
    sort()
  }

  private let encoder = JSONEncoder()
  private let decoder = JSONDecoder()

  private func sort() {
    letters.sort { a, b in
      let (ua, ub) = (Self.urgencyOrder[a.caseFile.urgency] ?? 3, Self.urgencyOrder[b.caseFile.urgency] ?? 3)
      return ua != ub ? ua < ub : a.createdAt > b.createdAt
    }
  }

  private func write<T: Encodable>(_ value: T, to url: URL) throws {
    try encoder.encode(value).write(to: url, options: [.atomic, .completeFileProtection])
  }

  func letter(_ id: UUID) -> Letter? { letters.first { $0.id == id } }

  func save(_ letter: Letter) throws {
    try write(letter, to: letterDir.appendingPathComponent("\(letter.id).json"))
    letters.removeAll { $0.id == letter.id }
    letters.append(letter)
    sort()
  }

  func delete(_ id: UUID) {
    try? FileManager.default.removeItem(at: letterDir.appendingPathComponent("\(id).json"))
    try? FileManager.default.removeItem(at: receiptDir.appendingPathComponent("\(id).json"))
    letters.removeAll { $0.id == id }
  }

  func deleteEverything() {
    for dir in [letterDir, receiptDir] {
      try? FileManager.default.removeItem(at: dir)
      try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }
    letters = []
  }

  func receipts(for id: UUID) -> [Receipt] {
    (try? decoder.decode([Receipt].self, from: Data(contentsOf: receiptDir.appendingPathComponent("\(id).json")))) ?? []
  }

  func addReceipt(_ r: Receipt) throws {
    try write(receipts(for: r.letterId) + [r], to: receiptDir.appendingPathComponent("\(r.letterId).json"))
  }
}
