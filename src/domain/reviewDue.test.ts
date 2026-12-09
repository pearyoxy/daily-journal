import { describe, expect, it } from 'vitest'
import { currentPeriod, dueReviews, hasAnswer, previousPeriod } from './reviewDue'

const longAgo = '2020-01-01'
const none = new Set<string>()

describe('hasAnswer', () => {
  it('is true when any answer has non-whitespace text', () => {
    expect(hasAnswer({ best: '', missed: '', focus: '' })).toBe(false)
    expect(hasAnswer({ best: ' \n ', missed: '', focus: '' })).toBe(false)
    expect(hasAnswer({ best: '', missed: '', focus: 'sleep' })).toBe(true)
  })
})

describe('period helpers', () => {
  it('current and previous period of each level', () => {
    expect(currentPeriod('week', '2027-01-01')).toBe('2026-12-28')
    expect(previousPeriod('week', '2026-12-28')).toBe('2026-12-21')
    expect(currentPeriod('month', '2027-01-15')).toBe('2027-01')
    expect(previousPeriod('month', '2027-01')).toBe('2026-12')
    expect(currentPeriod('year', '2027-05-05')).toBe('2027')
    expect(previousPeriod('year', '2027')).toBe('2026')
  })
})

const ids = (today: string, firstUseDate = longAgo, answered: Set<string> = none) =>
  dueReviews({ today, firstUseDate, answered }).map((r) => `${r.level}:${r.period}`)
const weeks = (today: string, firstUseDate = longAgo, answered: Set<string> = none) =>
  ids(today, firstUseDate, answered).filter((id) => id.startsWith('week:'))

describe('due rule: current period inside its window', () => {
  it('Week is due on Sunday only (plus the previous Week)', () => {
    // Wed 9 Dec 2026: this Week not yet in its window; last Week is due
    expect(weeks('2026-12-09')).toEqual(['week:2026-11-30'])
    // Sun 13 Dec: this Week is in its window too
    expect(weeks('2026-12-13')).toEqual(['week:2026-11-30', 'week:2026-12-07'])
  })
  it('Month is due on its last day', () => {
    expect(ids('2026-11-29')).toContain('month:2026-10') // previous month still due
    expect(ids('2026-11-29')).not.toContain('month:2026-11')
    expect(ids('2026-11-30')).toContain('month:2026-11')
    expect(ids('2026-02-28')).toContain('month:2026-02') // short month
  })
  it('Year is due on 31 Dec only', () => {
    expect(ids('2026-12-30')).not.toContain('year:2026')
    expect(ids('2026-12-31')).toContain('year:2026')
  })
})

describe('due rule: previous period', () => {
  it('the immediately previous period is due, older ones are not', () => {
    const d = ids('2027-01-05') // Tue
    expect(d).toContain('week:2026-12-28')
    expect(d).not.toContain('week:2026-12-21')
    expect(d).toContain('month:2026-12')
    expect(d).not.toContain('month:2026-11')
    expect(d).toContain('year:2026')
    expect(d).not.toContain('year:2025')
  })
  it('a period that ended before firstUseAt\'s date is not due', () => {
    // First used Wed 9 Dec: last Week ended 6 Dec, so it is not due
    expect(ids('2026-12-09', '2026-12-09')).toEqual([])
    expect(ids('2026-12-09', '2026-12-09', none)).toEqual([])
    // First used on the last Sunday of the previous Week: that Week ended on/after first use -> due
    expect(ids('2026-12-09', '2026-12-06')).toEqual(['week:2026-11-30'])
  })
  it('first-use day itself: a period ending that very day counts', () => {
    // today Mon 7 Dec, first use Sun 6 Dec; previous week ended 6 Dec -> due
    expect(ids('2026-12-07', '2026-12-06')).toEqual(['week:2026-11-30'])
    expect(ids('2026-12-07', '2026-12-07')).toEqual([])
  })
})

describe('answers', () => {
  it('answered Reviews are not due; an empty-answers Review still is', () => {
    const answered = new Set(['week:2026-11-30', 'month:2026-11', 'year:2025'])
    expect(ids('2026-12-09', longAgo, answered)).toEqual([])
    // a stored Review with only empty answers never enters `answered`, so it stays due
    expect(ids('2026-12-09', longAgo, none)).toEqual(['year:2025', 'month:2026-11', 'week:2026-11-30'])
  })
})

describe('order', () => {
  it('lists the oldest due Review first (earliest period start; wider level first on a tie)', () => {
    // Fri 1 Jan 2027: the previous Year, Month and Week are all due
    const d = ids('2027-01-01')
    expect(d).toEqual(['year:2026', 'month:2026-12', 'week:2026-12-21'])
  })
})
