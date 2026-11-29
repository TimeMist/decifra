import DecifraCore
import Foundation
import Testing

let ptHolidays = Set(pt.holidays)

func rel(_ count: Int, _ unit: String, from: String = "receiving this letter") -> Deadline {
  .relative(count: count, unit: unit, from: from, sourceQuote: "x")
}

@Test("15 business days from 2026-11-20 is 2026-12-15") func businessDays() {
  #expect(Deadlines.estimate(rel(15, "business_days"), receivedOn: "2026-11-20", holidays: ptHolidays) == "2026-12-15")
}
@Test func tenCalendarDays() { #expect(Deadlines.estimate(rel(10, "calendar_days"), receivedOn: "2026-11-20", holidays: ptHolidays) == "2026-11-30") }
@Test func calendarDeadlineOnWeekendMoves() { #expect(Deadlines.estimate(rel(8, "calendar_days"), receivedOn: "2026-11-20", holidays: ptHolidays) == "2026-11-30") }
@Test func calendarDeadlineOnHolidayMoves() { #expect(Deadlines.estimate(rel(11, "calendar_days"), receivedOn: "2026-11-20", holidays: ptHolidays) == "2026-12-02") }

@Test("estimate is nil when counted from another event") func estimateNilOtherEvent() {
  #expect(Deadlines.estimate(rel(30, "calendar_days", from: "the expiration date of the title"), receivedOn: "2026-11-20", holidays: ptHolidays) == nil)
  #expect(Deadlines.estimate(.absolute(date: "2026-12-15", sourceQuote: "x"), receivedOn: "2026-11-20", holidays: ptHolidays) == nil)
  #expect(Deadlines.estimate(rel(15, "business_days", from: "the notification"), receivedOn: "2026-11-20", holidays: ptHolidays) == "2026-12-15")
}

@Test func daysLeft() {
  #expect(Deadlines.daysLeft("2026-12-15", today: "2026-11-20") == 25)
  #expect(Deadlines.daysLeft("2026-11-19", today: "2026-11-20") == -1)
}

@Test func holidaysIncludeEasterBasedDates() {
  for d in ["2026-04-03", "2026-06-04", "2027-03-26", "2027-05-27"] { #expect(ptHolidays.contains(d)) }
  #expect(ptHolidays.count == 24)
}

@Test func todayUsesTheLocalCalendar() {
  var cal = Calendar(identifier: .gregorian)
  cal.timeZone = TimeZone(identifier: "Pacific/Kiritimati")! // UTC+14
  #expect(Deadlines.today(Date(timeIntervalSince1970: 1_795_000_000), calendar: cal) == "2026-11-19") // UTC is still 18 Nov

}

@Test("businessDaysLeft matches the web") func businessDaysLeft() {
  #expect(Deadlines.businessDaysLeft("2026-11-30", today: "2026-11-27", holidays: []) == 1)
  #expect(Deadlines.businessDaysLeft("2026-11-27", today: "2026-11-27", holidays: []) == 0)
  #expect(Deadlines.businessDaysLeft("2026-11-26", today: "2026-11-27", holidays: []) == -1)
  #expect(Deadlines.businessDaysLeft("2026-12-09", today: "2026-12-07", holidays: ["2026-12-08"]) == 1)
}
