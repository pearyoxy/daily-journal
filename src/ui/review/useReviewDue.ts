import { useDueReviews } from './useDueReviews'

/** True when any Review is due (feeds the TabBar badge). */
export function useReviewDue(): boolean {
  return useDueReviews().length > 0
}
