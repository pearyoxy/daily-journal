import { beforeEach, describe, expect, it } from 'vitest'
import { createBackup, parseBackup, serializeBackup, type Backup } from '../domain/backup'
import { freshDb } from '../test/db'
import { addArea, deleteAreaIfUnused, moveArea, renameArea, setAreaHidden, listAreas } from './areas'
import { markBackedUp, readSnapshot, restoreBackup } from './backup'
import { getMeta } from './meta'
import { setDayMood } from './moods'
import { addNote, deleteNote, setNoteStarred, updateNoteText } from './notes'
import { addPlanItem, deletePlanItem, setPlanStatus, updatePlanItem } from './plan'
import { META_ID, seedIfFirstLaunch, type DailyDB, type PlanItem } from './schema'

const FIRST_USE = new Date(2026, 8, 1, 9, 0).getTime()
const NOTE_NOW = new Date(2026, 11, 9, 14, 0).getTime()

async function fresh(firstUseAt = FIRST_USE): Promise<DailyDB> {
  const database = freshDb()
  await seedIfFirstLaunch(database, () => firstUseAt)
  return database
}

const byKey = <T,>(rows: T[], key: (r: T) => string) => [...rows].sort((a, b) => (key(a) < key(b) ? -1 : 1))

/** Every table, sorted by primary key, plus the meta row. */
async function dump(database: DailyDB) {
  return {
    notes: byKey(await database.notes.toArray(), (r) => r.id),
    moods: byKey(await database.moods.toArray(), (r) => r.date),
    areas: byKey(await database.areas.toArray(), (r) => r.id),
    planItems: byKey(await database.planItems.toArray(), (r) => r.id),
    reviews: byKey(await database.reviews.toArray(), (r) => r.id),
    meta: await database.meta.toArray(),
  }
}

/** The five data tables (meta has its own Restore rule). */
const dataOf = (d: Awaited<ReturnType<typeof dump>>) => ({
  notes: d.notes,
  moods: d.moods,
  areas: d.areas,
  planItems: d.planItems,
  reviews: d.reviews,
})

/** Carry Over as Task 5 will do it: mark the original carried, add an open copy pointing at it. */
async function carryOver(item: PlanItem, nextPeriod: string, database: DailyDB): Promise<PlanItem> {
  await database.planItems.update(item.id, { status: 'carried', updatedAt: Date.now() })
  return addPlanItem(
    { level: item.level, period: nextPeriod, text: item.text, areaId: item.areaId, parentId: item.parentId, carriedFromId: item.id },
    database,
  )
}

/** A realistic iPad: Notes (starred, edited, multi-line, back-filled), Moods, edited Areas, a full Plan, Reviews. */
async function seedIpad(): Promise<{ database: DailyDB; ids: Record<string, string> }> {
  const database = await fresh()
  const areas = await listAreas(database)
  const health = areas.find((a) => a.defaultKey === 'health')!
  const work = areas.find((a) => a.defaultKey === 'work')!
  const n1 = await addNote('2026-12-09', 'เจอเพื่อนเก่า', NOTE_NOW, database)
  const n2 = await addNote('2026-12-09', 'line one\nline "two"', NOTE_NOW + 1000, database)
  await addNote('2026-12-01', 'back-filled', NOTE_NOW + 2000, database)
  await setNoteStarred(n1.id, true, NOTE_NOW + 3000, database)
  await updateNoteText(n2.id, 'edited ไทย', NOTE_NOW + 4000, database)
  await setDayMood('2026-12-09', 4, NOTE_NOW, database)
  await setDayMood('2026-12-01', 1, NOTE_NOW, database)

  const art = await addArea({ name: 'งานอดิเรก', emoji: '🎨' }, database)
  await renameArea(work.id, 'Office', database)
  await setAreaHidden(health.id, true, database)
  await moveArea(art.id, 'up', database)

  const y27 = await addPlanItem({ level: 'year', period: '2027', text: 'วิ่งมาราธอน', areaId: health.id }, database)
  const y26 = await addPlanItem({ level: 'year', period: '2026', text: 'Read 12 books' }, database)
  const m1 = await addPlanItem({ level: 'month', period: '2027-01', text: 'วิ่ง 50 กม.', parentId: y27.id, areaId: health.id }, database)
  const m2 = await addPlanItem({ level: 'month', period: '2027-01', text: 'Month without parent' }, database)
  await setPlanStatus(m1.id, 'done', database)
  await setPlanStatus(m2.id, 'dropped', database)
  const w1 = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'Week task', areaId: art.id }, database)
  await updatePlanItem(w1.id, { text: 'Week task (edited)' }, database)
  const y27c = await carryOver(y26, '2027', database)
  const w2 = await carryOver(w1, '2026-12-14', database)

  await database.reviews.bulkPut([
    { id: 'week:2026-12-07', level: 'week', period: '2026-12-07', best: 'ดีมาก', missed: '', focus: 'sleep', updatedAt: NOTE_NOW },
    { id: 'month:2026-11', level: 'month', period: '2026-11', best: '', missed: '', focus: '', updatedAt: NOTE_NOW },
    { id: 'year:2026', level: 'year', period: '2026', best: 'a', missed: 'b', focus: 'c', updatedAt: NOTE_NOW },
  ])
  await database.meta.update(META_ID, {
    uiLanguage: 'en',
    onboardingDone: true,
    lastBackupAt: FIRST_USE + 1000,
    persisted: true,
    persistRequested: true,
  })
  return { database, ids: { y27: y27.id, y26: y26.id, y27c: y27c.id, m1: m1.id, w1: w1.id, w2: w2.id, art: art.id } }
}

