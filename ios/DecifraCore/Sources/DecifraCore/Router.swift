import Foundation

/// What the app learned from `SystemLanguageModel.availability` and `supportedLanguages`.
public enum AppleModelState: Sendable, Equatable {
  case ready, notEnabled, notReady, notEligible, languageUnsupported
}

public enum Router {
  static let tooLong = "Too long for the on-device model"

  public static func estimateTokens(_ text: String, rules: RoutingRules) -> Int {
    Int((Double(text.utf16.count) / Double(rules.charsPerToken)).rounded(.up))
  }

  static func unavailable(_ state: AppleModelState, language: String) -> String? {
    switch state {
    case .ready: nil
    case .notEnabled: "Apple Intelligence is turned off on this iPhone"
    case .notReady: "Apple's on-device model is still downloading"
    case .notEligible: "This iPhone can't run Apple's on-device model"
    case .languageUnsupported:
      "\(Locale(identifier: "en").localizedString(forLanguageCode: language) ?? language) isn't supported by Apple's on-device model"
    }
  }

  public static func routeRead(language: String, tokens: Int, appleModel: AppleModelState, rules: RoutingRules) -> RouteDecision {
    if let reason = unavailable(appleModel, language: language) { return RouteDecision(route: .cloudRedacted, reason: reason) }
    if tokens > rules.appleOnDeviceMaxTokens { return RouteDecision(route: .cloudRedacted, reason: tooLong) }
    return RouteDecision(route: .local, reason: "Read on this device")
  }

  public static func routeFollowUp(tokens: Int, appleModel: AppleModelState, rules: RoutingRules) -> RouteDecision {
    // A follow-up is in English, so only availability matters, not the letter's language.
    if let reason = unavailable(appleModel == .languageUnsupported ? .ready : appleModel, language: "en") {
      return RouteDecision(route: .cloudRedacted, reason: reason)
    }
    if tokens > rules.appleOnDeviceMaxTokens { return RouteDecision(route: .cloudRedacted, reason: tooLong) }
    return RouteDecision(route: .local, reason: "Answered on this device")
  }
}
