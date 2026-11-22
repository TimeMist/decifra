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
  }

  var body: some Scene {
    WindowGroup {
      NavigationStack {
        VStack(spacing: 24) {
          Text("Decifra")
            .font(.largeTitle.bold())
          #if DEBUG
            .onLongPressGesture { showDebug = true }
            .sheet(isPresented: $showDebug) { FirebaseCheckView() }
            .onAppear { if ProcessInfo.processInfo.arguments.contains("-fbcheck") { showDebug = true } }
          #endif
          CaptureMenu { pages in captured = pages }
          if !captured.isEmpty {
            ScrollView { Text(Pages.join(captured)).font(.caption.monospaced()) }.frame(maxHeight: 300)
          }
        }
        .padding()
      }
    }
  }

  @State private var captured: [String] = []
  #if DEBUG
    @State private var showDebug = false
  #endif
}
