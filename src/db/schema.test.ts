import { describe, expect, it } from 'vitest'
import { freshDb } from '../test/db'
import { DB_NAME, DEFAULT_AREAS, META_ID, seedIfFirstLaunch } from './schema'

describe('schema v1', () => {
  it('uses the daily-journal database name (the github.io origin is shared)', () => {
    expect(DB_NAME).toBe('daily-journal')
  })

  it('declares the fixed indexes', () => {
    const db = freshDb()
    const idx = (name: string) => db.table(name).schema.indexes.map((i) => i.name)
    expect(db.table('notes').schema.primKey.name).toBe('id')
    expect(idx('notes')).toEqual(expect.arrayContaining(['date', 'starred', 'createdAt']))
    expect(db.table('moods').schema.primKey.name).toBe('date')
    expect(db.table('areas').schema.primKey.name).toBe('id')
    expect(idx('areas')).toEqual(['order'])
    expect(db.table('planItems').schema.primKey.name).toBe('id')
    expect(idx('planItems')).toEqual(expect.arrayContaining(['[level+period]', 'parentId', 'carriedFromId', 'areaId']))
    expect(db.table('reviews').schema.primKey.name).toBe('id')
    expect(db.table('meta').schema.primKey.name).toBe('id')
    expect(db.tables.map((t) => t.name).sort()).toEqual(['areas', 'meta', 'moods', 'notes', 'planItems', 'reviews'])
  })
})

describe('first-launch seeding', () => {
  it('seeds exactly the 5 default Areas, in order, and the meta row', async () => {
    const db = freshDb()
    const seeded = await seedIfFirstLaunch(db, () => 1_700_000_000_000)
    expect(seeded).toBe(true)

    const areas = await db.areas.orderBy('order').toArray()
    expect(areas).toHaveLength(5)
    expect(areas.map((a) => [a.defaultKey, a.emoji, a.order, a.hidden])).toEqual([
      ['work', '💼', 0, false],
      ['health', '💪', 1, false],
      ['relationships', '❤️', 2, false],
      ['money', '💰', 3, false],
      ['learning', '📚', 4, false],
    ])
    expect(areas.every((a) => a.name === undefined)).toBe(true)
    expect(new Set(areas.map((a) => a.id)).size).toBe(5)
    expect(DEFAULT_AREAS).toHaveLength(5)

    const meta = await db.meta.get(META_ID)
    expect(meta).toEqual({
      id: 'meta',
      uiLanguage: 'th',
      firstUseAt: 1_700_000_000_000,
      onboardingDone: false,
      persisted: false,
      persistRequested: false,
    })
  })

  it('seeds nothing on a second launch (ids, meta and Areas unchanged)', async () => {
    const db = freshDb()
    await seedIfFirstLaunch(db, () => 1)
    const areasBefore = await db.areas.orderBy('order').toArray()
    const metaBefore = await db.meta.get(META_ID)

    expect(await seedIfFirstLaunch(db, () => 2)).toBe(false)

    expect(await db.areas.orderBy('order').toArray()).toEqual(areasBefore)
    expect(await db.meta.get(META_ID)).toEqual(metaBefore)
    expect(await db.areas.count()).toBe(5)
    expect(await db.meta.count()).toBe(1)
  })

  it('is safe when called concurrently', async () => {
    const db = freshDb()
    await Promise.all([seedIfFirstLaunch(db), seedIfFirstLaunch(db)])
    expect(await db.areas.count()).toBe(5)
    expect(await db.meta.count()).toBe(1)
  })
})
