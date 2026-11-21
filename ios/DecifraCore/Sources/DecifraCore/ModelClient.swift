import Foundation

/// The only door to a model. `.local` = Apple's system model only; `.cloudRedacted` = Gemini only. Never a hybrid.
public protocol ModelClient: Sendable {
  /// Free text. `history` is the on-device chat so far (local only).
  func respond(_ prompt: String, route: Route, history: [QA]) async throws -> ModelReply
  /// A case file as JSON text in the web's shape: guided generation (`@Generable`) on device, a response schema in the cloud.
  func readCaseFile(_ prompt: String, route: Route) async throws -> ModelReply
}
