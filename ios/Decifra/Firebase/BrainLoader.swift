import DecifraCore
import FirebaseRemoteConfig

enum BrainLoader {
  /// The raw Remote Config params (the same as the web's); `Brain.parse` turns them into a brain per country,
  /// each param falling back to the bundled one on its own. Empty when Remote Config can't be reached.
  static func load() async -> [String: String] {
    let rc = RemoteConfig.remoteConfig()
    let settings = RemoteConfigSettings()
    settings.minimumFetchInterval = 3600
    rc.configSettings = settings
    do {
      _ = try await rc.fetchAndActivate()
    } catch {
      return [:]
    }
    return Dictionary(uniqueKeysWithValues: rc.allKeys(from: .remote).map { ($0, rc.configValue(forKey: $0).stringValue) })
  }
}
