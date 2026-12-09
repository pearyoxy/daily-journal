import { addDays, type DateStr } from './dates'

/**
 * Streak (GLOSSARY): the number of consecutive Days ending today, or yesterday
 * if today has no Note yet, that each have at least one Note, whenever the Note
 * was written. `noteDates` are the Notes' `date`s (duplicates and any order are
 * fine); Days after `today` are ignored. Pure string-date maths, no zone.
 */
export function computeStreak(noteDates: Iterable<DateStr>, today: DateStr): number {
  const days = new Set(noteDates)
  let cursor: DateStr = days.has(today) ? today : addDays(today, -1)
  let count = 0
  while (days.has(cursor)) {
    count += 1
    cursor = addDays(cursor, -1)
  }
  return count
}
