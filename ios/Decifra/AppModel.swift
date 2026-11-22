import DecifraCore
import Foundation
import Observation

/// App-wide state: the brain, the store and the model client. `-uiTestCloudOnly` swaps in a fixed client.
@Observable @MainActor
final class AppModel {
  var brain: Brain = .bundled
  let store: LetterStore
  let client: ModelClient
  let cloudOnly: Bool

  init(arguments: [String] = ProcessInfo.processInfo.arguments) {
    #if DEBUG
      cloudOnly = arguments.contains("-uiTestCloudOnly")
    #else
      cloudOnly = false
    #endif
    if cloudOnly {
      let dir = FileManager.default.temporaryDirectory.appendingPathComponent("uitest-\(UUID())")
      store = LetterStore(root: dir)
      #if DEBUG
        client = FixedModelClient()
      #else
        client = FirebaseModelClient(cloudModel: Brain.bundled.cloudModel)
      #endif
    } else {
      store = LetterStore()
      client = FirebaseModelClient(cloudModel: Brain.bundled.cloudModel)
    }
  }

  var service: LetterService {
    LetterService(model: cloudOnly ? client : FirebaseModelClient(cloudModel: brain.cloudModel), brain: brain)
  }

  func appleState(language: String) -> AppleModelState { cloudOnly ? .notEnabled : AppleModel.state(language: language) }

  func loadBrain() async { if !cloudOnly { brain = await BrainLoader.load() } }
}

#if DEBUG
  /// UI tests: a fixed case file and answer, no network.
  struct FixedModelClient: ModelClient {
    func respond(_ prompt: String, route: Route, history: [QA]) async throws -> ModelReply {
      let text = prompt.contains("European Portuguese")
        ? #"{"portuguese":"Exmos. Senhores, [NAME_1] vem solicitar a prorrogação do prazo.","english":"Dear Sirs, [NAME_1] asks for more time."}"#
        : "You can ask Finanças for a payment plan."
      return ModelReply(text: text, source: route == .local ? .onDevice : .inCloud)
    }
    func readCaseFile(_ prompt: String, route: Route) async throws -> ModelReply {
      let cf = CaseFile(
        agency: "financas", letterType: "coima", summary: "A fine for [NAME_1] for a late tax return.", urgency: "act_now",
        deadline: .relative(count: 15, unit: "business_days", from: "receiving this letter", sourceQuote: "15 dias úteis a contar da notificação"),
        amount: Amount(value: 150, currency: "EUR", sourceQuote: "€ 150,00"),
        explanation: "You did not send your 2025 income tax return on time, so Finanças opened a fine process.",
        nextSteps: ["Send the missing tax return", "Pay the fine or present a defence"], documents: ["Modelo 3 de IRS"],
        glossary: [GlossaryEntry(term: "coima", meaning: "a fine")], consequencesIfIgnored: "The fine and costs can grow.", confidenceNotes: "")
      return ModelReply(text: String(decoding: try JSONEncoder().encode(cf), as: UTF8.self), source: route == .local ? .onDevice : .inCloud)
    }
  }
#endif
