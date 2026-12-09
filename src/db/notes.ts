import { useLiveQuery } from 'dexie-react-hooks'
import { isFutureDate, isValidDateString, todayLocal } from '../domain/dates'
import { db, type DailyDB, type Note } from './schema'

/** Thrown when text is empty after trimming, or the Day is invalid or in the future. */
export class NoteError extends Error {}

function assertWritableDay(date: string, now: number): void {
  if (!isValidDateString(date)) throw new NoteError(`invalid date: ${date}`)
  if (isFutureDate(date, todayLocal(new Date(now)))) throw new NoteError(`Notes cannot be added to a future Day: ${date}`)
}

function trimmedOrThrow(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) throw new NoteError('Note text is empty')
  return trimmed
}

/** Add a Note to `date` (today or a past Day). Text is stored trimmed. Returns the new Note. */
export async function addNote(date: string, text: string, now: number = Date.now(), database: DailyDB = db): Promise<Note> {
  assertWritableDay(date, now)
  const note: Note = {
    id: crypto.randomUUID(),
    date,
    text: trimmedOrThrow(text),
    starred: false,
    createdAt: now,
    updatedAt: now,
  }
  await database.notes.add(note)
  return note
}

/** Replace a Note's text (stored trimmed; empty is rejected, use `deleteNote` to remove). */
export async function updateNoteText(id: string, text: string, now: number = Date.now(), database: DailyDB = db): Promise<void> {
  await database.notes.update(id, { text: trimmedOrThrow(text), updatedAt: now })
}

export async function setNoteStarred(id: string, starred: boolean, now: number = Date.now(), database: DailyDB = db): Promise<void> {
  await database.notes.update(id, { starred, updatedAt: now })
}

export async function toggleNoteStar(id: string, now: number = Date.now(), database: DailyDB = db): Promise<void> {
  await database.transaction('rw', database.notes, async () => {
    const note = await database.notes.get(id)
    if (note) await database.notes.update(id, { starred: !note.starred, updatedAt: now })
  })
}

export async function deleteNote(id: string, database: DailyDB = db): Promise<void> {
  await database.notes.delete(id)
}

/** The Day's Notes, oldest `createdAt` first. */
export async function listNotesForDay(date: string, database: DailyDB = db): Promise<Note[]> {
  const notes = await database.notes.where('date').equals(date).sortBy('createdAt')
  return notes
}

/** Distinct Days that have at least one Note (input of `computeStreak`). */
export async function listNoteDates(database: DailyDB = db): Promise<string[]> {
  return (await database.notes.orderBy('date').uniqueKeys()) as string[]
}

/** Live Notes of a Day, oldest first; `undefined` until the first read resolves. */
export function useDayNotes(date: string): Note[] | undefined {
  return useLiveQuery(() => listNotesForDay(date), [date])
}

/** Live list of Days that have Notes; `undefined` until the first read resolves. */
export function useNoteDates(): string[] | undefined {
  return useLiveQuery(() => listNoteDates(), [])
}

/**
 * HH:mm of `createdAt` in local time, only when the Note was written on its own
 * `date`; `undefined` for back-filled Notes (written on another Day).
 */
export function noteTime(note: Pick<Note, 'date' | 'createdAt'>): string | undefined {
  const written = new Date(note.createdAt)
  if (todayLocal(written) !== note.date) return undefined
  const hh = String(written.getHours()).padStart(2, '0')
  const mm = String(written.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}
