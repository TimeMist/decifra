import DecifraCore
import FirebaseAILogic
import Foundation
import FoundationModels
import NaturalLanguage

@Generable struct GenGlossary { var term: String; var meaning: String }

/// Guided-generation shape of the case file (spike: JSON-in-prompt returns Markdown on device). Used on both routes.
@Generable struct GenCaseFile {
  // Every pack's agencies (shared/brain/jurisdictions/*.json); the validator keeps only the letter's own pack's.
  @Guide(.anyOf(["financas", "aima", "seguranca_social", "ansr", "tribunal", "imt", "camara_municipal", "sns", "irn", "aeat", "seguridad_social", "extranjeria", "dgt", "other"])) var agency: String
  @Guide(description: "One of notificacao_liquidacao, coima, falta_entrega, convocatoria, pedido_documentos, renovacao, divida_contribuicoes, declaracao_trimestral, auto_contraordenacao, citacao, notificacao_tribunal, troca_carta, taxa_municipal, atestado_residencia, inscricao_utente, taxas_moderadoras, processo_nacionalidade, pedido_registo (Portugal); requerimiento, liquidacion_provisional, sancion, reclamacion_deuda, cita_huellas, resolucion, multa_trafico (Spain); other") var letterType: String
  var summary: String
  @Guide(.anyOf(["act_now", "soon", "info_only"])) var urgency: String
  // Property order is generation order: each quote comes before the value read from it.
  @Guide(.anyOf(["absolute", "relative", "none"])) var deadlineKind: String
  @Guide(description: "The exact words from the letter, in its own language, that state the deadline, copied character for character, or empty") var deadlineQuote: String
  @Guide(description: "YYYY-MM-DD when deadlineKind is absolute, else empty") var deadlineDate: String
  @Guide(description: "When deadlineKind is relative, the number of days written in deadlineQuote (for example 15); else 0") var deadlineCount: Int
  @Guide(.anyOf(["business_days", "calendar_days", "none"])) var deadlineUnit: String
  @Guide(description: "In English, the event the count starts from, for example receiving this letter") var deadlineFrom: String
  @Guide(description: "The exact words from the letter, in its own language, that state the amount to pay, for example € 150,00, or empty") var amountQuote: String
  @Guide(description: "The amount in amountQuote as a number (€ 150,00 is 150); 0 if there is none") var amountValue: Double
  var explanation: String
  var nextSteps: [String]
  var documents: [String]
  var glossary: [GenGlossary]
  var consequencesIfIgnored: String
  var confidenceNotes: String

  var flat: FlatCaseFile {
    FlatCaseFile(agency: agency, letterType: letterType, summary: summary, urgency: urgency, deadlineKind: deadlineKind,
                 deadlineDate: deadlineDate, deadlineCount: deadlineCount, deadlineUnit: deadlineUnit, deadlineFrom: deadlineFrom,
                 deadlineQuote: deadlineQuote, amountValue: amountValue, amountQuote: amountQuote, explanation: explanation,
                 nextSteps: nextSteps, documents: documents, glossary: glossary.map { GlossaryEntry(term: $0.term, meaning: $0.meaning) },
                 consequencesIfIgnored: consequencesIfIgnored, confidenceNotes: confidenceNotes)
  }
}

/// `.local` = Apple's system model alone; `.cloudRedacted` = Gemini alone. Never `HybridModel`.
struct FirebaseModelClient: ModelClient {
  let cloudModel: String
  private var ai: FirebaseAI { FirebaseAI.firebaseAI(backend: .googleAI()) }

  static let onDeviceVersion = "apple-foundation-models-system-language-model"
  static func source(_ modelVersion: String?) -> InferenceSource { modelVersion == onDeviceVersion ? .onDevice : .inCloud }

  private func session(_ route: Route, history: [QA] = []) -> GenerativeModelSession {
    switch route {
    case .local:
      // shortcut: a fresh session per call that replays the chat as instructions; keep one live session per letter if latency matters.
      let past = history.map { "Question: \($0.question)\nYour answer: \($0.answer)" }.joined(separator: "\n\n")
      return ai.generativeModelSession(model: FirebaseAI.SystemLanguageModel.default,
                                       instructions: past.isEmpty ? nil : "Earlier in this conversation:\n\n" + past)
    case .cloudRedacted:
      return ai.generativeModelSession(model: ai.geminiModel(name: cloudModel))
    }
  }

  /// Gemini sometimes answers 500 "high demand"; one retry after a pause. On device there is nothing to wait for.
  private func withRetry<T>(_ route: Route, _ call: () async throws -> T) async throws -> T {
    do { return try await call() } catch where route == .cloudRedacted {
      try await Task.sleep(for: .seconds(2))
      return try await call()
    }
  }

  func respond(_ prompt: String, route: Route, history: [QA]) async throws -> ModelReply {
    let r = try await withRetry(route) { try await session(route, history: history).respond(to: prompt) }
    return ModelReply(text: r.content, source: Self.source(r.rawResponse.modelVersion))
  }

  func readCaseFile(_ prompt: String, route: Route) async throws -> ModelReply {
    let r = try await withRetry(route) { try await session(route).respond(to: prompt, generating: GenCaseFile.self) }
    let data = try JSONEncoder().encode(r.content.flat.caseFile)
    return ModelReply(text: String(decoding: data, as: UTF8.self), source: Self.source(r.rawResponse.modelVersion))
  }
}

enum AppleModel {
  /// The letter's language, by Apple's on-device recogniser ("pt" when unsure).
  static func language(of text: String) -> String {
    let r = NLLanguageRecognizer()
    r.processString(String(text.prefix(2000)))
    return r.dominantLanguage?.rawValue.split(separator: "-").first.map(String.init) ?? "pt"
  }

  static func state(language: String = "en") -> AppleModelState {
    switch FirebaseAI.SystemLanguageModel.default.availability {
    case .available:
      let ok = FoundationModels.SystemLanguageModel.default.supportedLanguages.contains { $0.languageCode?.identifier == language }
      return ok ? .ready : .languageUnsupported
    case .unavailable(.appleIntelligenceNotEnabled): return .notEnabled
    case .unavailable(.modelNotReady): return .notReady
    case .unavailable: return .notEligible
    }
  }
}
