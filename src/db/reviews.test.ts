import { beforeEach, describe, expect, it } from 'vitest'
import { freshDb } from '../test/db'
import { answeredReviewIds, getReview, saveReview } from './reviews'
import type { DailyDB } from './schema'

let database: DailyDB
beforeEach(() => {
  database = freshDb()
})

describe('reviews repository', () => {
  it('saves under id "<level>:<period>" and reads back', async () => {
    await saveReview('week', '2026-12-07', { best: 'a', missed: 'b', focus: 'c' }, 123, database)
    expect(await getReview('week', '2026-12-07', database)).toEqual({
      id: 'week:2026-12-07',
      level: 'week',
      period: '2026-12-07',
      best: 'a',
      missed: 'b',
      focus: 'c',
      updatedAt: 123,
    })
  })

  it('overwrites the same Review and allows all-empty answers', async () => {
    await saveReview('month', '2026-12', { best: 'x', missed: '', focus: '' }, 1, database)
    await saveReview('month', '2026-12', { best: '', missed: '', focus: '' }, 2, database)
    expect(await database.reviews.count()).toBe(1)
    expect((await getReview('month', '2026-12', database))!.updatedAt).toBe(2)
  })

  it('a missing Review is undefined', async () => {
    expect(await getReview('year', '2026', database)).toBeUndefined()
  })

  it('answeredReviewIds lists only Reviews with a non-empty answer', async () => {
    await saveReview('week', '2026-12-07', { best: '', missed: '  ', focus: '' }, 1, database)
    await saveReview('week', '2026-12-14', { best: '', missed: '', focus: 'go' }, 1, database)
    expect([...(await answeredReviewIds(database))]).toEqual(['week:2026-12-14'])
  })
})
