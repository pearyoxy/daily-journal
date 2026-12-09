import { describe, expect, it } from 'vitest'
import { translate, type TFunction } from '../i18n'
import type { Lang } from '../i18n/lang'
import { BACKUP_REMINDER_DAYS, calendarDaysBetween, isBackupReminderDue, lastBackupLabel } from './reminder'

/**
 * "More than 30 days ago" = more than 30 local calendar days between the local
 * date of the reference (lastBackupAt, else firstUseAt) and today's local date.
 * Day 30 is not due; day 31 is. Time of day does not matter. This file also
 * runs under TZ=Asia/Bangkok and TZ=Europe/Lisbon (npm run test:tz).
 */
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime()
const tFor = (lang: Lang): TFunction => (key, params) => translate(lang, key, params)

describe('calendarDaysBetween', () => {
  it('counts local calendar days, ignoring time of day', () => {
    expect(calendarDaysBetween(at(2027, 1, 1, 23, 59), at(2027, 1, 2, 0, 0))).toBe(1)
    expect(calendarDaysBetween(at(2027, 1, 1, 0, 0), at(2027, 1, 1, 23, 59))).toBe(0)
    expect(calendarDaysBetween(at(2026, 12, 1), at(2027, 1, 1))).toBe(31)
    expect(calendarDaysBetween(at(2027, 2, 1), at(2027, 1, 1))).toBe(-31)
  })

  it('is exact across a daylight-saving change (Europe: 2027-03-28, 2027-10-31)', () => {
    expect(calendarDaysBetween(at(2027, 3, 1, 0, 30), at(2027, 3, 31, 0, 30))).toBe(30)
    expect(calendarDaysBetween(at(2027, 3, 1, 0, 30), at(2027, 4, 1, 0, 30))).toBe(31)
    expect(calendarDaysBetween(at(2027, 10, 1, 23, 30), at(2027, 11, 1, 0, 30))).toBe(31)
  })
})

describe('isBackupReminderDue', () => {
  const firstUseAt = at(2026, 12, 1)
  it('uses a 30-day threshold', () => expect(BACKUP_REMINDER_DAYS).toBe(30))

  describe('with a prior Backup (lastBackupAt = 2027-01-01 10:00)', () => {
    const lastBackupAt = at(2027, 1, 1, 10)
    const due = (now: number) => isBackupReminderDue({ lastBackupAt, firstUseAt, noteCount: 5, now })

    it('29 days: not due', () => expect(due(at(2027, 1, 30, 23, 59))).toBe(false))
    it('30 days: not due (even late in the day)', () => expect(due(at(2027, 1, 31, 23, 59))).toBe(false))
    it('31 days: due (from the first minute of the day)', () => {
      expect(due(at(2027, 2, 1, 0, 0))).toBe(true)
      expect(due(at(2027, 2, 1, 12))).toBe(true)
    })
    it('uses lastBackupAt, not the older firstUseAt', () => expect(due(at(2027, 1, 15))).toBe(false))
  })

  describe('never backed up (uses firstUseAt = 2026-12-01 12:00)', () => {
    const due = (now: number) => isBackupReminderDue({ firstUseAt, noteCount: 1, now })

    it('29 days: not due', () => expect(due(at(2026, 12, 30))).toBe(false))
    it('30 days: not due', () => expect(due(at(2026, 12, 31, 23, 59))).toBe(false))
    it('31 days: due', () => expect(due(at(2027, 1, 1, 0, 0))).toBe(true))
  })

  it('a Backup made late in the evening counts by its date: 23:59 on Jan 1 -> due on Feb 1 00:00', () => {
    const lastBackupAt = at(2027, 1, 1, 23, 59)
    expect(isBackupReminderDue({ lastBackupAt, firstUseAt, noteCount: 1, now: at(2027, 1, 31, 23, 59) })).toBe(false)
    expect(isBackupReminderDue({ lastBackupAt, firstUseAt, noteCount: 1, now: at(2027, 2, 1, 0, 0) })).toBe(true)
  })

  it('never shows with zero Notes, with or without a prior Backup', () => {
    expect(isBackupReminderDue({ firstUseAt, noteCount: 0, now: at(2028, 1, 1) })).toBe(false)
    expect(isBackupReminderDue({ lastBackupAt: firstUseAt, firstUseAt, noteCount: 0, now: at(2028, 1, 1) })).toBe(false)
  })

  it('is not due when the reference is in the future (clock moved back)', () => {
    expect(isBackupReminderDue({ lastBackupAt: at(2030, 1, 1), firstUseAt, noteCount: 1, now: at(2027, 1, 1) })).toBe(false)
  })
})

describe('lastBackupLabel', () => {
  it('says never backed up when there is no lastBackupAt (TH and EN)', () => {
    expect(lastBackupLabel(undefined, 'th', tFor('th'))).toBe('ยังไม่เคยสำรอง')
    expect(lastBackupLabel(undefined, 'en', tFor('en'))).toBe('Never backed up')
  })

  it('shows the local date with a Gregorian (ค.ศ.) year in Thai, and in English', () => {
    expect(lastBackupLabel(at(2026, 12, 8, 0, 30), 'th', tFor('th'))).toBe('สำรองล่าสุด: 8 ธ.ค. 2026')
    expect(lastBackupLabel(at(2027, 1, 1, 23, 30), 'th', tFor('th'))).toBe('สำรองล่าสุด: 1 ม.ค. 2027')
    expect(lastBackupLabel(at(2026, 12, 8, 0, 30), 'en', tFor('en'))).toBe('Last backup: 8 Dec 2026')
  })
})
