import { carryOverCopy } from '../domain/carryOver'
import { addPlanItem, setPlanStatus } from './plan'
import { db, type DailyDB, type PlanItem } from './schema'

/**
 * Carry Over: in ONE transaction, creates the `open` copy in the next period
 * and sets the original's status to `carried`. Returns the copy, or
 * `undefined` (and changes nothing) when the item is missing or not `open`,
 * so a double tap can never create a second copy. If creating the copy throws,
 * the whole transaction rolls back and the original stays `open`.
 */
export function carryOverItem(id: string, database: DailyDB = db): Promise<PlanItem | undefined> {
  return database.transaction('rw', database.planItems, async () => {
    const item = await database.planItems.get(id)
    if (!item || item.status !== 'open') return undefined
    const copy = await addPlanItem(carryOverCopy(item), database)
    await database.planItems.update(id, { status: 'carried', updatedAt: Date.now() })
    return copy
  })
}

/** Drop an unfinished item from a Review. */
export function dropItem(id: string, database: DailyDB = db): Promise<void> {
  return setPlanStatus(id, 'dropped', database)
}
