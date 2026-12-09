/** Carry Over rules (pure): where an unfinished item goes and what its copy looks like. */
import { addMonths, addWeeks, addYears, yearOf } from './dates'
import type { PeriodLevel } from './summary'

/** Week -> Monday + 7 days; Month -> next month; Year -> next year. */
export function nextPeriod(level: PeriodLevel, period: string): string {
  switch (level) {
    case 'week':
      return addWeeks(period, 1)
    case 'month':
      return addMonths(period, 1)
    case 'year':
      return addYears(period, 1)
  }
}

export interface CarrySource {
  id: string
  level: PeriodLevel
  period: string
  text: string
  areaId?: string
  parentId?: string
}

export interface CarryCopy {
  level: PeriodLevel
  period: string
  text: string
  areaId?: string
  parentId?: string
  carriedFromId: string
}

/**
 * The new `open` item for the next period: same text and Area, `carriedFromId`
 * set. A Month Goal keeps its parent Year Goal only if the next month is in the
 * same year (a parent must be a Year Goal of the Month's own year).
 */
export function carryOverCopy(item: CarrySource): CarryCopy {
  const period = nextPeriod(item.level, item.period)
  const copy: CarryCopy = { level: item.level, period, text: item.text, carriedFromId: item.id }
  if (item.areaId !== undefined) copy.areaId = item.areaId
  if (item.level === 'month' && item.parentId !== undefined && yearOf(period) === yearOf(item.period)) {
    copy.parentId = item.parentId
  }
  return copy
}
