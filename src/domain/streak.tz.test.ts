import { describe, expect, it } from 'vitest'
import { todayLocal } from './dates'
import { computeStreak } from './streak'

/**
 * Run via `npm run test:tz` (TZ=Asia/Bangkok and TZ=Europe/Lisbon). Without a
 * TZ env var the zone-specific cases are skipped.
 */
const tz = process.env.TZ

describe.skipIf(tz !== 'Asia/Bangkok')('streak in Asia/Bangkok (UTC+7)', () => {
  it('"today" just after local midnight is the new local Day (toISOString would give yesterday)', () => {
    const now = new Date(2027, 0, 1, 0, 30)
    expect(now.toISOString().slice(0, 10)).toBe('2026-12-31')
    const today = todayLocal(now)
    expect(computeStreak(['2026-12-30', '2026-12-31'], today)).toBe(2) // today has no Note yet: ends yesterday
    expect(computeStreak(['2026-12-31', '2027-01-01'], today)).toBe(2)
    expect(computeStreak(['2026-12-30'], today)).toBe(0)
  })

  it('maps a fixed UTC instant to the Bangkok Day', () => {
    const today = todayLocal(new Date('2026-12-31T17:30:00Z'))
    expect(today).toBe('2027-01-01')
    expect(computeStreak(['2026-12-31', '2027-01-01'], today)).toBe(2)
  })
})

describe.skipIf(tz !== 'Europe/Lisbon')('streak in Europe/Lisbon (UTC+0 winter, UTC+1 summer)', () => {
  it('"today" just after local midnight in summer is the local Day (toISOString would give yesterday)', () => {
    const now = new Date(2027, 5, 15, 0, 30)
    expect(now.toISOString().slice(0, 10)).toBe('2027-06-14')
    const today = todayLocal(now)
    expect(today).toBe('2027-06-15')
    expect(computeStreak(['2027-06-13', '2027-06-14', '2027-06-15'], today)).toBe(3)
  })

  it('a streak spans the October DST change (25-hour day) and the March one (23-hour day)', () => {
    expect(computeStreak(['2027-10-30', '2027-10-31', '2027-11-01'], '2027-11-01')).toBe(3)
    expect(computeStreak(['2027-03-27', '2027-03-28', '2027-03-29'], '2027-03-29')).toBe(3)
  })
})