async function backupText(database: DailyDB, exportedAt: number): Promise<string> {
  const snap = await readSnapshot(database)
  return serializeBackup(createBackup({ ...snap, meta: snap.meta! }, exportedAt))
}

function parsed(text: string): Backup {
  const r = parseBackup(text)
  if (!r.ok) throw new Error(`unexpected reject (${r.code}): ${r.detail}`)
  return r.backup
}

async function wipe(database: DailyDB) {
  await database.transaction('rw', database.tables, async () => {
    await Promise.all(database.tables.map((t) => t.clear()))
  })
}

let ipad: DailyDB
let ids: Record<string, string>
beforeEach(async () => {
  ;({ database: ipad, ids } = await seedIpad())
})

describe('readSnapshot', () => {
  it('reads every table (hidden Areas and every status too) and the meta row', async () => {
    const snap = await readSnapshot(ipad)
    expect(snap.notes).toHaveLength(3)
    expect(snap.moods).toHaveLength(2)
    expect(snap.areas).toHaveLength(6)
    expect(snap.areas.filter((a) => a.hidden)).toHaveLength(1)
    expect(snap.planItems).toHaveLength(7)
    expect(new Set(snap.planItems.map((p) => p.status))).toEqual(new Set(['open', 'done', 'carried', 'dropped']))
    expect(snap.reviews).toHaveLength(3)
    expect(snap.meta?.firstUseAt).toBe(FIRST_USE)
  })
})

