// Throwaway iPhone spike (iOS plan Task 0). Runs every check on launch and prints "SPIKE|key|value" lines.
import FirebaseAILogic
import FirebaseAppCheck
import FirebaseCore
import FoundationModels
import SwiftUI
import Vision

@main
struct SpikeApp: App {
  init() {
    AppCheck.setAppCheckProviderFactory(AppCheckDebugProviderFactory())
    FirebaseApp.configure()
  }
  var body: some Scene { WindowGroup { SpikeView() } }
}

@Generable struct GenGlossary { var term: String; var meaning: String }

@Generable struct GenCaseFile {
  @Guide(.anyOf(["financas", "aima", "other"])) var agency: String
  @Guide(description: "notificacao_liquidacao, coima, falta_entrega, convocatoria, pedido_documentos, renovacao or other") var letterType: String
  var summary: String
  @Guide(.anyOf(["act_now", "soon", "info_only"])) var urgency: String
  @Guide(.anyOf(["absolute", "relative", "none"])) var deadlineKind: String
  @Guide(description: "YYYY-MM-DD when deadlineKind is absolute, else empty") var deadlineDate: String
  var deadlineCount: Int?
  @Guide(.anyOf(["business_days", "calendar_days", "none"])) var deadlineUnit: String
  var deadlineFrom: String
  @Guide(description: "Exact Portuguese words from the letter that state the deadline") var deadlineQuote: String
  var amountValue: Double?
  var amountQuote: String
  var explanation: String
  var nextSteps: [String]
  var documents: [String]
  var glossary: [GenGlossary]
  var consequencesIfIgnored: String
  var confidenceNotes: String
}

struct SpikeView: View {
  @State private var lines: [String] = []
  var body: some View {
    ScrollView { Text(lines.joined(separator: "\n")).font(.caption.monospaced()).padding() }
      .task { await run() }
  }

  func log(_ key: String, _ value: String) {
    let line = "SPIKE|\(key)|\(value.replacingOccurrences(of: "\n", with: "⏎"))"
    print(line)
    lines.append(line)
  }

  func resource(_ name: String, _ ext: String) -> String {
    let raw = try! String(contentsOf: Bundle.main.url(forResource: name, withExtension: ext)!, encoding: .utf8)
    return raw.components(separatedBy: "--- PII ---")[0]
  }

  func run() async {
    log("availability", "\(FirebaseAI.SystemLanguageModel.default.availability)")
    let langs = SystemLanguageModel.default.supportedLanguages.map { $0.minimalIdentifier }.sorted()
    log("supportedLanguages", langs.joined(separator: ","))
    log("deviceLanguage", Locale.current.language.minimalIdentifier)
    log("ptSupported", "\(SystemLanguageModel.default.supportedLanguages.contains { $0.languageCode?.identifier == "pt" })")

    let prompts = try! JSONSerialization.jsonObject(with: Data(contentsOf: Bundle.main.url(forResource: "prompts", withExtension: "json")!)) as! [String: String]
    let ai = FirebaseAI.firebaseAI(backend: .googleAI())
    for sample in ["financas-coima", "aima-convocatoria"] {
      let prompt = prompts["readLetter"]!.replacingOccurrences(of: "{{letter}}", with: resource(sample, "txt"))
      let session = ai.generativeModelSession(model: FirebaseAI.SystemLanguageModel.default)
      let start = Date()
      do {
        let response = try await session.respond(to: prompt)
        log("\(sample).ms", "\(Int(Date().timeIntervalSince(start) * 1000))")
        log("\(sample).modelVersion", "\(response.rawResponse.modelVersion ?? "nil")")
        log("\(sample).content", String(response.content.prefix(1500)))
      } catch {
        log("\(sample).error", "\(type(of: error)): \(error)")
      }
    }

    for sample in ["financas-coima", "aima-convocatoria"] {
      let prompt = prompts["readLetter"]!.replacingOccurrences(of: "{{letter}}", with: resource(sample, "txt"))
      let session = ai.generativeModelSession(model: FirebaseAI.SystemLanguageModel.default)
      let start = Date()
      do {
        let response = try await session.respond(to: prompt, generating: GenCaseFile.self)
        log("\(sample).gen.ms", "\(Int(Date().timeIntervalSince(start) * 1000))")
        log("\(sample).gen.content", String("\(response.content)".prefix(1500)))
      } catch {
        log("\(sample).gen.error", "\(type(of: error)): \(error)")
      }
    }

    let png = Bundle.main.url(forResource: "financas-coima-p1", withExtension: "png")!
    let start = Date()
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["pt-PT"]
    try? VNImageRequestHandler(url: png).perform([request])
    let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    log("ocr.ms", "\(Int(Date().timeIntervalSince(start) * 1000))")
    log("ocr.hasDeadline", "\(text.contains("dias úteis"))")
    log("ocr.hasNif", "\(text.contains("123456780"))")
    log("done", "true")
  }
}
