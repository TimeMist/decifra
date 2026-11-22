import DecifraCore
import SwiftUI

/// Redacted text with placeholders drawn as seals. With `onHide`, every other word is a link that hides it.
struct SealedText: View {
  let text: String
  var onHide: ((String) -> Void)?
  /// Placeholders that stand for real values; others (e.g. the examples in a prompt) stay plain text. nil = all.
  var known: Set<String>?

  static let token = try! NSRegularExpression(pattern: #"\[([A-Z]+)_[0-9]+\]"#)
  static let edges = try! NSRegularExpression(pattern: #"^[^\p{L}\d]+|[^\p{L}\d]+$"#)
  static let nonSpace = try! NSRegularExpression(pattern: #"\S+"#)
  static let scheme = "decifra-hide"

  var body: some View {
    Text(attributed)
      .font(.system(.body, design: .serif))
      .textSelection(.disabled)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding()
      .background(RoundedRectangle(cornerRadius: 12).fill(Color(.secondarySystemBackground)))
      .environment(\.openURL, OpenURLAction { url in
        guard url.scheme == Self.scheme, let word = String(url.absoluteString.dropFirst(Self.scheme.count + 1)).removingPercentEncoding else {
          return .systemAction
        }
        onHide?(word)
        return .handled
      })
      .accessibilityLabel(onHide == nil ? spoken : Text(attributed))
  }

  private var parts: [(String, String?)] {
    let ns = text as NSString
    var out: [(String, String?)] = []
    var at = 0
    for m in Self.token.matches(in: text, range: NSRange(location: 0, length: ns.length)) {
      out.append((ns.substring(with: NSRange(location: at, length: m.range.location - at)), nil))
      let key = ns.substring(with: m.range)
      out.append((key, known.map { $0.contains(key) } ?? true ? ns.substring(with: m.range(at: 1)) : nil))
      at = m.range.location + m.range.length
    }
    out.append((ns.substring(from: at), nil))
    return out
  }

  private var attributed: AttributedString {
    var result = AttributedString()
    for (part, kind) in parts {
      if let kind {
        var seal = AttributedString("\u{00A0}\(Copy.kindLabel[kind] ?? part)\u{00A0}")
        seal.backgroundColor = .seal
        seal.foregroundColor = .sealInk
        seal.font = .system(.callout, design: .default).weight(.semibold)
        result += seal
      } else if onHide == nil {
        result += AttributedString(part)
      } else {
        let ns = part as NSString
        var at = 0
        for m in Self.nonSpace.matches(in: part, range: NSRange(location: 0, length: ns.length)) {
          result += AttributedString(ns.substring(with: NSRange(location: at, length: m.range.location - at)))
          result += link(ns.substring(with: m.range))
          at = m.range.location + m.range.length
        }
        result += AttributedString(ns.substring(from: at))
      }
    }
    return result
  }

  /// "Lisboa," → link on "Lisboa", plain ",".
  private func link(_ w: String) -> AttributedString {
    let ns = w as NSString
    let core = Self.edges.stringByReplacingMatches(in: w, range: NSRange(location: 0, length: ns.length), withTemplate: "")
    guard !core.isEmpty, let r = w.range(of: core),
          let url = URL(string: "\(Self.scheme):\(core.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")") else {
      return AttributedString(w)
    }
    var word = AttributedString(core)
    word.link = url
    word.foregroundColor = .primary
    return AttributedString(String(w[..<r.lowerBound])) + word + AttributedString(String(w[r.upperBound...]))
  }

  /// VoiceOver: seals read as "hidden: your name".
  private var spoken: Text {
    Text(parts.map { part, kind in kind.map { " hidden: \(Copy.kindLabel[$0] ?? part). " } ?? part }.joined())
  }
}
