import Foundation

/// Line-by-line port of web/src/redact/redact.ts. All offsets are UTF-16 units, as in JavaScript.
public enum Redactor {
  struct Hit { var start, end: Int; var kind: String; var priority: Double }

  static let placeholder = try! NSRegularExpression(pattern: #"\[([A-Z]+)_([0-9]+)\]"#)

  static func kindOf(_ key: String) -> String {
    let ns = key as NSString
    return ns.substring(with: NSRange(location: 1, length: ns.range(of: "_", options: .backwards).location - 1))
  }

  /// 2–6 words, each capitalised or a name particle, no digits: "Maria Santos", "ANA DA SILVA".
  private static let capWord = JSRegex.make(#"^\p{Lu}[\p{L}\p{M}'’.-]*$"#)
  private static let digit = JSRegex.make(#"\d"#)
  static func nameLike(_ s: String, _ rules: RedactionRules) -> Bool {
    let words = s.jsTrim.jsSplitWS
    return words.count >= 2 && words.count <= 6 && !digit.test(s) &&
      words.allSatisfy { capWord.test($0) || rules.nameParticles.contains($0.lowercased()) }
  }

  private static let leadPunct = JSRegex.make(#"^[\s,.:;]+"#)

  static func addresseeHits(_ text: String, _ rules: RedactionRules) -> (hits: [Hit], name: String?) {
    let lines = (text as NSString).components(separatedBy: "\n")
    var offsets: [Int] = []
    var o = 0
    for l in lines { offsets.append(o); o += l.u16 + 1 }
    let postcode = JSRegex.make(rules.postcode, flags: "u")
    let addressLine = JSRegex.make(rules.addressLine, flags: "iu")
    let isBlank = { (l: String) in l.jsTrim.isEmpty }
    func nextFilled(_ from: Int) -> Int { (from..<max(from, lines.count)).first { !isBlank(lines[$0]) } ?? -1 }
    func nameHit(_ line: Int, _ name: String, _ from: Int = 0) -> Hit {
      let start = offsets[line] + lines[line].jsIndexOf(name, from: from)
      return Hit(start: start, end: start + name.u16, kind: "NAME", priority: 0)
    }

    // 1. A salutation ("Exmo. Senhor", "Destinatário:") followed by a name-like line, then the address down to the postcode.
    let salutations = rules.salutations.map { JSRegex.make($0, flags: "iu") }
    for i in lines.indices {
      guard let m = salutations.lazy.compactMap({ $0.first(lines[i]) }).first else { continue }
      let after = m.range.location + m.range.length
      let rest = lines[i].slice(after)
      var name = leadPunct.stringByReplacingMatches(in: rest, range: NSRange(location: 0, length: rest.u16), withTemplate: "").jsTrim
      var nameLine = i
      if name.isEmpty {
        nameLine = nextFilled(i + 1)
        name = nameLine < 0 ? "" : lines[nameLine].jsTrim
      }
      if !nameLike(name, rules) { break } // a greeting, not an address block: fall back below
      var hits = [nameHit(nameLine, name, nameLine == i ? after : 0)]
      // Up to 4 address lines; OCR output puts blank lines between them, so skip those.
      var first = -1
      var seen = 0
      var j = nameLine + 1
      while j < lines.count && seen < 4 {
        defer { j += 1 }
        if isBlank(lines[j]) { continue }
        if first < 0 { first = j }
        seen += 1
        if postcode.test(lines[j]) {
          hits.append(Hit(start: offsets[first], end: offsets[j] + lines[j].u16, kind: "ADDRESS", priority: 0))
          break
        }
      }
      return (hits, name)
    }

    // 2. No usable salutation: the address lines just above the first postcode near the top, and a name-like line above them.
    guard let pc = lines.indices.first(where: { $0 < 30 && postcode.test(lines[$0]) }) else { return ([], nil) }
    var first = pc
    var seen = 0
    var j = pc - 1
    while j >= 0 && seen < 3 {
      defer { j -= 1 }
      if isBlank(lines[j]) { continue }
      if !addressLine.test(lines[j]) { break }
      first = j
      seen += 1
    }
    var hits = [Hit(start: offsets[first], end: offsets[pc] + lines[pc].u16, kind: "ADDRESS", priority: 0)]
    var above = first - 1
    while above >= 0 && isBlank(lines[above]) { above -= 1 }
    let name = above >= 0 ? lines[above].jsTrim : ""
    if !nameLike(name, rules) { return (hits, nil) }
    hits.append(nameHit(above, name))
    return (hits, name)
  }

  /// Placeholders in `redacted` that `map` knows, as UTF-16 ranges.
  static func spansOf(_ redacted: String, _ map: [String: String]) -> [(Int, Int)] {
    placeholder.all(redacted).compactMap { m in
      map[redacted.slice(m.range.location, m.range.location + m.range.length)] != nil
        ? (m.range.location, m.range.location + m.range.length) : nil
    }
  }

  /// Replace the chosen hits with placeholders; one placeholder per (kind, exact value).
  static func apply(_ text: String, _ hits: [Hit], _ map: inout [String: String]) -> String {
    // Keyed by UTF-16 units: Swift String hashing treats composed and decomposed accents as equal, JS does not.
    var byValue: [[UInt16]: String] = [:]
    func vkey(_ kind: String, _ v: String) -> [UInt16] { Array("\(kind)|\(v)".utf16) }
    var counts: [String: Int] = [:]
    for (k, v) in map { byValue[vkey(kindOf(k), v)] = k; counts[kindOf(k), default: 0] += 1 }
    // Stable sort (JS Array.sort is stable): start, then longest, then priority, then insertion order.
    let sorted = hits.enumerated().sorted { a, b in
      let (x, y) = (a.element, b.element)
      if x.start != y.start { return x.start < y.start }
      if x.end - x.start != y.end - y.start { return x.end - x.start > y.end - y.start }
      if x.priority != y.priority { return x.priority < y.priority }
      return a.offset < b.offset
    }.map(\.element)
    var chosen: [Hit] = []
    for h in sorted where chosen.isEmpty || h.start >= chosen[chosen.count - 1].end { chosen.append(h) }
    var out = ""
    var at = 0
    for h in chosen {
      let value = text.slice(h.start, h.end)
      var key = byValue[vkey(h.kind, value)]
      if key == nil {
        counts[h.kind, default: 0] += 1
        key = "[\(h.kind)_\(counts[h.kind]!)]"
        byValue[vkey(h.kind, value)] = key
        map[key!] = value
      }
      out += text.slice(at, h.start) + key!
      at = h.end
    }
    return out + text.slice(at)
  }

  private static let tokenRe = JSRegex.make(#"^[\p{L}\p{M}'’-]{2,}$"#)
  static func nameTokens(_ name: String, _ rules: RedactionRules) -> [String] {
    name.jsSplitWS.flatMap { t in t.utf16.contains(45) ? [t] + (t as NSString).components(separatedBy: "-") : [t] }
      .filter { tokenRe.test($0) && !rules.nameParticles.contains($0.lowercased()) }
  }

  static func labelledSource(_ rule: RedactionRules.Labelled) -> String {
    #"(?<![\p{L}])(?:"# + rule.labels.joined(separator: "|") + #")(?![\p{L}])[^\n\d]{0,40}?(?:\n[^\n\d]{0,20}?)?(?<v>"# + rule.value + ")"
  }

  /// Labelled values (NIF: …) and free patterns (IBAN, email, NIF checksum…).
  static func patternHits(_ text: String, _ rules: RedactionRules) -> [Hit] {
    var hits: [Hit] = []
    for rule in rules.labelled {
      // Whole-word labels; the value may sit on the next line.
      let re = JSRegex.make(labelledSource(rule), flags: "iu")
      for m in re.all(text) {
        let v = m.range(withName: "v")
        hits.append(Hit(start: v.location, end: v.location + v.length, kind: rule.kind, priority: 1))
      }
    }
    for (i, rule) in rules.patterns.enumerated() {
      for m in JSRegex.make(rule.regex, flags: rule.flags).all(text) {
        if rule.check == "nif_pt" && !isValidNif(text.slice(m.range.location, m.range.location + m.range.length)) { continue }
        hits.append(Hit(start: m.range.location, end: m.range.location + m.range.length, kind: rule.kind, priority: 2 + Double(i) / 100))
      }
    }
    return hits
  }

  /// Portuguese NIF check digit (mod 11, weights 9..2).
  static func isValidNif(_ d: String) -> Bool {
    let digits = d.utf16.map { Int($0) - 48 }
    guard digits.count == 9, digits.allSatisfy({ (0...9).contains($0) }) else { return false }
    let s = (0..<8).reduce(0) { $0 + digits[$1] * (9 - $1) } % 11
    return digits[8] == (s < 2 ? 0 : 11 - s)
  }

  public static func redact(_ text: String, rules: RedactionRules) -> Redaction {
    var (hits, name) = addresseeHits(text, rules)
    if let name {
      for (s, e) in Fold.findWord(text, name) { hits.append(Hit(start: s, end: e, kind: "NAME", priority: 1)) }
      for token in nameTokens(name, rules) {
        for (s, e) in Fold.findWord(text, token) { hits.append(Hit(start: s, end: e, kind: "NAME", priority: 3)) }
      }
    }
    hits += patternHits(text, rules)
    var map: [String: String] = [:]
    let redacted = apply(text, hits, &map)
    return Redaction(redacted: redacted, map: map)
  }

  /// Seal anything that must not leave the device: every known value in any case or accent form (and name tokens),
  /// plus new identifiers (NIF, IBAN…) the user typed. Run over every cloud prompt right before sending.
  public static func sealKnown(_ text: String, known: [String: String], rules: RedactionRules) -> Redaction {
    var hits: [Hit] = []
    for (key, value) in known.sorted(by: { $0.key < $1.key }) {
      let kind = kindOf(key)
      for (s, e) in Fold.findWord(text, value) { hits.append(Hit(start: s, end: e, kind: kind, priority: 0)) }
      if kind == "NAME" {
        for t in nameTokens(value, rules) {
          for (s, e) in Fold.findWord(text, t) { hits.append(Hit(start: s, end: e, kind: kind, priority: 3)) }
        }
      }
    }
    hits += patternHits(text, rules)
    let taken = spansOf(text, known)
    var map = known
    let redacted = apply(text, hits.filter { h in !taken.contains { h.start < $0.1 && h.end > $0.0 } }, &map)
    return Redaction(redacted: redacted, map: map)
  }

  /// Redact every whole-word occurrence of `phrase` the user tapped, leaving existing placeholders alone.
  public static func addCustom(_ r: Redaction, phrase: String) -> Redaction {
    let taken = spansOf(r.redacted, r.map)
    let hits = Fold.findWord(r.redacted, phrase.jsTrim)
      .filter { s, e in !taken.contains { s < $0.1 && e > $0.0 } }
      .map { Hit(start: $0.0, end: $0.1, kind: "CUSTOM", priority: 0) }
    var map = r.map
    let redacted = apply(r.redacted, hits, &map)
    return Redaction(redacted: redacted, map: map)
  }

  public static func restore(_ s: String, map: [String: String]) -> String {
    var out = ""
    var at = 0
    for m in placeholder.all(s) {
      let key = s.slice(m.range.location, m.range.location + m.range.length)
      out += s.slice(at, m.range.location) + (map[key] ?? key)
      at = m.range.location + m.range.length
    }
    return out + s.slice(at)
  }

  public static func restore(_ cf: CaseFile, map: [String: String]) -> CaseFile {
    mapStrings(cf) { restore($0, map: map) }
  }

  /// Seals every string in a case file, carrying new placeholders from one field to the next.
  public static func seal(_ cf: CaseFile, known: [String: String], rules: RedactionRules) -> (CaseFile, [String: String]) {
    var map = known
    let sealed = mapStrings(cf) { s in
      let r = sealKnown(s, known: map, rules: rules)
      map = r.map
      return r.redacted
    }
    return (sealed, map)
  }

  static func mapStrings(_ cf: CaseFile, _ f: (String) -> String) -> CaseFile {
    var c = cf
    c.agency = f(c.agency); c.letterType = f(c.letterType); c.summary = f(c.summary); c.urgency = f(c.urgency)
    switch c.deadline {
    case let .absolute(date, quote)?: c.deadline = .absolute(date: f(date), sourceQuote: f(quote))
    case let .relative(count, unit, from, quote)?: c.deadline = .relative(count: count, unit: f(unit), from: f(from), sourceQuote: f(quote))
    case nil: break
    }
    if var a = c.amount { a.currency = f(a.currency); a.sourceQuote = f(a.sourceQuote); c.amount = a }
    c.explanation = f(c.explanation); c.nextSteps = c.nextSteps.map(f); c.documents = c.documents.map(f)
    c.glossary = c.glossary.map { GlossaryEntry(term: f($0.term), meaning: f($0.meaning)) }
    c.consequencesIfIgnored = f(c.consequencesIfIgnored); c.confidenceNotes = f(c.confidenceNotes)
    return c
  }
}
