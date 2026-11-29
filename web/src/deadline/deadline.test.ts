import { businessDaysLeft, daysLeft, estimateDeadline } from './deadline'
import { packFor } from '../jurisdiction'

const PT_HOLIDAYS = new Set(packFor('pt').holidays)

const rel = (count: number, unit: 'business_days' | 'calendar_days') =>
  ({ kind: 'relative', count, unit, from: 'receiving this letter', sourceQuote: 'x' }) as const

test('15 business days skips weekends and holidays', () => {
  expect(estimateDeadline(rel(15, 'business_days'), '2026-11-20', PT_HOLIDAYS)).toBe('2026-12-15')
})

test('10 calendar days', () => {
  expect(estimateDeadline(rel(10, 'calendar_days'), '2026-11-20', PT_HOLIDAYS)).toBe('2026-11-30')
})

test('calendar deadline on a weekend moves to next business day', () => {
  expect(estimateDeadline(rel(8, 'calendar_days'), '2026-11-20', PT_HOLIDAYS)).toBe('2026-11-30')
})

test('calendar deadline on a holiday moves to next business day', () => {
  expect(estimateDeadline(rel(11, 'calendar_days'), '2026-11-20', PT_HOLIDAYS)).toBe('2026-12-02')
})

test('daysLeft', () => {
  expect(daysLeft('2026-12-15', '2026-11-20')).toBe(25)
  expect(daysLeft('2026-11-19', '2026-11-20')).toBe(-1)
})

test('pt pack holidays include Easter-based dates for 2026 and 2027', () => {
  for (const d of ['2026-04-03', '2026-06-04', '2027-03-26', '2027-05-27']) expect(PT_HOLIDAYS.has(d)).toBe(true)
  expect(PT_HOLIDAYS.size).toBe(24)
})

test('businessDaysLeft skips weekends and holidays, and is -1 once passed', () => {
  const none = new Set<string>()
  expect(businessDaysLeft('2026-11-30', '2026-11-27', none)).toBe(1) // Fri → Mon
  expect(businessDaysLeft('2026-11-27', '2026-11-27', none)).toBe(0)
  expect(businessDaysLeft('2026-11-26', '2026-11-27', none)).toBe(-1)
  expect(businessDaysLeft('2026-12-09', '2026-12-07', new Set(['2026-12-08']))).toBe(1)
})
