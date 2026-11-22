import Foundation

/// Port of web/src/deadline: dates are ISO yyyy-mm-dd, counted in UTC like the web.
public enum Deadlines {
  // shortcut: national holidays 2026–27 only, no municipal holidays; compute Easter-based dates before 2028.
  public static let ptHolidays: Set<String> = [
    "2026-01-01", "2026-04-03", "2026-04-25", "2026-05-01", "2026-06-04", "2026-06-10",
    "2026-08-15", "2026-10-05", "2026-11-01", "2026-12-01", "2026-12-08", "2026-12-25",
    "2027-01-01", "2027-03-26", "2027-04-25", "2027-05-01", "2027-05-27", "2027-06-10",
    "2027-08-15", "2027-10-05", "2027-11-01", "2027-12-01", "2027-12-08", "2027-12-25",
  ]

  static let cal: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!; return c }()
  static func date(_ iso: String) -> Date? {
    let p = iso.split(separator: "-").compactMap { Int($0) }
    return p.count == 3 ? cal.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) : nil
  }
  static func iso(_ d: Date) -> String {
    let c = cal.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
  }
  static func isBusinessDay(_ d: Date) -> Bool {
    let wd = cal.component(.weekday, from: d) // 1 = Sunday, 7 = Saturday
    return wd != 1 && wd != 7 && !ptHolidays.contains(iso(d))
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
  public static func estimate(_ deadline: Deadline, receivedOn: String) -> String? {
    guard case let .relative(count, unit, from, _) = deadline, countsFromArrival(from), var t = date(receivedOn) else { return nil }
    let next = { (d: Date) in cal.date(byAdding: .day, value: 1, to: d)! }
    if unit == "business_days" {
      var left = count
      while left > 0 { t = next(t); if isBusinessDay(t) { left -= 1 } }
    } else {
      t = cal.date(byAdding: .day, value: count, to: t)!
      while !isBusinessDay(t) { t = next(t) }
    }
    return iso(t)
  }

  public static func daysLeft(_ dateISO: String, today: String) -> Int {
    guard let a = date(dateISO), let b = date(today) else { return 0 }
    return cal.dateComponents([.day], from: b, to: a).day!
  }
}
