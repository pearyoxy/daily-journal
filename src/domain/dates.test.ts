import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  currentMonth,
  currentYear,
  formatDate,
  formatDateLong,
  formatMonthLabel,
  formatWeekLabel,
  formatWeekRange,
  formatWeekday,
  isFutureDate,
  isValidDateString,
  isoWeek,
  monthOf,
  monthRange,
  todayLocal,
  weekDays,
  weekOf,
  yearOf,
} from './dates'

describe('todayLocal / currentMonth / currentYear', () => {
  it('builds the date from local parts', () => {
    const now = new Date(2026, 11, 9, 23, 59)
    expect(todayLocal(now)).toBe('2026-12-09')
    expect(currentMonth(now)).toBe('2026-12')
    expect(currentYear(now)).toBe('2026')
  })
})

describe('isValidDateString', () => {
  it('accepts real dates only', () => {
    expect(isValidDateString('2026-12-01')).toBe(true)
    expect(isValidDateString('2028-02-29')).toBe(true)
    expect(isValidDateString('2026-02-30')).toBe(false)
    expect(isValidDateString('2026-02-29')).toBe(false)
    expect(isValidDateString('abc')).toBe(false)
    expect(isValidDateString('2026-1-1')).toBe(false)
    expect(isValidDateString('')).toBe(false)
  })
})

describe('isFutureDate', () => {
  it('compares against the given today', () => {
    expect(isFutureDate('2026-12-10', '2026-12-09')).toBe(true)
    expect(isFutureDate('2026-12-09', '2026-12-09')).toBe(false)
    expect(isFutureDate('2026-12-08', '2026-12-09')).toBe(false)
  })
})

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-12-09', 0)).toBe('2026-12-09')
    expect(addDays('2026-12-09', 400)).toBe('2028-01-13')
  })
})

describe('weekOf (Monday) and isoWeek across the year boundary', () => {
  it('2026-12-31 is in the week of 2026-12-28, ISO week 53', () => {
    expect(weekOf('2026-12-31')).toBe('2026-12-28')
    expect(isoWeek('2026-12-31')).toBe(53)
  })
  it('2027-01-03 (Sunday) is in the same week', () => {
    expect(weekOf('2027-01-03')).toBe('2026-12-28')
    expect(isoWeek('2027-01-03')).toBe(53)
  })
  it('2027-01-04 (Monday) starts ISO week 1', () => {
    expect(weekOf('2027-01-04')).toBe('2027-01-04')
    expect(isoWeek('2027-01-04')).toBe(1)
  })
  it('a Monday is its own week; a Sunday belongs to the Monday six days earlier', () => {
    expect(weekOf('2026-12-07')).toBe('2026-12-07')
    expect(weekOf('2026-12-13')).toBe('2026-12-07')
    expect(isoWeek('2026-12-09')).toBe(50)
  })
  it('weekDays lists Monday to Sunday', () => {
    expect(weekDays('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
  })
  it('addWeeks steps by seven days', () => {
    expect(addWeeks('2026-12-28', 1)).toBe('2027-01-04')
    expect(addWeeks('2027-01-04', -1)).toBe('2026-12-28')
  })
})

describe('month and year steppers', () => {
  it('addMonths crosses years in both directions', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(addMonths('2026-12', 14)).toBe('2028-02')
  })
  it('addYears', () => {
    expect(addYears('2026', 1)).toBe('2027')
    expect(addYears('2026', -1)).toBe('2025')
  })
  it('monthOf / yearOf / monthRange', () => {
    expect(monthOf('2026-12-09')).toBe('2026-12')
    expect(yearOf('2026-12-09')).toBe('2026')
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', toExclusive: '2027-01-01' })
  })
})

describe('date formatters (Gregorian years, never พ.ศ.)', () => {
  it('formatDate', () => {
    expect(formatDate('2026-12-09', 'th')).toBe('9 ธ.ค. 2026')
    expect(formatDate('2026-12-09', 'en')).toBe('9 Dec 2026')
  })
  it('formatDateLong includes the weekday', () => {
    expect(formatDateLong('2026-12-09', 'en')).toContain('Wednesday')
    expect(formatDateLong('2026-12-09', 'en')).toContain('2026')
    expect(formatDateLong('2026-12-09', 'th')).toContain('พุธ')
    expect(formatDateLong('2026-12-09', 'th')).toContain('2026')
    expect(formatDateLong('2026-12-09', 'th')).not.toContain('2569')
  })
  it('formatWeekday', () => {
    expect(formatWeekday('2026-12-09', 'en', 'short')).toBe('Wed')
    expect(formatWeekday('2026-12-09', 'th', 'long')).toBe('วันพุธ')
  })
})

describe('Week label', () => {
  it('range within one month', () => {
    expect(formatWeekRange('2026-12-07', 'th')).toBe('7–13 ธ.ค.')
    expect(formatWeekRange('2026-12-07', 'en')).toBe('7–13 Dec')
    expect(formatWeekLabel('2026-12-07', 'th')).toBe('สัปดาห์ที่ 50 · 7–13 ธ.ค.')
    expect(formatWeekLabel('2026-12-07', 'en')).toBe('Week 50 · 7–13 Dec')
  })
  it('range across months, same year (no year shown)', () => {
    expect(formatWeekRange('2026-11-30', 'th')).toBe('30 พ.ย. – 6 ธ.ค.')
    expect(formatWeekRange('2026-11-30', 'en')).toBe('30 Nov – 6 Dec')
    expect(formatWeekLabel('2026-11-30', 'th')).toBe('สัปดาห์ที่ 49 · 30 พ.ย. – 6 ธ.ค.')
    expect(formatWeekLabel('2026-11-30', 'en')).toBe('Week 49 · 30 Nov – 6 Dec')
  })
  it('range across years shows both years', () => {
    expect(formatWeekRange('2026-12-28', 'th')).toBe('28 ธ.ค. 2026 – 3 ม.ค. 2027')
    expect(formatWeekRange('2026-12-28', 'en')).toBe('28 Dec 2026 – 3 Jan 2027')
    expect(formatWeekLabel('2026-12-28', 'th')).toBe('สัปดาห์ที่ 53 · 28 ธ.ค. 2026 – 3 ม.ค. 2027')
    expect(formatWeekLabel('2026-12-28', 'en')).toBe('Week 53 · 28 Dec 2026 – 3 Jan 2027')
  })
  it('accepts any day of the week and labels that week', () => {
    expect(formatWeekLabel('2027-01-03', 'en')).toBe('Week 53 · 28 Dec 2026 – 3 Jan 2027')
  })
})

describe('month label', () => {
  it('TH uses ค.ศ., never พ.ศ.', () => {
    expect(formatMonthLabel('2026-12', 'th')).toBe('ธันวาคม 2026')
    expect(formatMonthLabel('2027-01', 'th')).toBe('มกราคม 2027')
    expect(formatMonthLabel('2027-01', 'th')).not.toContain('2570')
  })
  it('EN', () => {
    expect(formatMonthLabel('2026-12', 'en')).toBe('December 2026')
    expect(formatMonthLabel('2027-01', 'en')).toBe('January 2027')
  })
})
