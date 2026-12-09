import { useLiveQuery } from 'dexie-react-hooks'
import { isFutureDate, isValidDateString, todayLocal } from '../domain/dates'
import { db, type DailyDB, type DayMood, type Mood } from './schema'

export const MOOD_VALUES: readonly Mood[] = [1, 2, 3, 4, 5]

/** Emoji per Mood value, low to high (Global Constraints). Labels live in i18n (`today.mood.N`). */
export const MOOD_EMOJI: Readonly<Record<Mood, string>> = { 1: '😞', 2: '😕', 3: '🙂', 4: '😊', 5: '🤩' }

export class MoodError extends Error {}

export function getDayMood(date: string, database: DailyDB = db): Promise<DayMood | undefined> {
  return database.moods.get(date)
}

/** Set (or change) the Mood of a Day; one per Day, never for a future Day. */
export async function setDayMood(date: string, mood: Mood, now: number = Date.now(), database: DailyDB = db): Promise<void> {
  if (!isValidDateString(date)) throw new MoodError(`invalid date: ${date}`)
  if (isFutureDate(date, todayLocal(new Date(now)))) throw new MoodError(`Mood cannot be set on a future Day: ${date}`)
  if (!MOOD_VALUES.includes(mood)) throw new MoodError(`invalid mood: ${mood}`)
  await database.moods.put({ date, mood, updatedAt: now })
}

export async function clearDayMood(date: string, database: DailyDB = db): Promise<void> {
  await database.moods.delete(date)
}

/** Tapping a Mood sets it; tapping the already-selected Mood clears it. */
export async function toggleDayMood(date: string, mood: Mood, now: number = Date.now(), database: DailyDB = db): Promise<void> {
  await database.transaction('rw', database.moods, async () => {
    const current = await database.moods.get(date)
    if (current?.mood === mood) await database.moods.delete(date)
    else await setDayMood(date, mood, now, database)
  })
}

/** Live Mood of a Day: `undefined` until the first read resolves and when there is no Mood. */
export function useDayMood(date: string): Mood | undefined {
  return useLiveQuery(async () => (await getDayMood(date))?.mood, [date])
}
