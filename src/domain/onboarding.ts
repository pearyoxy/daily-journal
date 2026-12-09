import { addMonths, addYears, monthOf, yearOf, type DateStr, type MonthKey, type YearKey } from './dates'

/** Quick-add lines per onboarding step. */
export const MAX_LINES = 5

export interface OnboardingTarget {
  year: YearKey
  month: MonthKey
}

/**
 * The period onboarding sets goals for: in December, next year and January;
 * otherwise the current year and the current month.
 */
export function onboardingTarget(today: DateStr): OnboardingTarget {
  const month = monthOf(today)
  if (month.endsWith('-12')) {
    const next = addMonths(month, 1)
    return { year: addYears(yearOf(today), 1), month: next }
  }
  return { year: yearOf(today), month }
}

/** Trim, drop blank entries and keep the first `MAX_LINES`. */
export function cleanEntries<T extends { text: string }>(entries: readonly T[]): T[] {
  return entries
    .map((e) => ({ ...e, text: e.text.trim() }))
    .filter((e) => e.text !== '')
    .slice(0, MAX_LINES)
}

export function cleanLines(lines: readonly string[]): string[] {
  return cleanEntries(lines.map((text) => ({ text }))).map((e) => e.text)
}
