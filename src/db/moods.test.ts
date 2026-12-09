import { beforeEach, describe, expect, it } from 'vitest'
import { freshDb } from '../test/db'
import type { DailyDB } from './schema'
import { clearDayMood, getDayMood, MoodError, setDayMood, toggleDayMood } from './moods'

const NOW = new Date(2026, 11, 9, 14, 5).getTime()
let database: DailyDB
beforeEach(() => {
  database = freshDb()
})

describe('moods repository', () => {
  it('sets, changes (one per Day) and clears', async () => {
    await setDayMood('2026-12-09', 4, NOW, database)
    await setDayMood('2026-12-09', 2, NOW + 1, database)
    expect(await database.moods.count()).toBe(1)
    expect(await getDayMood('2026-12-09', database)).toEqual({ date: '2026-12-09', mood: 2, updatedAt: NOW + 1 })
    await clearDayMood('2026-12-09', database)
    expect(await getDayMood('2026-12-09', database)).toBeUndefined()
  })

  it('toggle sets, then clears when the same value is tapped again', async () => {
    await toggleDayMood('2026-12-09', 3, NOW, database)
    expect((await getDayMood('2026-12-09', database))?.mood).toBe(3)
    await toggleDayMood('2026-12-09', 5, NOW, database)
    expect((await getDayMood('2026-12-09', database))?.mood).toBe(5)
    await toggleDayMood('2026-12-09', 5, NOW, database)
    expect(await getDayMood('2026-12-09', database)).toBeUndefined()
  })

  it('rejects a future Day, a bad date and a bad value', async () => {
    await expect(setDayMood('2026-12-10', 3, NOW, database)).rejects.toBeInstanceOf(MoodError)
    await expect(setDayMood('nope', 3, NOW, database)).rejects.toBeInstanceOf(MoodError)
    await expect(setDayMood('2026-12-09', 6 as never, NOW, database)).rejects.toBeInstanceOf(MoodError)
    expect(await database.moods.count()).toBe(0)
  })
})
