import DecifraCore
import FirebaseRemoteConfig

enum BrainLoader {
  /// The same Remote Config params as the web, each falling back to the bundled brain on its own.
  static func load() async -> Brain {
    let rc = RemoteConfig.remoteConfig()
    let settings = RemoteConfigSettings()
    settings.minimumFetchInterval = 3600
    rc.configSettings = settings
    do {
      _ = try await rc.fetchAndActivate()
    } catch {
      return .bundled
    }
    let values = Dictionary(uniqueKeysWithValues: rc.allKeys(from: .remote).map { ($0, rc.configValue(forKey: $0).stringValue) })
    return Brain.parse(values: values, defaults: .bundled)
  }
}
