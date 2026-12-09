import Dexie, { type EntityTable } from 'dexie'
import type { Lang } from '../i18n/lang'

export type Mood = 1 | 2 | 3 | 4 | 5
export type PlanLevel = 'year' | 'month' | 'week'
export type PlanStatus = 'open' | 'done' | 'carried' | 'dropped'
export type AreaKey = 'work' | 'health' | 'relationships' | 'money' | 'learning'

export interface Note {
  id: string
  /** Local calendar date, YYYY-MM-DD. Never shifted by timezone conversion. */
  date: string
  /** Stored trimmed; never empty. */
  text: string
  starred: boolean
  createdAt: number
  updatedAt: number
}

export interface DayMood {
  /** Primary key: local calendar date, YYYY-MM-DD. */
  date: string
  mood: Mood
  updatedAt: number
}

export interface LifeArea {
  id: string
  /** Set for the five seeded Areas; the display name is `name` if set, else the i18n string for this key. */
  defaultKey?: AreaKey
  name?: string
  emoji: string
  hidden: boolean
  order: number
}

export interface PlanItem {
  id: string
  level: PlanLevel
  /** 'YYYY' (year) | 'YYYY-MM' (month) | 'YYYY-MM-DD' = the Monday of the Week (week). */
  period: string
  text: string
  areaId?: string
  /** Only on month items, pointing at a year item. */
  parentId?: string
  status: PlanStatus
  carriedFromId?: string
  /** Scoped per level + period. */
  order: number
  createdAt: number
  updatedAt: number
}

export interface Review {
  /** `<level>:<period>` */
  id: string
  level: PlanLevel
  period: string
  best: string
  missed: string
  focus: string
  updatedAt: number
}

/** Single-row table; the row's id is always META_ID. */
export interface Meta {
  id: typeof META_ID
  uiLanguage: Lang
  firstUseAt: number
  onboardingDone: boolean
  lastBackupAt?: number
  persisted: boolean
  /** True once the one-time navigator.storage.persist() request has been made. */
  persistRequested: boolean
}

export const META_ID = 'meta' as const

/** IndexedDB database name. The github.io origin is shared with other Pages sites. */
export const DB_NAME = 'daily-journal'

export class DailyDB extends Dexie {
  notes!: EntityTable<Note, 'id'>
  moods!: EntityTable<DayMood, 'date'>
  areas!: EntityTable<LifeArea, 'id'>
  planItems!: EntityTable<PlanItem, 'id'>
  reviews!: EntityTable<Review, 'id'>
  meta!: EntityTable<Meta, 'id'>

  constructor(name: string = DB_NAME) {
    // `cache: 'disabled'`: Dexie 4's live-query cache can serve a stale result after `update()` inside
    // a transaction (confirmed in real Chromium). This app's data is small, so every live query re-reads.
    super(name, { cache: 'disabled' })
    // Schema v1. These indexes are fixed; later tasks must not change them.
    this.version(1).stores({
      notes: 'id, date, starred, createdAt',
      moods: 'date',
      areas: 'id, order',
      planItems: 'id, [level+period], parentId, carriedFromId, areaId',
      reviews: 'id',
      meta: 'id',
    })
  }
}

export const db = new DailyDB()

/** Default Life Areas in seeding order. */
export const DEFAULT_AREAS: ReadonlyArray<{ defaultKey: AreaKey; emoji: string }> = [
  { defaultKey: 'work', emoji: '💼' },
  { defaultKey: 'health', emoji: '💪' },
  { defaultKey: 'relationships', emoji: '❤️' },
  { defaultKey: 'money', emoji: '💰' },
  { defaultKey: 'learning', emoji: '📚' },
]

/**
 * First-launch seeding: inserts the default Life Areas and the meta row
 * (firstUseAt = now, Thai UI, onboarding pending) in one transaction. The meta
 * row's existence is the "already seeded" marker, so this is idempotent across
 * reloads and safe to call concurrently. Returns true only for the call that
 * did the seeding.
 */
export async function seedIfFirstLaunch(database: DailyDB, now: () => number = Date.now): Promise<boolean> {
  return database.transaction('rw', database.areas, database.meta, async () => {
    if (await database.meta.get(META_ID)) return false
    await database.areas.bulkAdd(
      DEFAULT_AREAS.map((a, order) => ({
        id: crypto.randomUUID(),
        defaultKey: a.defaultKey,
        emoji: a.emoji,
        hidden: false,
        order,
      })),
    )
    await database.meta.add({
      id: META_ID,
      uiLanguage: 'th',
      firstUseAt: now(),
      onboardingDone: false,
      persisted: false,
      persistRequested: false,
    })
    return true
  })
}
