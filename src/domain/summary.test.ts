import { describe, expect, it } from 'vitest'
import { periodRange, summarize, type SummaryInput } from './summary'

const base: SummaryInput = {
  level: 'week',
  period: '2026-12-07', // Mon 7 Dec .. Sun 13 Dec
  moods: [],
  notes: [],
  planItems: [],
  today: '2026-12-09',
  firstUseDate: '2020-01-01',
}
const mood = (date: string, m: 1 | 2 | 3 | 4 | 5) => ({ date, mood: m })

describe('periodRange', () => {
  it('gives the inclusive first and last Day of each level', () => {
    expect(periodRange('week', '2026-12-28')).toEqual({ from: '2026-12-28', to: '2027-01-03' })
    expect(periodRange('month', '2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(periodRange('month', '2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(periodRange('year', '2026')).toEqual({ from: '2026-01-01', to: '2026-12-31' })
  })
})

describe('average Mood', () => {
  it('is null ("—") when no Day has a Mood', () => {
    const s = summarize(base)
    expect(s.avgMood).toBeNull()
    expect(s.avgMoodRounded).toBeNull()
  })

  it('averages over Days that have a Mood, with one decimal available', () => {
    const s = summarize({ ...base, moods: [mood('2026-12-07', 5), mood('2026-12-08', 2), mood('2026-12-09', 2)] })
    expect(s.avgMood).toBeCloseTo(3, 5)
    expect(s.avgMoodRounded).toBe(3)
  })

  it('rounds half up: 2.5 -> 3 and 3.5 -> 4', () => {
    expect(summarize({ ...base, moods: [mood('2026-12-07', 2), mood('2026-12-08', 3)] }).avgMoodRounded).toBe(3)
    expect(summarize({ ...base, moods: [mood('2026-12-07', 3), mood('2026-12-08', 4)] }).avgMoodRounded).toBe(4)
    expect(summarize({ ...base, moods: [mood('2026-12-07', 1), mood('2026-12-08', 2), mood('2026-12-09', 2), mood('2026-12-10', 1)] }).avgMoodRounded).toBe(2) // 1.5 -> 2
  })

  it('rounds below the half down: 2.4 -> 2', () => {
    const s = summarize({
      ...base,
      level: 'month',
      period: '2026-12',
      moods: [2, 2, 2, 3, 3].map((m, i) => mood(`2026-12-0${i + 1}`, m as 2 | 3)),
    })
    expect(s.avgMood).toBeCloseTo(2.4, 5)
    expect(s.avgMoodRounded).toBe(2)
  })

  it('ignores Moods outside the period', () => {
    const s = summarize({ ...base, moods: [mood('2026-12-06', 1), mood('2026-12-14', 1), mood('2026-12-08', 5)] })
    expect(s.avgMood).toBe(5)
  })
})

describe('days written and starred', () => {
  it('counts distinct Days with Notes inside the period, and starred Notes', () => {
    const s = summarize({
      ...base,
      notes: [
        { date: '2026-12-07', starred: true },
        { date: '2026-12-07', starred: false },
        { date: '2026-12-09', starred: true },
        { date: '2026-12-06', starred: true }, // previous week
      ],
    })
    expect(s.daysWritten).toBe(2)
    expect(s.starred).toBe(2)
  })
})

describe('days written uses the days-elapsed window', () => {
  const n = (date: string) => ({ date, starred: false })
  it('current period: Notes up to today count; written never exceeds elapsed', () => {
    const s = summarize({ ...base, notes: [n('2026-12-07'), n('2026-12-09'), n('2026-12-11')] }) // 11th is in the future
    expect(s.daysWritten).toBe(2)
    expect(s.daysElapsed).toBe(3)
  })
  it('Notes before firstUseAt\'s date are not counted (no 5/3)', () => {
    const s = summarize({
      ...base,
      level: 'month',
      period: '2026-12',
      firstUseDate: '2026-12-07',
      notes: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08'].map(n),
    })
    expect(s.daysWritten).toBe(2)
    expect(s.daysElapsed).toBe(3)
  })
  it('a Note on the firstUseAt date and on today counts', () => {
    const s = summarize({ ...base, firstUseDate: '2026-12-08', notes: [n('2026-12-08'), n('2026-12-09')] })
    expect([s.daysWritten, s.daysElapsed]).toEqual([2, 2])
  })
  it('past period: every Note inside it counts', () => {
    const s = summarize({ ...base, today: '2026-12-20', notes: [n('2026-12-07'), n('2026-12-13'), n('2026-12-14')] })
    expect([s.daysWritten, s.daysElapsed]).toEqual([2, 7])
  })
  it('future period: 0/0 even with Notes in the data', () => {
    const s = summarize({ ...base, period: '2026-12-14', notes: [n('2026-12-14'), n('2026-12-15')] })
    expect([s.daysWritten, s.daysElapsed]).toEqual([0, 0])
  })
  it('period wholly before firstUseAt: 0/0 even with Notes in the data', () => {
    const s = summarize({ ...base, level: 'month', period: '2026-11', firstUseDate: '2026-12-01', notes: [n('2026-11-05')] })
    expect([s.daysWritten, s.daysElapsed]).toEqual([0, 0])
  })
  it('starred count is not limited by the window', () => {
    const s = summarize({ ...base, firstUseDate: '2026-12-09', notes: [{ date: '2026-12-07', starred: true }] })
    expect([s.daysWritten, s.starred]).toEqual([0, 1])
  })
})

describe('days elapsed', () => {
  it('current Week: Days up to and including today', () => {
    expect(summarize(base).daysElapsed).toBe(3) // Mon, Tue, Wed
  })
  it('past period: every Day', () => {
    expect(summarize({ ...base, today: '2026-12-20' }).daysElapsed).toBe(7)
    expect(summarize({ ...base, level: 'month', period: '2026-11', today: '2026-12-09' }).daysElapsed).toBe(30)
    expect(summarize({ ...base, level: 'year', period: '2025', today: '2026-12-09' }).daysElapsed).toBe(365)
  })
  it('future period: 0', () => {
    expect(summarize({ ...base, period: '2026-12-14' }).daysElapsed).toBe(0)
    expect(summarize({ ...base, level: 'month', period: '2027-01' }).daysElapsed).toBe(0)
    expect(summarize({ ...base, level: 'year', period: '2027' }).daysElapsed).toBe(0)
  })
  it('current month and year count up to today', () => {
    expect(summarize({ ...base, level: 'month', period: '2026-12' }).daysElapsed).toBe(9)
    expect(summarize({ ...base, level: 'year', period: '2026' }).daysElapsed).toBe(343) // 31+28+31+30+31+30+31+31+30+31+30 = 334, +9
  })
  it('starts counting on firstUseAt\'s date', () => {
    expect(summarize({ ...base, firstUseDate: '2026-12-08' }).daysElapsed).toBe(2)
    expect(summarize({ ...base, firstUseDate: '2026-12-09' }).daysElapsed).toBe(1)
    expect(summarize({ ...base, level: 'month', period: '2026-11', firstUseDate: '2026-11-20' }).daysElapsed).toBe(11)
  })
  it('is 0 when firstUse is after the period or after today', () => {
    expect(summarize({ ...base, firstUseDate: '2026-12-20' }).daysElapsed).toBe(0)
    expect(summarize({ ...base, level: 'month', period: '2026-11', firstUseDate: '2026-12-01' }).daysElapsed).toBe(0)
  })
})

describe('plan progress', () => {
  it('is done / (open + done); carried and dropped are excluded', () => {
    const s = summarize({
      ...base,
      planItems: [
        { status: 'done' },
        { status: 'done' },
        { status: 'open' },
        { status: 'carried' },
        { status: 'dropped' },
        { status: 'dropped' },
      ],
    })
    expect(s.planDone).toBe(2)
    expect(s.planTotal).toBe(3)
  })
  it('is 0/0 without items', () => {
    const s = summarize(base)
    expect([s.planDone, s.planTotal]).toEqual([0, 0])
  })
})
