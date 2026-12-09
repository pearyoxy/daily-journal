import { renderHook, waitFor } from '@testing-library/react'
import { liveQuery } from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { seedDb } from '../test/db'
import { addNote, toggleNoteStar, useDayNotes } from './notes'
import { addPlanItem, movePlanItem, setPlanStatus, usePlanItems } from './plan'
import { db } from './schema'

/**
 * Regression: with Dexie's live-query cache on, `update()` inside an explicit `rw` transaction on a
 * row added while no subscriber was attached left a later subscription with a stale range-query result.
 * Fixed by `cache: 'disabled'` in the DailyDB options.
 */

/** First value a fresh `liveQuery` subscription emits. */
function firstEmission<T>(query: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const sub = liveQuery(query).subscribe({
      next: (v) => {
        sub.unsubscribe()
        resolve(v)
      },
      error: reject,
    })
  })
}

const DAY = '2026-12-08'
const NOW = new Date(2026, 11, 9, 14, 5).getTime()

beforeEach(async () => {
  await seedDb()
})

describe('live queries after update() inside a transaction', () => {
  it('a range query over Notes is not stale after toggleNoteStar on a Note added while unsubscribed', async () => {
    const q = () => db.notes.where('date').equals(DAY).toArray()
    expect(await firstEmission(q)).toEqual([]) // primes the query cache, then unsubscribes
    const note = await addNote(DAY, 'hello', NOW)
    await toggleNoteStar(note.id, NOW + 1)
    const seen = await firstEmission(q)
    expect(seen.map((n) => n.starred)).toEqual([true])
  })

  it('useDayNotes shows the star after toggleNoteStar on a Note added while unsubscribed', async () => {
    const first = renderHook(() => useDayNotes(DAY))
    await waitFor(() => expect(first.result.current).toEqual([]))
    first.unmount()
    const note = await addNote(DAY, 'hello', NOW)
    await toggleNoteStar(note.id, NOW + 1)
    const second = renderHook(() => useDayNotes(DAY))
    await waitFor(() => expect(second.result.current?.map((n) => n.starred)).toEqual([true]))
  })

  it('usePlanItems shows the new order after movePlanItem on items added while unsubscribed', async () => {
    const first = renderHook(() => usePlanItems('week', '2026-12-07'))
    await waitFor(() => expect(first.result.current).toEqual([]))
    first.unmount()
    const a = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'a' })
    await addPlanItem({ level: 'week', period: '2026-12-07', text: 'b' })
    await movePlanItem(a.id, 'down')
    const second = renderHook(() => usePlanItems('week', '2026-12-07'))
    await waitFor(() => expect(second.result.current?.map((i) => i.text)).toEqual(['b', 'a']))
  })

  it('usePlanItems shows a ticked item after setPlanStatus run inside a transaction', async () => {
    const first = renderHook(() => usePlanItems('week', '2026-12-07'))
    await waitFor(() => expect(first.result.current).toEqual([]))
    first.unmount()
    const a = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'a' })
    await db.transaction('rw', db.planItems, () => setPlanStatus(a.id, 'done'))
    const second = renderHook(() => usePlanItems('week', '2026-12-07'))
    await waitFor(() => expect(second.result.current?.map((i) => i.status)).toEqual(['done']))
  })
})
