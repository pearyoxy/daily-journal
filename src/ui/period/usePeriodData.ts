import { useLiveQuery } from 'dexie-react-hooks'
import { db, type DayMood, type Note } from '../../db/schema'
import { periodRange, type PeriodLevel } from '../../domain/summary'

export interface PeriodData {
  moods: DayMood[]
  /** Notes of the period, oldest first. */
  notes: Note[]
}

/**
 * Live Moods and Notes of a period; `undefined` until the first read resolves.
 * The reads run in an explicit read transaction: Dexie's live-query result cache can otherwise hand a
 * remounted view a stale list (a Note starred while this view was closed would show unstarred).
 */
export function usePeriodData(level: PeriodLevel, period: string): PeriodData | undefined {
  return useLiveQuery(async () => {
    const { from, to } = periodRange(level, period)
    const [moods, notes] = await db.transaction('r', db.moods, db.notes, () =>
      Promise.all([
        db.moods.where('date').between(from, to, true, true).toArray(),
        db.notes.where('date').between(from, to, true, true).toArray(),
      ]),
    )
    notes.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    return { moods, notes }
  }, [level, period])
}