describe('round trip: seed -> Backup -> wipe -> Restore', () => {
  it('every table deep-equals the original, ids included; meta follows the Restore rule', async () => {
    const before = await dump(ipad)
    const exportedAt = Date.now()
    const text = await backupText(ipad, exportedAt)

    await wipe(ipad)
    expect(await ipad.notes.count()).toBe(0)
    await restoreBackup(parsed(text), ipad)

    const after = await dump(ipad)
    expect(dataOf(after)).toEqual(dataOf(before))
    expect(after.meta).toEqual([
      {
        id: META_ID,
        uiLanguage: 'en', // from the file
        firstUseAt: FIRST_USE, // from the file
        onboardingDone: true, // from the file
        lastBackupAt: exportedAt, // the file's exportedAt
        persisted: false, // wiped device: no meta row, so the safe defaults
        persistRequested: false,
      },
    ])
  })

  it('same device after changes: everything is back exactly, later changes are gone', async () => {
    const before = await dump(ipad)
    const text = await backupText(ipad, Date.now())
    await addNote('2026-12-09', 'written after the Backup', NOTE_NOW + 9000, ipad)
    await deleteNote(before.notes[0].id, ipad)
    await addPlanItem({ level: 'week', period: '2026-12-07', text: 'new' }, ipad)
    await deleteAreaIfUnused((await addArea({ name: 'tmp' }, ipad)).id, ipad)
    await ipad.reviews.clear()

    await restoreBackup(parsed(text), ipad)
    expect(dataOf(await dump(ipad))).toEqual(dataOf(before))
  })

  it('new device (fresh install with its own default Areas): exactly the file data, no leftover defaults', async () => {
    const before = await dump(ipad)
    const text = await backupText(ipad, Date.now())
    const newIpad = await fresh(Date.now())
    await addNote('2026-12-09', 'on the new iPad', NOTE_NOW, newIpad)
    await restoreBackup(parsed(text), newIpad)
    expect(dataOf(await dump(newIpad))).toEqual(dataOf(before))
  })

  it('meta: uiLanguage, firstUseAt, onboardingDone from the file; lastBackupAt = exportedAt; persisted/persistRequested keep the device values', async () => {
    const exportedAt = Date.now() - 5000
    const text = await backupText(ipad, exportedAt)
    const target = await fresh(Date.now())
    await target.meta.update(META_ID, { uiLanguage: 'th', onboardingDone: false, lastBackupAt: Date.now(), persisted: false, persistRequested: true })

    await restoreBackup(parsed(text), target)
    expect(await getMeta(target)).toEqual({
      id: META_ID,
      uiLanguage: 'en',
      firstUseAt: FIRST_USE,
      onboardingDone: true,
      lastBackupAt: exportedAt,
      persisted: false,
      persistRequested: true,
    })

    const other = await fresh(Date.now())
    await other.meta.update(META_ID, { persisted: true, persistRequested: false })
    await restoreBackup(parsed(text), other)
    expect(await getMeta(other)).toMatchObject({ persisted: true, persistRequested: false })
  })

  it('restored rows carry no fields outside the data model', async () => {
    const text = await backupText(ipad, Date.now())
    const target = await fresh(Date.now())
    await restoreBackup(parsed(text), target)
    const allowed: Record<string, string[]> = {
      notes: ['id', 'date', 'text', 'starred', 'createdAt', 'updatedAt'],
      moods: ['date', 'mood', 'updatedAt'],
      areas: ['id', 'defaultKey', 'name', 'emoji', 'hidden', 'order'],
      planItems: ['id', 'level', 'period', 'text', 'areaId', 'parentId', 'status', 'carriedFromId', 'order', 'createdAt', 'updatedAt'],
      reviews: ['id', 'level', 'period', 'best', 'missed', 'focus', 'updatedAt'],
    }
    for (const [table, keys] of Object.entries(allowed)) {
      for (const row of await target.table(table).toArray()) {
        for (const k of Object.keys(row)) expect(keys, `${table}.${k}`).toContain(k)
      }
    }
  })
})

describe('round trip from an iPad whose clock was wrong (timestamps in the future)', () => {
  it('meta.firstUseAt, Note createdAt/updatedAt and exportedAt in the future still validate and restore exactly', async () => {
    const future = Date.now() + 3 * 365 * 86_400_000
    const wrongClock = await fresh(future) // first launch with the clock years ahead
    await addNote('2026-12-09', 'written with the clock ahead', future, wrongClock)
    await addNote('2026-12-08', 'back-filled with the clock ahead', future + 1000, wrongClock)
    await setDayMood('2026-12-09', 3, future, wrongClock)
    const before = await dump(wrongClock)
    expect(before.meta[0].firstUseAt).toBe(future)
    expect(before.notes.every((n) => n.createdAt >= future)).toBe(true)

    // the clock is corrected later; the Backup is made and restored "now"
    const exportedAt = future + 5000 // even a future exportedAt is accepted
    const text = await backupText(wrongClock, exportedAt)
    expect(parseBackup(text).ok).toBe(true)
    await wipe(wrongClock)
    await restoreBackup(parsed(text), wrongClock)

    const after = await dump(wrongClock)
    expect(dataOf(after)).toEqual(dataOf(before))
    expect(after.meta[0]).toMatchObject({ firstUseAt: future, lastBackupAt: exportedAt })
  })
})

