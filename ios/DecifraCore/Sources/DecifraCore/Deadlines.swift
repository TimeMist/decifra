import Foundation

/// Port of web/src/deadline: dates are ISO yyyy-mm-dd, counted in UTC like the web.
public enum Deadlines {
  static let cal: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!; return c }()
  static func date(_ iso: String) -> Date? {
    let p = iso.split(separator: "-").compactMap { Int($0) }
    return p.count == 3 ? cal.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) : nil
  }
  static func iso(_ d: Date) -> String {
    let c = cal.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
  }
  static func isBusinessDay(_ d: Date, _ holidays: Set<String>) -> Bool {
    let wd = cal.component(.weekday, from: d) // 1 = Sunday, 7 = Saturday
    return wd != 1 && wd != 7 && !holidays.contains(iso(d))
  }

  private static let fromArrival = JSRegex.make("receiv|notif|arriv|delivered|this letter", flags: "i")

  /// Only a count that starts when the letter arrives can be turned into a date from the arrival date.
  public static func countsFromArrival(_ from: String) -> Bool { fromArrival.test(from) }

  /// Today in the user's own time zone, as yyyy-mm-dd.
  public static func today(_ now: Date = Date(), calendar: Calendar = .current) -> String {
    let c = calendar.dateComponents([.year, .month, .day], from: now)
    return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
  }

  /// A date only for a relative deadline counted from when the letter arrived (the web DeadlineCard rule).
  /// Counting starts the day after `receivedOn`; a calendar-day deadline on a non-business day moves forward.
  /// `holidays` is the letter's jurisdiction pack's list.
  public static func estimate(_ deadline: Deadline, receivedOn: String, holidays: Set<String>) -> String? {
    guard case let .relative(count, unit, from, _) = deadline, countsFromArrival(from), var t = date(receivedOn) else { return nil }
    let next = { (d: Date) in cal.date(byAdding: .day, value: 1, to: d)! }
    if unit == "business_days" {
      var left = count
      while left > 0 { t = next(t); if isBusinessDay(t, holidays) { left -= 1 } }
    } else {
      t = cal.date(byAdding: .day, value: count, to: t)!
      while !isBusinessDay(t, holidays) { t = next(t) }
    }
    return iso(t)
  }

  public static func daysLeft(_ dateISO: String, today: String) -> Int {
    guard let a = date(dateISO), let b = date(today) else { return 0 }
    return cal.dateComponents([.day], from: b, to: a).day!
  }

  /// Port of the web's businessDaysLeft: working days after `today` up to and including the date; -1 once passed.
  public static func businessDaysLeft(_ dateISO: String, today: String, holidays: Set<String>) -> Int {
    guard let end = date(dateISO), var t = date(today) else { return 0 }
    if end < t { return -1 }
    var n = 0
    while t < end { t = cal.date(byAdding: .day, value: 1, to: t)!; if isBusinessDay(t, holidays) { n += 1 } }
    return n
  }
}
