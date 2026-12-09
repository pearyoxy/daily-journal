import { describe, expect, it } from 'vitest'
import { computeStreak } from './streak'

const TODAY = '2026-12-09'

describe('computeStreak', () => {
  it('is 0 with no Notes', () => {
    expect(computeStreak([], TODAY)).toBe(0)
  })

  it('counts today only', () => {
    expect(computeStreak(['2026-12-09'], TODAY)).toBe(1)
  })

  it('counts a yesterday-only streak (today has no Note yet)', () => {
    expect(computeStreak(['2026-12-08'], TODAY)).toBe(1)
    expect(computeStreak(['2026-12-06', '2026-12-07', '2026-12-08'], TODAY)).toBe(3)
  })

  it('counts consecutive Days ending today', () => {
    expect(computeStreak(['2026-12-07', '2026-12-08', '2026-12-09'], TODAY)).toBe(3)
  })

  it('is 0 when the latest Note is before yesterday', () => {
    expect(computeStreak(['2026-12-07'], TODAY)).toBe(0)
  })

  it('a gap breaks the streak', () => {
    expect(computeStreak(['2026-12-05', '2026-12-06', '2026-12-08', '2026-12-09'], TODAY)).toBe(2)
  })

  it('counts back-filled Notes: only the Day matters, not when it was written', () => {
    // a Note written today for 12-07 closes the gap between 12-06 and 12-08
    expect(computeStreak(['2026-12-06', '2026-12-07', '2026-12-08'], TODAY)).toBe(3)
  })

  it('counts several Notes on one Day once, and accepts any iterable / order', () => {
    expect(computeStreak(['2026-12-09', '2026-12-08', '2026-12-09', '2026-12-08'], TODAY)).toBe(2)
    expect(computeStreak(new Set(['2026-12-09', '2026-12-08']), TODAY)).toBe(2)
  })

  it('crosses month and year boundaries', () => {
    expect(computeStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toBe(3)
    expect(computeStreak(['2027-02-27', '2027-02-28', '2027-03-01'], '2027-03-01')).toBe(3)
  })

  it('ignores Days after today', () => {
    expect(computeStreak(['2026-12-10', '2026-12-11'], TODAY)).toBe(0)
    expect(computeStreak(['2026-12-08', '2026-12-10'], TODAY)).toBe(1)
  })
})
