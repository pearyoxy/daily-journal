import { beforeEach, describe, expect, it } from 'vitest'
import {
  addPlanItem,
  deletePlanItem,
  listPlanItems,
  movePlanItem,
  setPlanStatus,
  updatePlanItem,
} from './plan'
import type { DailyDB } from './schema'
import { freshDb } from '../test/db'

let database: DailyDB

beforeEach(() => {
  database = freshDb()
})

describe('addPlanItem / listPlanItems', () => {
  it('stores trimmed text as an open item, ordered within its level+period', async () => {
    const a = await addPlanItem({ level: 'week', period: '2026-12-07', text: '  one ' }, database)
    const b = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'two' }, database)
    const other = await addPlanItem({ level: 'week', period: '2026-12-14', text: 'other week' }, database)
    expect(a).toMatchObject({ text: 'one', status: 'open', order: 0, level: 'week', period: '2026-12-07' })
    expect(b.order).toBe(1)
    expect(other.order).toBe(0)
    expect((await listPlanItems('week', '2026-12-07', database)).map((i) => i.text)).toEqual(['one', 'two'])
    expect(await listPlanItems('month', '2026-12', database)).toEqual([])
  })

  it('rejects empty text', async () => {
    await expect(addPlanItem({ level: 'year', period: '2026', text: '   ' }, database)).rejects.toThrow()
    expect(await listPlanItems('year', '2026', database)).toEqual([])
  })

  it('rejects a period that does not fit the level', async () => {
    await expect(addPlanItem({ level: 'year', period: '2026-12', text: 'x' }, database)).rejects.toThrow()
    await expect(addPlanItem({ level: 'month', period: '2026', text: 'x' }, database)).rejects.toThrow()
    // 2026-12-09 is a Wednesday, not a Week's Monday
    await expect(addPlanItem({ level: 'week', period: '2026-12-09', text: 'x' }, database)).rejects.toThrow()
  })

  it('accepts a parent only on a Month Goal, pointing at a Year Goal of the same year', async () => {
    const year = await addPlanItem({ level: 'year', period: '2027', text: 'Y' }, database)
    const wrongYear = await addPlanItem({ level: 'year', period: '2026', text: 'Y26' }, database)
    const weekTask = await addPlanItem({ level: 'week', period: '2027-01-04', text: 'w' }, database)
    const ok = await addPlanItem({ level: 'month', period: '2027-03', text: 'M', parentId: year.id }, database)
    expect(ok.parentId).toBe(year.id)
    await expect(
      addPlanItem({ level: 'month', period: '2027-03', text: 'M', parentId: wrongYear.id }, database),
    ).rejects.toThrow()
    await expect(
      addPlanItem({ level: 'month', period: '2027-03', text: 'M', parentId: weekTask.id }, database),
    ).rejects.toThrow()
    await expect(
      addPlanItem({ level: 'month', period: '2027-03', text: 'M', parentId: 'missing' }, database),
    ).rejects.toThrow()
    await expect(
      addPlanItem({ level: 'week', period: '2027-01-04', text: 'w', parentId: year.id }, database),
    ).rejects.toThrow()
    await expect(
      addPlanItem({ level: 'year', period: '2027', text: 'Y2', parentId: year.id }, database),
    ).rejects.toThrow()
  })

  it('keeps areaId and carriedFromId when given', async () => {
    const src = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'a' }, database)
    const copy = await addPlanItem(
      { level: 'week', period: '2026-12-14', text: 'a', areaId: 'area-1', carriedFromId: src.id },
      database,
    )
    expect(copy).toMatchObject({ areaId: 'area-1', carriedFromId: src.id })
  })
})