describe('round trip after deletes made with the Task 4 delete functions (referential integrity)', () => {
  it('deleting a parent Year Goal and a carried item still gives a Backup that validates and restores exactly', async () => {
    // y27 is the parent of m1; w1 is carried (w2.carriedFromId = w1); y26 is carried (y27c.carriedFromId = y26).
    await deletePlanItem(ids.y27, ipad)
    await deletePlanItem(ids.w1, ipad)
    await deletePlanItem(ids.y26, ipad)
    const m1 = (await ipad.planItems.get(ids.m1))!
    expect(m1.parentId).toBeUndefined()
    expect((await ipad.planItems.get(ids.w2))!.carriedFromId).toBeUndefined()
    expect((await ipad.planItems.get(ids.y27c))!.carriedFromId).toBeUndefined()

    const before = await dump(ipad)
    const text = await backupText(ipad, Date.now())
    const r = parseBackup(text)
    expect(r.ok).toBe(true)

    await wipe(ipad)
    await restoreBackup(parsed(text), ipad)
    expect(dataOf(await dump(ipad))).toEqual(dataOf(before))
  })

  it('(control) the same deletes WITHOUT the integrity rule would give a Backup that is rejected', async () => {
    await ipad.planItems.delete(ids.y27) // raw delete: m1 keeps a dangling parentId
    await ipad.planItems.delete(ids.w1) // raw delete: w2 keeps a dangling carriedFromId
    const r = parseBackup(await backupText(ipad, Date.now()))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.code).toBe('invalid')
  })
})

describe('Restore is atomic (one transaction over every table)', () => {
  /** A target device with its own data, different from the file. */
  async function target(): Promise<DailyDB> {
    const t = await fresh(Date.now())
    await addNote('2026-12-09', 'target note', NOTE_NOW, t)
    await setDayMood('2026-12-09', 2, NOTE_NOW, t)
    await addPlanItem({ level: 'year', period: '2027', text: 'target goal' }, t)
    await t.reviews.put({ id: 'year:2026', level: 'year', period: '2026', best: 'x', missed: '', focus: '', updatedAt: 1 })
    return t
  }

  it('a failure on the third PlanItem (Notes, Moods and Areas already replaced in the transaction) leaves the old data intact', async () => {
    const backup = parsed(await backupText(ipad, Date.now()))
    const t = await target()
    const tBefore = await dump(t)
    let creating = 0
    const hook = function () {
      if (++creating === 3) throw new Error('injected failure')
    }
    t.planItems.hook('creating', hook)
    try {
      await expect(restoreBackup(backup, t)).rejects.toThrow('injected failure')
    } finally {
      t.planItems.hook('creating').unsubscribe(hook)
    }
    expect(creating).toBe(3)
    expect(await dump(t)).toEqual(tBefore)
  })

  it('a failure while inserting (duplicate keys, bypassing validation) leaves the old data intact', async () => {
    const backup = parsed(await backupText(ipad, Date.now()))
    const broken: Backup = { ...backup, reviews: [...backup.reviews, { ...backup.reviews[0] }] }
    const t = await target()
    const tBefore = await dump(t)
    await expect(restoreBackup(broken, t)).rejects.toThrow()
    expect(await dump(t)).toEqual(tBefore)
  })

  it('a failure writing meta (the last step) leaves the old data intact', async () => {
    const backup = parsed(await backupText(ipad, Date.now()))
    const t = await target()
    const tBefore = await dump(t)
    const hook = function () {
      throw new Error('meta write failed')
    }
    t.meta.hook('creating', hook)
    t.meta.hook('updating', hook)
    try {
      await expect(restoreBackup(backup, t)).rejects.toThrow('meta write failed')
    } finally {
      t.meta.hook('creating').unsubscribe(hook)
      t.meta.hook('updating').unsubscribe(hook)
    }
    expect(await dump(t)).toEqual(tBefore)
  })
})

describe('markBackedUp', () => {
  it('sets only lastBackupAt', async () => {
    const before = (await getMeta(ipad))!
    await markBackedUp(1_999_000_000_000, ipad)
    expect(await getMeta(ipad)).toEqual({ ...before, lastBackupAt: 1_999_000_000_000 })
  })
})
