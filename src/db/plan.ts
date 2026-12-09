import { useLiveQuery } from 'dexie-react-hooks'
import { isValidDateString, weekOf, yearOf } from '../domain/dates'
import { db, type DailyDB, type PlanItem, type PlanLevel, type PlanStatus } from './schema'

/**
 * Plan repository (Year Goals, Month Goals, Week Tasks). Every function takes an
 * optional `database` (default: the app singleton) so tests can use `freshDb()`.
 * Writes run in one Dexie transaction over `planItems`, so they also nest safely
 * inside a caller's transaction that includes that table.
 */

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const YEAR_RE = /^\d{4}$/

function assertPeriod(level: PlanLevel, period: string): void {
  const ok =
    level === 'year'
      ? YEAR_RE.test(period)
      : level === 'month'
        ? MONTH_RE.test(period)
        : isValidDateString(period) && weekOf(period) === period
  if (!ok) throw new Error(`Period "${period}" does not fit level "${level}"`)
}

function cleanText(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Plan item text cannot be empty')
  return trimmed
}

/** `parentId` is allowed only on a Month Goal and must be a Year Goal of the same year. */
async function assertParent(database: DailyDB, level: PlanLevel, period: string, parentId: string): Promise<void> {
  if (level !== 'month') throw new Error('Only a Month Goal can have a parent')
  const parent = await database.planItems.get(parentId)
  if (!parent || parent.level !== 'year' || parent.period !== yearOf(period)) {
    throw new Error('A Month Goal parent must be a Year Goal of the same year')
  }
}

function byOrder(a: PlanItem, b: PlanItem): number {
  return a.order - b.order || a.createdAt - b.createdAt
}

/** Items of one level+period, in display order (all statuses). */
export async function listPlanItems(level: PlanLevel, period: string, database: DailyDB = db): Promise<PlanItem[]> {
  const items = await database.planItems.where('[level+period]').equals([level, period]).toArray()
  return items.sort(byOrder)
}

/** Live version of `listPlanItems`: `undefined` until the first read resolves. */
export function usePlanItems(level: PlanLevel, period: string): PlanItem[] | undefined {
  return useLiveQuery(() => listPlanItems(level, period), [level, period])
}

export interface NewPlanItem {
  level: PlanLevel
  /** 'YYYY' | 'YYYY-MM' | Monday 'YYYY-MM-DD', matching `level`. */
  period: string
  /** Trimmed on save; must not be empty. */
  text: string
  areaId?: string
  /** Month Goals only: a Year Goal of the same year. */
  parentId?: string
  /** For Carry Over copies (Task 5). */
  carriedFromId?: string
}

/** Adds an `open` item at the end of its level+period. Throws on empty text, a bad period or an invalid parent. */
export function addPlanItem(input: NewPlanItem, database: DailyDB = db): Promise<PlanItem> {
  return database.transaction('rw', database.planItems, async () => {
    const { level, period } = input
    assertPeriod(level, period)
    const text = cleanText(input.text)
    if (input.parentId !== undefined) await assertParent(database, level, period, input.parentId)
    const siblings = await database.planItems.where('[level+period]').equals([level, period]).toArray()
    const now = Date.now()
    const item: PlanItem = {
      id: crypto.randomUUID(),
      level,
      period,
      text,
      status: 'open',
      order: siblings.reduce((max, s) => Math.max(max, s.order), -1) + 1,
      createdAt: now,
      updatedAt: now,
    }
    if (input.areaId !== undefined) item.areaId = input.areaId
    if (input.parentId !== undefined) item.parentId = input.parentId
    if (input.carriedFromId !== undefined) item.carriedFromId = input.carriedFromId
    await database.planItems.add(item)
    return item
  })
}

export interface PlanItemPatch {
  text?: string
  /** `null` clears the Area. */
  areaId?: string | null
  /** `null` clears the parent. Month Goals only. */
  parentId?: string | null
}

/** Updates text / Area / parent. Throws for an unknown id, empty text or an invalid parent. */
export function updatePlanItem(id: string, patch: PlanItemPatch, database: DailyDB = db): Promise<void> {
  return database.transaction('rw', database.planItems, async () => {
    const item = await database.planItems.get(id)
    if (!item) throw new Error(`Plan item ${id} not found`)
    const next: PlanItem = { ...item, updatedAt: Date.now() }
    if (patch.text !== undefined) next.text = cleanText(patch.text)
    if (patch.areaId !== undefined) {
      if (patch.areaId === null) delete next.areaId
      else next.areaId = patch.areaId
    }
    if (patch.parentId !== undefined) {
      if (patch.parentId === null) delete next.parentId
      else {
        await assertParent(database, item.level, item.period, patch.parentId)
        next.parentId = patch.parentId
      }
    }
    await database.planItems.put(next)
  })
}

/** Tick / untick / drop / restore. (`carried` is set only by Carry Over.) */
export async function setPlanStatus(
  id: string,
  status: Extract<PlanStatus, 'open' | 'done' | 'dropped'>,
  database: DailyDB = db,
): Promise<void> {
  await database.planItems.update(id, { status, updatedAt: Date.now() })
}

/** Swaps the item with its neighbour inside its own level+period; a no-op at either end. */
export function movePlanItem(id: string, direction: 'up' | 'down', database: DailyDB = db): Promise<void> {
  return database.transaction('rw', database.planItems, async () => {
    const item = await database.planItems.get(id)
    if (!item) return
    const list = (await database.planItems.where('[level+period]').equals([item.level, item.period]).toArray()).sort(
      byOrder,
    )
    const from = list.findIndex((i) => i.id === id)
    const to = direction === 'up' ? from - 1 : from + 1
    if (to < 0 || to >= list.length) return
    ;[list[from], list[to]] = [list[to], list[from]]
    // Re-number 0..n-1 so ties or gaps never leave a swap without effect.
    await Promise.all(
      list.map((it, order) => (it.order === order ? undefined : database.planItems.update(it.id, { order }))),
    )
  })
}

/**
 * Deletes an item and, in the same transaction, keeps the data restorable:
 * clears `parentId` on its child Month Goals and `carriedFromId` on any item
 * that points to it. Unknown id: no-op.
 */
export function deletePlanItem(id: string, database: DailyDB = db): Promise<void> {
  return database.transaction('rw', database.planItems, async () => {
    await database.planItems
      .where('parentId')
      .equals(id)
      .modify((child: PlanItem) => {
        delete child.parentId
      })
    await database.planItems
      .where('carriedFromId')
      .equals(id)
      .modify((copy: PlanItem) => {
        delete copy.carriedFromId
      })
    await database.planItems.delete(id)
  })
}
