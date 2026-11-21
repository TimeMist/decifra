import DecifraCore
import Testing

let routing = Brain.bundled.routing

@Test func portugueseStaysLocalWhenReady() {
  #expect(Router.routeRead(language: "pt", tokens: 800, appleModel: .ready, rules: routing) == RouteDecision(route: .local, reason: "Read on this device"))
}

@Test("routeRead cloud when apple model unavailable or language unsupported",
      arguments: [
        (AppleModelState.notEnabled, "Apple Intelligence is turned off on this iPhone"),
        (.notReady, "Apple's on-device model is still downloading"),
        (.notEligible, "This iPhone can't run Apple's on-device model"),
        (.languageUnsupported, "Ukrainian isn't supported by Apple's on-device model"),
      ])
func routeReadCloud(_ state: AppleModelState, _ reason: String) {
  #expect(Router.routeRead(language: "uk", tokens: 800, appleModel: state, rules: routing) == RouteDecision(route: .cloudRedacted, reason: reason))
}

@Test func tooLongForDevice() {
  #expect(Router.routeRead(language: "pt", tokens: 3001, appleModel: .ready, rules: routing) == RouteDecision(route: .cloudRedacted, reason: "Too long for the on-device model"))
  #expect(Router.routeRead(language: "pt", tokens: 3000, appleModel: .ready, rules: routing).route == .local)
}

@Test func followUpLocalWhenItFits() {
  #expect(Router.routeFollowUp(tokens: 1200, appleModel: .ready, rules: routing) == RouteDecision(route: .local, reason: "Answered on this device"))
}

@Test func followUpCloudWhenTooLong() {
  #expect(Router.routeFollowUp(tokens: 3500, appleModel: .ready, rules: routing) == RouteDecision(route: .cloudRedacted, reason: "Too long for the on-device model"))
}

@Test func followUpCloudWhenDeviceNotReady() {
  #expect(Router.routeFollowUp(tokens: 100, appleModel: .notReady, rules: routing).route == .cloudRedacted)
}

@Test func estimateTokensUsesCharsPerToken() {
  #expect(Router.estimateTokens(String(repeating: "x", count: 10), rules: routing) == 3)
}
