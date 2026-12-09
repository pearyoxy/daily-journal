/**
 * "Time to review" rule (pure). A Review is due when it has no non-empty answer
 * and its period is either
 *  (i) the current period, inside its window (the last Day of the period:
 *      Sunday, the month's last day, 31 Dec), or
 *  (ii) the immediately previous period, if that ended on or after the
 *      first-use date.
 * Older periods are never due.
 */
import { addMonths, addWeeks, addYears, weekOf, type DateStr } from './dates'
import { periodRange, type PeriodLevel } from './summary'

export interface ReviewRef {
  level: PeriodLevel
  period: string
}

export const reviewId = (level: PeriodLevel, period: string) => `${level}:${period}`

/** True when at least one answer has non-whitespace text. */
export function hasAnswer(r: { best: string; missed: string; focus: string }): boolean {
  return [r.best, r.missed, r.focus].some((a) => a.trim() !== '')
}

export function currentPeriod(level: PeriodLevel, today: DateStr): string {
  switch (level) {
    case 'week':
      return weekOf(today)
    case 'month':
      return today.slice(0, 7)
    case 'year':
      return today.slice(0, 4)
  }
}

export function previousPeriod(level: PeriodLevel, period: string): string {
  switch (level) {
    case 'week':
      return addWeeks(period, -1)
    case 'month':
      return addMonths(period, -1)
    case 'year':
      return addYears(period, -1)
  }
}

// Wider levels first when two periods start on the same Day.
const LEVELS: PeriodLevel[] = ['year', 'month', 'week']

export interface DueInput {
  today: DateStr
  /** Local date of `meta.firstUseAt`. */
  firstUseDate: DateStr
  /** Ids (`<level>:<period>`) of Reviews that have a non-empty answer. */
  answered: ReadonlySet<string>
}

/** All due Reviews, oldest period first (earliest start; year, month, week on a tie). */
export function dueReviews({ today, firstUseDate, answered }: DueInput): ReviewRef[] {
  const due: ReviewRef[] = []
  for (const level of LEVELS) {
    const current = currentPeriod(level, today)
    if (today === periodRange(level, current).to) due.push({ level, period: current })
    const previous = previousPeriod(level, current)
    if (periodRange(level, previous).to >= firstUseDate) due.push({ level, period: previous })
  }
  return due
    .filter((r) => !answered.has(reviewId(r.level, r.period)))
    .sort((a, b) => {
      const byStart = periodRange(a.level, a.period).from.localeCompare(periodRange(b.level, b.period).from)
      return byStart || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)
    })
}
