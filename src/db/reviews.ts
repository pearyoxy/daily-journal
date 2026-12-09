import { useLiveQuery } from 'dexie-react-hooks'
import { hasAnswer, reviewId } from '../domain/reviewDue'
import type { PeriodLevel } from '../domain/summary'
import { db, type DailyDB, type Review } from './schema'

export interface ReviewAnswers {
  best: string
  missed: string
  focus: string
}

export function getReview(level: PeriodLevel, period: string, database: DailyDB = db): Promise<Review | undefined> {
  return database.reviews.get(reviewId(level, period))
}

/** Creates or overwrites the Review of a period. All three answers may be empty. */
export async function saveReview(
  level: PeriodLevel,
  period: string,
  answers: ReviewAnswers,
  now: number = Date.now(),
  database: DailyDB = db,
): Promise<void> {
  await database.reviews.put({
    id: reviewId(level, period),
    level,
    period,
    best: answers.best,
    missed: answers.missed,
    focus: answers.focus,
    updatedAt: now,
  })
}

/** Ids of the Reviews that have at least one non-empty answer. */
export async function answeredReviewIds(database: DailyDB = db): Promise<Set<string>> {
  const all = await database.reviews.toArray()
  return new Set(all.filter(hasAnswer).map((r) => r.id))
}

/** Live set of answered Review ids; `undefined` until the first read resolves. */
export function useAnsweredReviewIds(): Set<string> | undefined {
  return useLiveQuery(() => answeredReviewIds(), [])
}
