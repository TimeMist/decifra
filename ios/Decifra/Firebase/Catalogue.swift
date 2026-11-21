import FirebaseFirestore
import Foundation

struct CatalogueEntry: Equatable, Sendable {
  var title: String
  var typicalDocuments: [String]
  var officialUrl: String
}

/// Public, read-only letter-type catalogue (no user data is ever written to Firestore).
enum Catalogue {
  static func entry(agency: String, letterType: String) async -> CatalogueEntry? {
    let id = "\(agency)_\(letterType)"
    guard id.range(of: "^[a-z_]+$", options: .regularExpression) != nil,
          let data = try? await Firestore.firestore().collection("catalogue").document(id).getDocument().data(),
          let title = data["title"] as? String else { return nil }
    return CatalogueEntry(title: title, typicalDocuments: data["typicalDocuments"] as? [String] ?? [],
                          officialUrl: data["officialUrl"] as? String ?? "")
  }
}
