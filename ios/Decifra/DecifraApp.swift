import DecifraCore
import FirebaseAppCheck
import FirebaseAuth
import FirebaseCore
import SwiftUI

/// Release builds attest with App Attest.
final class AttestProviderFactory: NSObject, AppCheckProviderFactory {
  func createProvider(with app: FirebaseApp) -> AppCheckProvider? { AppAttestProvider(app: app) }
}

@main
struct DecifraApp: App {
  @State private var app: AppModel
  @State private var path: [Screen] = []

  init() {
    #if DEBUG
      // Token comes from the gitignored Debug.xcconfig via Info.plist; the debug provider reads this variable.
      if let token = Bundle.main.object(forInfoDictionaryKey: "AppCheckDebugToken") as? String, !token.isEmpty {
        setenv("FIRAAppCheckDebugToken", token, 0)
      }
      AppCheck.setAppCheckProviderFactory(AppCheckDebugProviderFactory())
    #else
      AppCheck.setAppCheckProviderFactory(AttestProviderFactory())
    #endif
    FirebaseApp.configure()
    Task { _ = try? await Auth.auth().signInAnonymously() }
    _app = State(initialValue: AppModel())
  }

  var body: some Scene {
    WindowGroup {
      NavigationStack(path: $path) {
        HomeView(path: $path)
          .navigationDestination(for: Screen.self) { screen in
            switch screen {
            case let .add(sample): AddLetterView(path: $path, sample: sample)
            case let .sample(id): SamplePreview(path: $path, id: id)
            case let .letter(id): LetterView(path: $path, id: id)
            case let .ask(id): AskView(id: id)
            case let .reply(id): ReplyView(id: id)
            case let .receipts(id): ReceiptsView(id: id)
            case .data: YourDataView()
            }
          }
      }
      .tint(.seal)
      .environment(app)
      .task { await app.loadBrain() }
    }
  }
}
