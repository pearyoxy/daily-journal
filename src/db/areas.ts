import { useLiveQuery } from 'dexie-react-hooks'
import type { TFunction } from '../i18n'
import { db, type DailyDB, type LifeArea } from './schema'

/**
 * Life Area repository. Every function takes an optional `database` (default:
 * the app singleton). A hidden Area keeps showing on existing PlanItems but is
 * not offered for new ones (UI rule: offer `!hidden` plus the item's current Area).
 */

const DEFAULT_EMOJI = '🏷️'

function cleanName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Area name cannot be empty')
  return trimmed
}

function byOrder(a: LifeArea, b: LifeArea): number {
  return a.order - b.order
}

/** All Areas (hidden included), in display order. */
export async function listAreas(database: DailyDB = db): Promise<LifeArea[]> {
  return (await database.areas.orderBy('order').toArray()).sort(byOrder)
}

/** Live version of `listAreas`: `undefined` until the first read resolves. */
export function useAreas(): LifeArea[] | undefined {
  return useLiveQuery(() => listAreas(), [])
}

/** `name` if set, else the i18n string for `defaultKey`, else ''. */
export function areaDisplayName(area: LifeArea, t: TFunction): string {
  if (area.name) return area.name
  return area.defaultKey ? t(`area.${area.defaultKey}`) : ''
}

/** Adds a visible Area at the end. Throws on an empty name. */
export function addArea(input: { name: string; emoji?: string }, database: DailyDB = db): Promise<LifeArea> {
  return database.transaction('rw', database.areas, async () => {
    const name = cleanName(input.name)
    const all = await database.areas.toArray()
    const area: LifeArea = {
      id: crypto.randomUUID(),
      name,
      emoji: input.emoji?.trim() || DEFAULT_EMOJI,
      hidden: false,
      order: all.reduce((max, a) => Math.max(max, a.order), -1) + 1,
    }
    await database.areas.add(area)
    return area
  })
}

/** Sets `name` (overriding the default label). Throws on an empty name. */
export async function renameArea(id: string, name: string, database: DailyDB = db): Promise<void> {
  await database.areas.update(id, { name: cleanName(name) })
}

export async function setAreaHidden(id: string, hidden: boolean, database: DailyDB = db): Promise<void> {
  await database.areas.update(id, { hidden })
}

/** Swaps with the neighbour; a no-op at either end. */
export function moveArea(id: string, direction: 'up' | 'down', database: DailyDB = db): Promise<void> {
  return database.transaction('rw', database.areas, async () => {
    const list = (await database.areas.toArray()).sort(byOrder)
    const from = list.findIndex((a) => a.id === id)
    if (from < 0) return
    const to = direction === 'up' ? from - 1 : from + 1
    if (to < 0 || to >= list.length) return
    ;[list[from], list[to]] = [list[to], list[from]]
    await Promise.all(
      list.map((a, order) => (a.order === order ? undefined : database.areas.update(a.id, { order }))),
    )
  })
}

/** True if any PlanItem of any status references the Area. */
export async function isAreaUsed(id: string, database: DailyDB = db): Promise<boolean> {
  return (await database.planItems.where('areaId').equals(id).count()) > 0
}

/** Deletes the Area only if unused (checked in the same transaction). Returns whether it was deleted. */
export function deleteAreaIfUnused(id: string, database: DailyDB = db): Promise<boolean> {
  return database.transaction('rw', database.areas, database.planItems, async () => {
    if (await isAreaUsed(id, database)) return false
    await database.areas.delete(id)
    return true
  })
}
