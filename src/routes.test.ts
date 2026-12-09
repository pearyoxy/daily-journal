import { describe, expect, it } from 'vitest'
import { dayHref, parseRoute, planHref, reviewHref, SEARCH_HREF, tabOf } from './routes'

const TODAY = '2026-12-09'

describe('parseRoute', () => {
  it('#/day/YYYY-MM-DD opens that Day', () => {
    expect(parseRoute('#/day/2026-12-01', TODAY)).toEqual({ name: 'day', date: '2026-12-01' })
    expect(parseRoute('#/day/2026-12-09', TODAY)).toEqual({ name: 'day', date: TODAY })
  })

  it('falls back to today for a future, impossible or malformed date', () => {
    const today = { name: 'day', date: TODAY }
    expect(parseRoute('#/day/2026-12-10', TODAY)).toEqual(today)
    expect(parseRoute('#/day/2027-01-01', TODAY)).toEqual(today)
    expect(parseRoute('#/day/2026-02-30', TODAY)).toEqual(today)
    expect(parseRoute('#/day/abc', TODAY)).toEqual(today)
    expect(parseRoute('#/day/', TODAY)).toEqual(today)
    expect(parseRoute('#/day', TODAY)).toEqual(today)
    expect(parseRoute('#/day/2026-12-01/extra', TODAY)).toEqual(today)
  })

  it('empty, #/today and unknown hashes open today', () => {
    const today = { name: 'day', date: TODAY }
    expect(parseRoute('', TODAY)).toEqual(today)
    expect(parseRoute('#', TODAY)).toEqual(today)
    expect(parseRoute('#/', TODAY)).toEqual(today)
    expect(parseRoute('#/today', TODAY)).toEqual(today)
    expect(parseRoute('#/nope', TODAY)).toEqual(today)
  })

  it('tab routes', () => {
    expect(parseRoute('#/week', TODAY)).toEqual({ name: 'week' })
    expect(parseRoute('#/settings', TODAY)).toEqual({ name: 'settings' })
    expect(parseRoute('#/plan', TODAY)).toEqual({ name: 'plan', week: undefined })
    expect(parseRoute('#/search', TODAY)).toEqual({ name: 'search' })
  })

  it('#/plan?week= carries the Monday of that Week, future allowed; a bad value is ignored', () => {
    expect(parseRoute('#/plan?week=2026-12-28', TODAY)).toEqual({ name: 'plan', week: '2026-12-28' })
    expect(parseRoute('#/plan?week=2027-01-03', TODAY)).toEqual({ name: 'plan', week: '2026-12-28' })
    expect(parseRoute('#/plan?week=2027-03-01', TODAY)).toEqual({ name: 'plan', week: '2027-03-01' })
    expect(parseRoute('#/plan?week=abc', TODAY)).toEqual({ name: 'plan', week: undefined })
    expect(parseRoute('#/plan?week=2026-02-30', TODAY)).toEqual({ name: 'plan', week: undefined })
  })

  it('#/review/<level>/<period>', () => {
    expect(parseRoute('#/review/week/2026-12-28', TODAY)).toEqual({ name: 'review', level: 'week', period: '2026-12-28' })
    expect(parseRoute('#/review/month/2026-12', TODAY)).toEqual({ name: 'review', level: 'month', period: '2026-12' })
    expect(parseRoute('#/review/year/2026', TODAY)).toEqual({ name: 'review', level: 'year', period: '2026' })
  })

  it('a review route whose level and period disagree opens today', () => {
    const today = { name: 'day', date: TODAY }
    expect(parseRoute('#/review/week/2026-12-29', TODAY)).toEqual(today) // not a Monday
    expect(parseRoute('#/review/month/2026-13', TODAY)).toEqual(today)
    expect(parseRoute('#/review/year/26', TODAY)).toEqual(today)
    expect(parseRoute('#/review/day/2026-12-09', TODAY)).toEqual(today)
    expect(parseRoute('#/review/month', TODAY)).toEqual(today)
  })
})

describe('hrefs', () => {
  it('build the routes parseRoute understands', () => {
    expect(dayHref('2026-12-01')).toBe('#/day/2026-12-01')
    expect(SEARCH_HREF).toBe('#/search')
    expect(reviewHref('month', '2026-12')).toBe('#/review/month/2026-12')
    expect(planHref('2026-12-28')).toBe('#/plan?week=2026-12-28')
    expect(planHref()).toBe('#/plan')
  })
})

describe('tabOf', () => {
  it('maps routes to the highlighted tab', () => {
    expect(tabOf({ name: 'day', date: TODAY })).toBe('today')
    expect(tabOf({ name: 'search' })).toBe('today')
    expect(tabOf({ name: 'week' })).toBe('week')
    expect(tabOf({ name: 'review', level: 'week', period: '2026-12-28' })).toBe('week')
    expect(tabOf({ name: 'plan' })).toBe('plan')
    expect(tabOf({ name: 'settings' })).toBe('settings')
  })
})
