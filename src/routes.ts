/**
 * Hash routes (GitHub Pages has no server rewrites).
 *
 *   #/day/YYYY-MM-DD        the Today tab on that Day: the ONLY way to open a Day.
 *                           A future, malformed or impossible date falls back to today.
 *   #/today                 the Today tab on today (also the empty / unknown hash)
 *   #/week                  Week/Month tab
 *   #/plan[?week=YYYY-MM-DD] Plan tab, optionally on the Week containing that date
 *   #/settings              Settings tab
 *   #/search                Search (opened from the Today header)
 *   #/review/<level>/<period>  Review screen; level week|month|year, period YYYY-MM-DD (a
 *                           Monday) | YYYY-MM | YYYY accordingly
 */
import { isValidDateString, isFutureDate, weekOf } from './domain/dates'

export type TabId = 'today' | 'week' | 'plan' | 'settings'
export type ReviewLevel = 'week' | 'month' | 'year'

export type Route =
  | { name: 'day'; date: string }
  | { name: 'week' }
  | { name: 'plan'; week?: string }
  | { name: 'settings' }
  | { name: 'search' }
  | { name: 'review'; level: ReviewLevel; period: string }

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const YEAR_RE = /^\d{4}$/

function validPeriod(level: string, period: string): boolean {
  if (level === 'week') return isValidDateString(period) && weekOf(period) === period
  if (level === 'month') return MONTH_RE.test(period)
  if (level === 'year') return YEAR_RE.test(period)
  return false
}

/** Pure: `today` is passed in so tests and midnight roll-over stay deterministic. */
export function parseRoute(hash: string, today: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const seg = path.split('/')
  const fallback: Route = { name: 'day', date: today }

  switch (seg[0]) {
    case 'day': {
      if (seg.length !== 2) return fallback
      const date = seg[1]
      return isValidDateString(date) && !isFutureDate(date, today) ? { name: 'day', date } : fallback
    }
    case 'week':
      return { name: 'week' }
    case 'settings':
      return { name: 'settings' }
    case 'search':
      return { name: 'search' }
    case 'plan': {
      const raw = new URLSearchParams(query).get('week')
      return { name: 'plan', week: raw && isValidDateString(raw) ? weekOf(raw) : undefined }
    }
    case 'review': {
      if (seg.length !== 3 || !validPeriod(seg[1], seg[2])) return fallback
      return { name: 'review', level: seg[1] as ReviewLevel, period: seg[2] }
    }
    default:
      return fallback
  }
}

export const dayHref = (date: string) => `#/day/${date}`
export const SEARCH_HREF = '#/search'
export const reviewHref = (level: ReviewLevel, period: string) => `#/review/${level}/${period}`
export const planHref = (week?: string) => (week ? `#/plan?week=${week}` : '#/plan')

export const TAB_HREF: Record<TabId, string> = {
  today: '#/today',
  week: '#/week',
  plan: '#/plan',
  settings: '#/settings',
}

/** The tab highlighted for a route (Search belongs to Today, Review to Week/Month). */
export function tabOf(route: Route): TabId {
  switch (route.name) {
    case 'day':
    case 'search':
      return 'today'
    case 'week':
    case 'review':
      return 'week'
    case 'plan':
      return 'plan'
    case 'settings':
      return 'settings'
  }
}
