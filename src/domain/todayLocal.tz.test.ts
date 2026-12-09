import { describe, expect, it } from 'vitest'
import { addDays, addMonths, currentMonth, formatDate, formatMonthLabel, formatWeekLabel, isoWeek, todayLocal, weekOf } from './dates'

/**
 * Run via `npm run test:tz` (TZ=Asia/Bangkok and TZ=Europe/Lisbon). Without a
 * TZ env var the zone-specific cases are skipped.
 */
const tz = process.env.TZ
const actualZone = Intl.DateTimeFormat().resolvedOptions().timeZone

describe('process time zone', () => {
  it.skipIf(!tz)('is the zone requested through TZ', () => {
    expect(actualZone).toBe(tz)
  })
})

describe.skipIf(tz !== 'Asia/Bangkok')('dates in Asia/Bangkok (UTC+7)', () => {
  it('todayLocal is the local day at 00:30 (toISOString would give the previous day)', () => {
    const now = new Date(2027, 0, 1, 0, 30) // 2026-12-31T17:30:00Z
    expect(now.toISOString().slice(0, 10)).toBe('2026-12-31')
    expect(todayLocal(now)).toBe('2027-01-01')
    expect(currentMonth(now)).toBe('2027-01')
  })

  it('maps a fixed UTC instant to the Bangkok date', () => {
    expect(todayLocal(new Date('2026-12-31T17:30:00Z'))).toBe('2027-01-01')
    expect(todayLocal(new Date('2027-01-01T16:59:59Z'))).toBe('2027-01-01')
    expect(todayLocal(new Date('2027-01-01T17:00:00Z'))).toBe('2027-01-02')
  })

  it('Week, month and label helpers are unaffected by the zone', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(weekOf('2026-12-31')).toBe('2026-12-28')
    expect(isoWeek('2026-12-31')).toBe(53)
    expect(formatDate('2026-12-31', 'th')).toBe('31 ธ.ค. 2026')
    expect(formatWeekLabel('2026-12-28', 'en')).toBe('Week 53 · 28 Dec 2026 – 3 Jan 2027')
    expect(formatMonthLabel('2027-01', 'th')).toBe('มกราคม 2027')
  })
})

describe.skipIf(tz !== 'Europe/Lisbon')('dates in Europe/Lisbon (UTC+0 winter, UTC+1 summer)', () => {
  it('todayLocal is the local day at 00:30 in winter', () => {
    expect(todayLocal(new Date(2027, 0, 1, 0, 30))).toBe('2027-01-01')
  })

  it('todayLocal is the local day at 00:30 in summer (toISOString would give the previous day)', () => {
    const now = new Date(2027, 5, 15, 0, 30) // 2027-06-14T23:30:00Z
    expect(now.toISOString().slice(0, 10)).toBe('2027-06-14')
    expect(todayLocal(now)).toBe('2027-06-15')
    expect(currentMonth(new Date(2027, 6, 1, 0, 30))).toBe('2027-07')
  })

  it('maps fixed UTC instants to the Lisbon date', () => {
    expect(todayLocal(new Date('2027-06-14T23:30:00Z'))).toBe('2027-06-15')
    expect(todayLocal(new Date('2027-01-01T23:59:59Z'))).toBe('2027-01-01')
  })

  it('addDays and weekOf are stable across the October DST change', () => {
    // clocks go back on 2027-10-31 (25-hour day)
    expect(addDays('2027-10-30', 1)).toBe('2027-10-31')
    expect(addDays('2027-10-31', 1)).toBe('2027-11-01')
    expect(weekOf('2027-11-01')).toBe('2027-11-01')
    expect(weekOf('2027-10-31')).toBe('2027-10-25')
  })

  it('Week, month and label helpers are unaffected by the zone', () => {
    expect(weekOf('2026-12-31')).toBe('2026-12-28')
    expect(isoWeek('2027-01-04')).toBe(1)
    expect(formatWeekLabel('2026-12-28', 'th')).toBe('สัปดาห์ที่ 53 · 28 ธ.ค. 2026 – 3 ม.ค. 2027')
    expect(formatMonthLabel('2026-12', 'en')).toBe('December 2026')
  })
})
