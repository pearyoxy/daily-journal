import { beforeEach, describe, expect, it } from 'vitest'
import { carryOverItem, dropItem } from './carryOver'
import { addPlanItem } from './plan'
import { freshDb } from '../test/db'
import type { DailyDB } from './schema'

let database: DailyDB
beforeEach(() => {
  database = freshDb()
})

describe('carryOverItem', () => {
  it('marks the original carried and creates exactly one open copy in the next Week', async () => {
    const orig = await addPlanItem({ level: 'week', period: '2026-12-28', text: 'Call', areaId: 'a1' }, database)
    const copy = await carryOverItem(orig.id, database)
    const all = await database.planItems.toArray()
    expect(all).toHaveLength(2)
    expect((await database.planItems.get(orig.id))!.status).toBe('carried')
    expect(copy).toMatchObject({
      level: 'week',
      period: '2027-01-04',
      text: 'Call',
      areaId: 'a1',
      status: 'open',
      carriedFromId: orig.id,
    })
    expect(all.filter((i) => i.carriedFromId === orig.id)).toHaveLength(1)
  })

  it('a second Carry Over of the same item does nothing (still one copy)', async () => {
    const orig = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'x' }, database)
    await carryOverItem(orig.id, database)
    expect(await carryOverItem(orig.id, database)).toBeUndefined()
    expect(await database.planItems.count()).toBe(2)
  })

  it('does not carry done, dropped or unknown items', async () => {
    const done = await addPlanItem({ level: 'year', period: '2026', text: 'd' }, database)
    await database.planItems.update(done.id, { status: 'done' })
    expect(await carryOverItem(done.id, database)).toBeUndefined()
    expect(await carryOverItem('nope', database)).toBeUndefined()
    expect(await database.planItems.count()).toBe(1)
  })

  it('Month Goal keeps its parent inside the same year', async () => {
    const year = await addPlanItem({ level: 'year', period: '2026', text: 'Y' }, database)
    const m = await addPlanItem({ level: 'month', period: '2026-06', text: 'M', parentId: year.id }, database)
    const copy = await carryOverItem(m.id, database)
    expect(copy).toMatchObject({ period: '2026-07', parentId: year.id })
  })

  it('Month Goal Dec -> Jan drops the parent (and does not throw)', async () => {
    const year = await addPlanItem({ level: 'year', period: '2026', text: 'Y' }, database)
    const m = await addPlanItem({ level: 'month', period: '2026-12', text: 'M', parentId: year.id, areaId: 'a2' }, database)
    const copy = await carryOverItem(m.id, database)
    expect(copy!.period).toBe('2027-01')
    expect(copy!.parentId).toBeUndefined()
    expect(copy!.areaId).toBe('a2')
    expect((await database.planItems.get(m.id))!.parentId).toBe(year.id)
  })

  it('Year Goal -> next year', async () => {
    const y = await addPlanItem({ level: 'year', period: '2026', text: 'Y' }, database)
    expect(await carryOverItem(y.id, database)).toMatchObject({ level: 'year', period: '2027', carriedFromId: y.id })
  })

  it('is one transaction: a failing copy leaves the original open', async () => {
    const y = await addPlanItem({ level: 'year', period: '2026', text: 'Y' }, database)
    const m = await addPlanItem({ level: 'month', period: '2026-05', text: 'M', parentId: y.id }, database)
    await database.planItems.delete(y.id) // dangling parent: copy creation throws
    await expect(carryOverItem(m.id, database)).rejects.toThrow()
    expect((await database.planItems.get(m.id))!.status).toBe('open')
    expect(await database.planItems.count()).toBe(1)
  })
})

describe('dropItem', () => {
  it('sets an open item to dropped', async () => {
    const i = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'x' }, database)
    await dropItem(i.id, database)
    expect((await database.planItems.get(i.id))!.status).toBe('dropped')
  })
})
