import Foundation

/// Compiles JavaScript regex source for ICU with JavaScript's meaning: `\d`, `\w`, `\b` are ASCII-only in JS
/// (even with the `u` flag) and `\s` is JS's whitespace set, while ICU's are Unicode-wide.
enum JSRegex {
  static let ws = #"\t\n\x{0B}\f\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}"#
  static let word = "A-Za-z0-9_"
  static let boundary = "(?:(?<=[\(word)])(?![\(word)])|(?<![\(word)])(?=[\(word)]))"

  static func translate(_ js: String) -> String {
    var out = ""
    var inClass = false
    var it = js.makeIterator()
    while let c = it.next() {
      if c == "\\", let n = it.next() {
        switch n {
        case "d": out += inClass ? "0-9" : "[0-9]"
        case "w": out += inClass ? word : "[\(word)]"
        case "s": out += inClass ? ws : "[\(ws)]"
        case "b" where !inClass: out += boundary
        default: out += "\\\(n)"
        }
        continue
      }
      if c == "[" && !inClass { inClass = true } else if c == "]" && inClass { inClass = false }
      out.append(c)
    }
    return out
  }

  static func make(_ js: String, flags: String = "") -> NSRegularExpression { try! compile(js, flags: flags) }

  static func compile(_ js: String, flags: String = "") throws -> NSRegularExpression {
    var opts: NSRegularExpression.Options = []
    if flags.contains("i") { opts.insert(.caseInsensitive) }
    if flags.contains("m") { opts.insert(.anchorsMatchLines) }
    if flags.contains("s") { opts.insert(.dotMatchesLineSeparators) }
    return try NSRegularExpression(pattern: translate(js), options: opts)
  }
}

extension NSRegularExpression {
  func all(_ s: String) -> [NSTextCheckingResult] { matches(in: s, range: NSRange(location: 0, length: s.utf16.count)) }
  func first(_ s: String) -> NSTextCheckingResult? { firstMatch(in: s, range: NSRange(location: 0, length: s.utf16.count)) }
  func test(_ s: String) -> Bool { first(s) != nil }
}

/// UTF-16 string helpers with JavaScript semantics.
extension String {
  var u16: Int { utf16.count }
  func slice(_ from: Int, _ to: Int? = nil) -> String {
    let ns = self as NSString
    let end = Swift.min(to ?? ns.length, ns.length)
    return from >= end ? "" : ns.substring(with: NSRange(location: from, length: end - from))
  }
  /// JS `indexOf`, by UTF-16 units and exact code units.
  func jsIndexOf(_ needle: String, from: Int = 0) -> Int {
    let ns = self as NSString
    let r = ns.range(of: needle, options: .literal, range: NSRange(location: from, length: ns.length - from))
    return r.location == NSNotFound ? -1 : r.location
  }
  private static let trimRe = JSRegex.make(#"^\s+|\s+$"#)
  var jsTrim: String {
    Self.trimRe.stringByReplacingMatches(in: self, range: NSRange(location: 0, length: u16), withTemplate: "")
  }
  private static let wsRe = JSRegex.make(#"\s+"#)
  /// JS `split(/\s+/)`.
  var jsSplitWS: [String] {
    var parts: [String] = []
    var at = 0
    for m in Self.wsRe.all(self) { parts.append(slice(at, m.range.location)); at = m.range.location + m.range.length }
    parts.append(slice(at))
    return parts
  }
}

enum Fold {
  /// Lowercase and strip accents one UTF-16 unit at a time, so indices match the original (mirror of web `fold`).
  static func fold(_ s: String) -> String {
    var out: [UInt16] = []
    out.reserveCapacity(s.u16)
    for scalar in s.unicodeScalars {
      let c = Array(String(scalar).utf16)
      let base = String(scalar).decomposedStringWithCanonicalMapping.utf16.first!
      let low = Array(String(utf16CodeUnits: [base], count: 1).lowercased().utf16)
      let f = low.count == 1 ? low : [base]
      out += f.count == c.count ? f : c
    }
    return String(utf16CodeUnits: out, count: out.count)
  }

  private static func isMark(_ u: Unicode.Scalar) -> Bool {
    switch u.properties.generalCategory {
    case .nonspacingMark, .spacingMark, .enclosingMark: return true
    default: return false
    }
  }

  static func escape(_ s: String) -> String {
    var out = ""
    for ch in s.unicodeScalars {
      if ".*+?^${}()|[]\\".unicodeScalars.contains(ch) { out += "\\" }
      out.unicodeScalars.append(ch)
    }
    return out
  }

  /// Whole-word, accent- and case-insensitive occurrences of `needle` in `text`, as UTF-16 ranges.
  /// Combining marks are optional after every letter, so "José" matches both its composed and decomposed spellings.
  static func findWord(_ text: String, _ needle: String) -> [(Int, Int)] {
    let body = fold(needle).unicodeScalars.filter { !isMark($0) }
      .map { escape(String($0)) + #"\p{M}*"# }.joined()
    let re = JSRegex.make(#"(?<![\p{L}\p{M}\d])"# + body + #"(?![\p{L}\p{M}\d])"#)
    return re.all(fold(text)).map { ($0.range.location, $0.range.location + $0.range.length) }
  }
}
