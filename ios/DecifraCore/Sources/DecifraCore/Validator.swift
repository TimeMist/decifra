import Foundation

/// Port of web/src/ai/validate.ts: never show a deadline or amount the letter doesn't contain.
public enum Validator {
  private static let ws = JSRegex.make(#"\s+"#)
  static func squash(_ s: String) -> String {
    ws.stringByReplacingMatches(in: s, range: NSRange(location: 0, length: s.u16), withTemplate: " ").jsTrim
  }

  static func quoted(_ quote: String, _ text: String) -> Bool {
    let q = squash(quote)
    return q.u16 >= 4 && squash(text).jsIndexOf(q) >= 0
  }

  private static let isoRe = JSRegex.make(#"^(\d{4})-(\d{2})-(\d{2})$"#)
  static func realDate(_ iso: String) -> Bool {
    guard let m = isoRe.first(iso) else { return false }
    let n = (1...3).map { Int(iso.slice(m.range(at: $0).location, m.range(at: $0).location + m.range(at: $0).length))! }
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(identifier: "UTC")!
    guard let d = cal.date(from: DateComponents(year: n[0], month: n[1], day: n[2])) else { return false }
    let c = cal.dateComponents([.year, .month, .day], from: d)
    return c.year == n[0] && c.month == n[1] && c.day == n[2]
  }

  private static func group(_ s: String, _ m: NSTextCheckingResult, _ i: Int) -> String {
    s.slice(m.range(at: i).location, m.range(at: i).location + m.range(at: i).length)
  }

  private static let dmyRe = JSRegex.make(#"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})"#)
  private static let yearRe = JSRegex.make(#"\b(\d{4})\b"#)
  /// A dd/mm/yyyy in the quote must be the date; otherwise a 4-digit year in the quote must be its year.
  static func dateMatchesQuote(_ iso: String, _ quote: String) -> Bool {
    if let m = dmyRe.first(quote) {
      let pad = { (s: String) in s.count < 2 ? "0" + s : s }
      return iso == "\(group(quote, m, 3))-\(pad(group(quote, m, 2)))-\(pad(group(quote, m, 1)))"
    }
    guard let y = yearRe.first(quote) else { return true }
    return iso.hasPrefix(group(quote, y, 1))
  }

  private static let numRe = JSRegex.make(#"\d[\d.,]*"#)
  private static let thousandsRe = JSRegex.make(#"\.\d{3}(?:\.|$)"#)
  /// Numbers in a quote, read as Portuguese ("1.234,56") or plain ("150.00").
  static func numbersIn(_ quote: String) -> [Double] {
    numRe.all(quote).compactMap { m in
      var n = quote.slice(m.range.location, m.range.location + m.range.length)
      if n.hasSuffix(".") || n.hasSuffix(",") { n.removeLast() }
      if n.contains(",") { return Double(n.replacingOccurrences(of: ".", with: "").replacingOccurrences(of: ",", with: ".")) }
      return thousandsRe.test(n) ? Double(n.replacingOccurrences(of: ".", with: "")) : Double(n)
    }
  }

  private static let digit = JSRegex.make(#"\d"#)
  private static let letterTypeRe = JSRegex.make(#"^[a-z_]{1,40}$"#)

  private static let workingRe = JSRegex.make("[uú]teis|h[aá]biles|working days|business days", flags: "iu")
  /// Working days only when the letter says so, in the quote or right after it (a quote may stop at "10 dias").
  static func unitOf(_ quote: String, _ text: String) -> String {
    let t = squash(text), q = squash(quote)
    let end = t.jsIndexOf(q) + q.u16
    return workingRe.test(q + t.slice(end, min(t.u16, end + 10))) ? "business_days" : "calendar_days"
  }

  public static func validate(_ cf: CaseFile, letterText: String, jurisdiction: Jurisdiction) -> CaseFile {
    var out = cf
    out.deadline = cf.deadline.flatMap { d in
      switch d {
      case let .absolute(date, quote):
        return quoted(quote, letterText) && realDate(date) && dateMatchesQuote(date, quote) ? d : nil
      case let .relative(count, unit, from, quote):
        // Written-out counts ("quinze dias") have no digits to check against.
        return quoted(quote, letterText) && count > 0 && ["business_days", "calendar_days"].contains(unit) &&
          (!digit.test(quote) || numbersIn(quote).contains(Double(count)))
          ? .relative(count: count, unit: unitOf(quote, letterText), from: from, sourceQuote: quote) : nil
      }
    }
    out.amount = cf.amount.flatMap { a in
      quoted(a.sourceQuote, letterText) && numbersIn(a.sourceQuote).contains { abs($0 - a.value) < 0.005 }
        ? Amount(value: a.value, currency: jurisdiction.currency, sourceQuote: a.sourceQuote) : nil
    }
    let dropped = [("deadline", cf.deadline != nil && out.deadline == nil), ("amount", cf.amount != nil && out.amount == nil)]
      .filter(\.1).map(\.0)
    out.unconfirmed = dropped.isEmpty ? cf.unconfirmed : dropped
    if !jurisdiction.agencies.contains(cf.agency) { out.agency = "other" }
    if !letterTypeRe.test(cf.letterType) { out.letterType = "other" }
    if !["act_now", "soon", "info_only"].contains(cf.urgency) { out.urgency = "info_only" }
    // Some letters (a court's) are always urgent and must lead with a fixed first step, whatever the model said.
    if let must = jurisdiction.alwaysActNow?.first(where: { $0.agency == out.agency }) {
      out.urgency = "act_now"
      out.nextSteps = [must.firstStep] + out.nextSteps.filter { $0 != must.firstStep }
    }
    return out
  }
}
