/**
 * Period summary (Week, Month, Year views and Reviews): average Mood, Days
 * written / elapsed, Starred count and Plan progress. Pure; callers pass in the
 * rows and the clock.
 */
import { addDays, addMonths, type DateStr } from './dates'

export type PeriodLevel = 'week' | 'month' | 'year'
export type MoodValue = 1 | 2 | 3 | 4 | 5

/** Inclusive first and last Day of a period (`period` = Monday | YYYY-MM | YYYY). */
export function periodRange(level: PeriodLevel, period: string): { from: DateStr; to: DateStr } {
  switch (level) {
    case 'week':
      return { from: period, to: addDays(period, 6) }
    case 'month':
      return { from: `${period}-01`, to: addDays(`${addMonths(period, 1)}-01`, -1) }
    case 'year':
      return { from: `${period}-01-01`, to: `${period}-12-31` }
  }
}

export interface SummaryInput {
  level: PeriodLevel
  period: string
  /** Any superset of the period's Moods; Days outside the period are ignored. */
  moods: ReadonlyArray<{ date: string; mood: MoodValue }>
  /** Any superset of the period's Notes. */
  notes: ReadonlyArray<{ date: string; starred: boolean }>
  /** The PlanItems of this level and period, all statuses. */
  planItems: ReadonlyArray<{ status: 'open' | 'done' | 'carried' | 'dropped' }>
  today: DateStr
  /** Local date of `meta.firstUseAt`. */
  firstUseDate: DateStr
}

export interface PeriodSummary {
  /** Mean Mood over Days that have one; null when none ("—"). */
  avgMood: number | null
  /** The mean rounded half up, for the emoji. */
  avgMoodRounded: MoodValue | null
  daysWritten: number
  /** Days up to today and on or after the first-use date; 0 for a future period. */
  daysElapsed: number
  starred: number
  /** done / (open + done); carried and dropped are excluded. */
  planDone: number
  planTotal: number
}

function daysBetween(from: DateStr, to: DateStr): number {
  const ms = (d: DateStr) => {
    const [y, m, day] = d.split('-').map(Number)
    return Date.UTC(y, m - 1, day)
  }
  return Math.round((ms(to) - ms(from)) / 86_400_000)
}

export function summarize(input: SummaryInput): PeriodSummary {
  const { from, to } = periodRange(input.level, input.period)
  const inRange = (date: string) => date >= from && date <= to

  const moods = input.moods.filter((m) => inRange(m.date))
  const sum = moods.reduce((acc, m) => acc + m.mood, 0)
  const n = moods.length

  const start = input.firstUseDate > from ? input.firstUseDate : from
  const end = input.today < to ? input.today : to
  // Days written uses the same window as Days elapsed, so written <= elapsed always.
  const written = input.notes.filter((note) => note.date >= start && note.date <= end)
  const notes = input.notes.filter((note) => inRange(note.date))
  const daysElapsed = start > end ? 0 : daysBetween(start, end) + 1

  const planDone = input.planItems.filter((i) => i.status === 'done').length
  const planOpen = input.planItems.filter((i) => i.status === 'open').length

  return {
    avgMood: n === 0 ? null : sum / n,
    // Integer arithmetic: floor(sum/n + 1/2), so x.5 always rounds up.
    avgMoodRounded: n === 0 ? null : (Math.floor((2 * sum + n) / (2 * n)) as MoodValue),
    daysWritten: new Set(written.map((note) => note.date)).size,
    daysElapsed,
    starred: notes.filter((note) => note.starred).length,
    planDone,
    planTotal: planDone + planOpen,
  }
}
