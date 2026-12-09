import { beforeEach, describe, expect, it } from 'vitest'
import {
  addArea,
  areaDisplayName,
  deleteAreaIfUnused,
  isAreaUsed,
  listAreas,
  moveArea,
  renameArea,
  setAreaHidden,
} from './areas'
import { addPlanItem, setPlanStatus } from './plan'
import { seedIfFirstLaunch, type DailyDB } from './schema'
import { translate } from '../i18n'
import { freshDb } from '../test/db'

let database: DailyDB

beforeEach(async () => {
  database = freshDb()
  await seedIfFirstLaunch(database)
})

describe('areas repository', () => {
  it('lists the seeded Areas in order', async () => {
    expect((await listAreas(database)).map((a) => a.defaultKey)).toEqual([
      'work',
      'health',
      'relationships',
      'money',
      'learning',
    ])
  })

  it('adds an Area at the end with a trimmed name, rejecting empty names', async () => {
    const a = await addArea({ name: '  Hobby ' }, database)
    expect(a).toMatchObject({ name: 'Hobby', hidden: false, order: 5 })
    expect((await listAreas(database)).at(-1)?.id).toBe(a.id)
    await expect(addArea({ name: ' ' }, database)).rejects.toThrow()
  })

  it('renames (sets name, which overrides the default label) and rejects empty', async () => {
    const [work] = await listAreas(database)
    await renameArea(work.id, ' Job ', database)
    const got = (await listAreas(database))[0]
    expect(got.name).toBe('Job')
    expect(areaDisplayName(got, (k) => translate('en', k))).toBe('Job')
    await expect(renameArea(work.id, '', database)).rejects.toThrow()
  })

  it('displays the i18n string for a default Area without a name', async () => {
    const [work] = await listAreas(database)
    expect(areaDisplayName(work, (k) => translate('en', k))).toBe('Work')
    expect(areaDisplayName(work, (k) => translate('th', k))).toBe('งาน')
  })

  it('hides and unhides', async () => {
    const [work] = await listAreas(database)
    await setAreaHidden(work.id, true, database)
    expect((await listAreas(database))[0].hidden).toBe(true)
    await setAreaHidden(work.id, false, database)
    expect((await listAreas(database))[0].hidden).toBe(false)
  })

  it('reorders up/down, no-op at the ends', async () => {
    const before = await listAreas(database)
    await moveArea(before[1].id, 'up', database)
    expect((await listAreas(database)).slice(0, 2).map((a) => a.id)).toEqual([before[1].id, before[0].id])
    await moveArea(before[1].id, 'up', database)
    await moveArea(before[4].id, 'down', database)
    expect((await listAreas(database)).map((a) => a.id)).toEqual([
      before[1].id,
      before[0].id,
      before[2].id,
      before[3].id,
      before[4].id,
    ])
  })
})

describe('area deletion', () => {
  it('deletes an unused Area', async () => {
    const [work] = await listAreas(database)
    expect(await isAreaUsed(work.id, database)).toBe(false)
    expect(await deleteAreaIfUnused(work.id, database)).toBe(true)
    expect((await listAreas(database)).length).toBe(4)
  })

  it('an Area referenced only by a dropped item cannot be deleted', async () => {
    const [work] = await listAreas(database)
    const item = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'x', areaId: work.id }, database)
    await setPlanStatus(item.id, 'dropped', database)
    expect(await isAreaUsed(work.id, database)).toBe(true)
    expect(await deleteAreaIfUnused(work.id, database)).toBe(false)
    expect((await listAreas(database)).length).toBe(5)
  })

  it('any status counts as used (open, done, carried)', async () => {
    const [a, b, c] = await listAreas(database)
    const one = await addPlanItem({ level: 'year', period: '2027', text: 'x', areaId: a.id }, database)
    const two = await addPlanItem({ level: 'year', period: '2027', text: 'y', areaId: b.id }, database)
    const three = await addPlanItem({ level: 'year', period: '2027', text: 'z', areaId: c.id }, database)
    await setPlanStatus(two.id, 'done', database)
    await database.planItems.update(three.id, { status: 'carried' })
    expect(one.areaId).toBe(a.id)
    for (const area of [a, b, c]) expect(await deleteAreaIfUnused(area.id, database)).toBe(false)
  })

  it('a hidden Area that is in use stays and keeps its label', async () => {
    const [work] = await listAreas(database)
    await addPlanItem({ level: 'week', period: '2026-12-07', text: 'x', areaId: work.id }, database)
    await setAreaHidden(work.id, true, database)
    expect(await deleteAreaIfUnused(work.id, database)).toBe(false)
    expect((await listAreas(database))[0].hidden).toBe(true)
  })
})
