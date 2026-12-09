import { beforeEach, describe, expect, it } from 'vitest'
import { freshDb } from '../test/db'
import type { DailyDB } from './schema'
import { addNote, deleteNote, listNoteDates, listNotesForDay, NoteError, noteTime, toggleNoteStar, updateNoteText } from './notes'

const NOW = new Date(2026, 11, 9, 14, 5).getTime()
let database: DailyDB
beforeEach(() => {
  database = freshDb()
})

describe('notes repository', () => {
  it('stores text trimmed with timestamps', async () => {
    const n = await addNote('2026-12-09', '  กินข้าวกับแม่ \n', NOW, database)
    expect(await database.notes.get(n.id)).toMatchObject({ text: 'กินข้าวกับแม่', date: '2026-12-09', starred: false, createdAt: NOW, updatedAt: NOW })
  })

  it('rejects empty/whitespace text, a future Day and a malformed date', async () => {
    await expect(addNote('2026-12-09', '   ', NOW, database)).rejects.toBeInstanceOf(NoteError)
    await expect(addNote('2026-12-10', 'x', NOW, database)).rejects.toBeInstanceOf(NoteError)
    await expect(addNote('2026-02-30', 'x', NOW, database)).rejects.toBeInstanceOf(NoteError)
    expect(await database.notes.count()).toBe(0)
  })

  it('lists a Day oldest createdAt first, only that Day', async () => {
    await addNote('2026-12-09', 'second', NOW + 1000, database)
    await addNote('2026-12-09', 'first', NOW, database)
    await addNote('2026-12-08', 'other day', NOW, database)
    expect((await listNotesForDay('2026-12-09', database)).map((n) => n.text)).toEqual(['first', 'second'])
  })

  it('updates text (trimmed, never empty), toggles star, deletes', async () => {
    const n = await addNote('2026-12-09', 'a', NOW, database)
    await updateNoteText(n.id, ' b ', NOW + 5, database)
    expect(await database.notes.get(n.id)).toMatchObject({ text: 'b', updatedAt: NOW + 5 })
    await expect(updateNoteText(n.id, '  ', NOW, database)).rejects.toBeInstanceOf(NoteError)
    await toggleNoteStar(n.id, NOW, database)
    expect((await database.notes.get(n.id))?.starred).toBe(true)
    await toggleNoteStar(n.id, NOW, database)
    expect((await database.notes.get(n.id))?.starred).toBe(false)
    await deleteNote(n.id, database)
    expect(await database.notes.count()).toBe(0)
  })

  it('lists distinct Days that have Notes', async () => {
    await addNote('2026-12-09', 'a', NOW, database)
    await addNote('2026-12-09', 'b', NOW, database)
    await addNote('2026-12-07', 'c', NOW, database)
    expect(await listNoteDates(database)).toEqual(['2026-12-07', '2026-12-09'])
  })
})

describe('noteTime', () => {
  it('shows HH:mm when written on its own Day (local time, zero padded)', () => {
    expect(noteTime({ date: '2026-12-09', createdAt: new Date(2026, 11, 9, 7, 5).getTime() })).toBe('07:05')
  })
  it('is undefined for a back-filled Note', () => {
    expect(noteTime({ date: '2026-12-07', createdAt: new Date(2026, 11, 9, 7, 5).getTime() })).toBeUndefined()
  })
})
