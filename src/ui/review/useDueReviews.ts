import { useMemo } from 'react'
import { useMeta } from '../../db/meta'
import { useAnsweredReviewIds } from '../../db/reviews'
import { todayLocal } from '../../domain/dates'
import { dueReviews, type ReviewRef } from '../../domain/reviewDue'
import { useCurrentDay } from '../useCurrentDay'

/** Every due Review, oldest first; empty until meta and Reviews have loaded. */
export function useDueReviews(): ReviewRef[] {
  const meta = useMeta()
  const answered = useAnsweredReviewIds()
  const [today] = useCurrentDay()
  const firstUseAt = meta?.firstUseAt
  return useMemo(() => {
    if (firstUseAt === undefined || !answered) return []
    return dueReviews({ today, firstUseDate: todayLocal(new Date(firstUseAt)), answered })
  }, [today, firstUseAt, answered])
}

/** The oldest due Review (the banner's target), if any. */
export function useOldestDueReview(): ReviewRef | undefined {
  return useDueReviews()[0]
}