describe('updatePlanItem', () => {
  it('updates text, area and parent; null clears area/parent; bumps updatedAt', async () => {
    const year = await addPlanItem({ level: 'year', period: '2027', text: 'Y' }, database)
    const m = await addPlanItem({ level: 'month', period: '2027-01', text: 'M' }, database)
    await updatePlanItem(m.id, { text: ' M2 ', areaId: 'a1', parentId: year.id }, database)
    let got = (await database.planItems.get(m.id))!
    expect(got).toMatchObject({ text: 'M2', areaId: 'a1', parentId: year.id })
    expect(got.updatedAt).toBeGreaterThanOrEqual(m.updatedAt)
    await updatePlanItem(m.id, { areaId: null, parentId: null }, database)
    got = (await database.planItems.get(m.id))!
    expect(got.areaId).toBeUndefined()
    expect(got.parentId).toBeUndefined()
    expect(got.text).toBe('M2')
  })

  it('rejects empty text and invalid parents', async () => {
    const year26 = await addPlanItem({ level: 'year', period: '2026', text: 'Y' }, database)
    const m = await addPlanItem({ level: 'month', period: '2027-01', text: 'M' }, database)
    const w = await addPlanItem({ level: 'week', period: '2027-01-04', text: 'w' }, database)
    await expect(updatePlanItem(m.id, { text: '  ' }, database)).rejects.toThrow()
    await expect(updatePlanItem(m.id, { parentId: year26.id }, database)).rejects.toThrow()
    await expect(updatePlanItem(w.id, { parentId: year26.id }, database)).rejects.toThrow()
    expect((await database.planItems.get(m.id))!.text).toBe('M')
  })
})

describe('setPlanStatus', () => {
  it('sets open / done / dropped', async () => {
    const i = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'a' }, database)
    for (const s of ['done', 'dropped', 'open'] as const) {
      await setPlanStatus(i.id, s, database)
      expect((await database.planItems.get(i.id))!.status).toBe(s)
    }
  })
})

describe('movePlanItem', () => {
  it('swaps with the neighbour inside the same level+period only', async () => {
    const a = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'a' }, database)
    const b = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'b' }, database)
    const c = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'c' }, database)
    const x = await addPlanItem({ level: 'week', period: '2026-12-14', text: 'x' }, database)
    await movePlanItem(c.id, 'up', database)
    expect((await listPlanItems('week', '2026-12-07', database)).map((i) => i.text)).toEqual(['a', 'c', 'b'])
    await movePlanItem(a.id, 'down', database)
    expect((await listPlanItems('week', '2026-12-07', database)).map((i) => i.text)).toEqual(['c', 'a', 'b'])
    // at the ends: no-op
    await movePlanItem(c.id, 'up', database)
    await movePlanItem(b.id, 'down', database)
    expect((await listPlanItems('week', '2026-12-07', database)).map((i) => i.text)).toEqual(['c', 'a', 'b'])
    expect((await database.planItems.get(x.id))!.order).toBe(0)
  })
})

describe('deletePlanItem (referential integrity)', () => {
  it('deleting a Year Goal clears parentId on its child Month Goals', async () => {
    const year = await addPlanItem({ level: 'year', period: '2027', text: 'Y' }, database)
    const otherYear = await addPlanItem({ level: 'year', period: '2027', text: 'Y2' }, database)
    const m1 = await addPlanItem({ level: 'month', period: '2027-01', text: 'M1', parentId: year.id }, database)
    const m2 = await addPlanItem({ level: 'month', period: '2027-02', text: 'M2', parentId: year.id }, database)
    const m3 = await addPlanItem({ level: 'month', period: '2027-02', text: 'M3', parentId: otherYear.id }, database)
    await deletePlanItem(year.id, database)
    expect(await database.planItems.get(year.id)).toBeUndefined()
    expect((await database.planItems.get(m1.id))!.parentId).toBeUndefined()
    expect((await database.planItems.get(m2.id))!.parentId).toBeUndefined()
    expect((await database.planItems.get(m3.id))!.parentId).toBe(otherYear.id)
    expect((await database.planItems.get(m1.id))!.text).toBe('M1')
  })

  it('deleting an item that has a carried copy clears the copy carriedFromId', async () => {
    const src = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'a' }, database)
    await setPlanStatus(src.id, 'open', database)
    const copy = await addPlanItem(
      { level: 'week', period: '2026-12-14', text: 'a', carriedFromId: src.id },
      database,
    )
    await deletePlanItem(src.id, database)
    const got = (await database.planItems.get(copy.id))!
    expect(got.carriedFromId).toBeUndefined()
    expect(got.text).toBe('a')
  })

  it('deleting the copy leaves the source untouched', async () => {
    const src = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'a' }, database)
    const copy = await addPlanItem(
      { level: 'week', period: '2026-12-14', text: 'a', carriedFromId: src.id },
      database,
    )
    await deletePlanItem(copy.id, database)
    expect(await database.planItems.get(src.id)).toBeDefined()
  })

  it('is a no-op for an unknown id', async () => {
    await expect(deletePlanItem('nope', database)).resolves.toBeUndefined()
  })
})
