import { describe, expect, it } from 'vitest'
import { carryOverCopy, nextPeriod } from './carryOver'

const item = { id: 'x1', text: 'Learn Thai', areaId: 'a1' }

describe('nextPeriod', () => {
  it('Week -> Monday + 7 days, across a year boundary', () => {
    expect(nextPeriod('week', '2026-12-07')).toBe('2026-12-14')
    expect(nextPeriod('week', '2026-12-28')).toBe('2027-01-04')
    expect(nextPeriod('week', '2024-12-30')).toBe('2025-01-06')
  })
  it('Month -> next month, December -> January of next year', () => {
    expect(nextPeriod('month', '2026-11')).toBe('2026-12')
    expect(nextPeriod('month', '2026-12')).toBe('2027-01')
  })
  it('Year -> next year', () => {
    expect(nextPeriod('year', '2026')).toBe('2027')
  })
})

describe('carryOverCopy', () => {
  it('Week Task: same text and area in the next Week, linked back', () => {
    expect(carryOverCopy({ ...item, level: 'week', period: '2026-12-28' })).toEqual({
      level: 'week',
      period: '2027-01-04',
      text: 'Learn Thai',
      areaId: 'a1',
      carriedFromId: 'x1',
    })
  })
  it('Month Goal keeps its parent when the next month is in the same year', () => {
    const copy = carryOverCopy({ ...item, level: 'month', period: '2026-06', parentId: 'y1' })
    expect(copy.period).toBe('2026-07')
    expect(copy.parentId).toBe('y1')
    expect(copy.carriedFromId).toBe('x1')
  })
  it('Month Goal drops its parent across a year boundary (Dec -> Jan)', () => {
    const copy = carryOverCopy({ ...item, level: 'month', period: '2026-12', parentId: 'y1' })
    expect(copy.period).toBe('2027-01')
    expect('parentId' in copy).toBe(false)
    expect(copy.areaId).toBe('a1')
  })
  it('Year Goal: next year, no parent', () => {
    const copy = carryOverCopy({ id: 'y1', text: 'Get fit', level: 'year', period: '2026' })
    expect(copy).toEqual({ level: 'year', period: '2027', text: 'Get fit', carriedFromId: 'y1' })
  })
})
