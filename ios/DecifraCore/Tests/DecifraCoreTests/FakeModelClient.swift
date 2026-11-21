import DecifraCore
import Foundation
import Synchronization

/// Records every call and answers from a script.
final class FakeModelClient: ModelClient {
  enum Kind: Equatable, Sendable { case text, caseFile }
  struct Call: Sendable { let kind: Kind; let prompt: String; let route: Route; let history: [QA] }
  struct Failed: Error {}

  private let log = Mutex<[Call]>([])
  private let script: @Sendable (Call, Int) throws -> ModelReply

  /// `script` gets the call and its 0-based index.
  init(_ script: @escaping @Sendable (Call, Int) throws -> ModelReply) { self.script = script }

  var calls: [Call] { log.withLock { $0 } }

  private func record(_ c: Call) throws -> ModelReply {
    let i = log.withLock { $0.append(c); return $0.count - 1 }
    return try script(c, i)
  }

  func respond(_ prompt: String, route: Route, history: [QA]) async throws -> ModelReply {
    try record(Call(kind: .text, prompt: prompt, route: route, history: history))
  }

  func readCaseFile(_ prompt: String, route: Route) async throws -> ModelReply {
    try record(Call(kind: .caseFile, prompt: prompt, route: route, history: []))
  }
}

/// A reply in the route's own source, as the real client reports it.
func reply(_ text: String, _ route: Route) -> ModelReply { ModelReply(text: text, source: route == .local ? .onDevice : .inCloud) }

func caseFileJSON(summary: String = "A fine for [NAME_1].") -> String {
  webCaseFileJSON.replacingOccurrences(of: "A fine for [NAME_1].", with: summary)
}
