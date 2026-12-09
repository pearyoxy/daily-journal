/**
 * Backup file: serialisation and full validation (pure, no Dexie/React).
 *
 * A Backup is all of the owner's data in one JSON file. Restore replaces all
 * data with it, so `parseBackup` is the ONLY gate between an untrusted file and
 * the database:
 * - size sanity first (text longer than MAX_BACKUP_BYTES is not even parsed);
 * - JSON.parse errors (including stack overflows on deep nesting) are caught;
 * - every field of every record is type-, enum- and range-checked, and every
 *   rule of the plan's "Backup validation" list is enforced;
 * - records are REBUILT from their known fields only. Unknown fields on records
 *   and at the root are stripped (never stored), which also means `__proto__` /
 *   `constructor` keys never reach a result object or the database. Stripping
 *   (not rejecting) keeps an otherwise valid Backup restorable if a row ever
 *   carried a stray field;
 * - `meta` is the exception: the plan requires it to have ONLY the three Backup
 *   fields, so any extra key (including `__proto__`) rejects the file.
 *
 * Shape: { app: "daily-journal", schemaVersion: 1, exportedAt, notes, moods,
 * areas, planItems, reviews, meta }. `exportedAt` is epoch ms (the unit of
 * meta.lastBackupAt, which Restore sets to it). `meta` holds only uiLanguage,
 * firstUseAt and onboardingDone; persisted / persistRequested / lastBackupAt /
 * the row id describe this device, not the data, and are never exported.
 */
import type { AreaKey, DayMood, LifeArea, Meta, Mood, Note, PlanItem, PlanLevel, PlanStatus, Review } from '../db/schema'
import { LANGS, type Lang } from '../i18n/lang'
import { isValidDateString, todayLocal, weekOf } from './dates'

export const BACKUP_APP = 'daily-journal'
export const BACKUP_SCHEMA_VERSION = 1
export const BACKUP_MIME = 'application/json'
/**
 * Files larger than this are refused before they are read. Sized so a genuine
 * Backup is never refused: a heavy decade of Thai Notes (UTF-8, 3 bytes per
 * character) stays well under it, while a photo or video picked by mistake is
 * caught before it is loaded into memory.
 */
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024

export type BackupMeta = Pick<Meta, 'uiLanguage' | 'firstUseAt' | 'onboardingDone'>

export interface BackupData {
  notes: Note[]
  moods: DayMood[]
  areas: LifeArea[]
  planItems: PlanItem[]
  reviews: Review[]
}

export interface Backup extends BackupData {
  app: typeof BACKUP_APP
  schemaVersion: typeof BACKUP_SCHEMA_VERSION
  exportedAt: number
  meta: BackupMeta
}

/** What a Backup is made from: every table, and the meta row (only three of its fields are kept). */
export interface BackupSource extends BackupData {
  meta: BackupMeta
}

export function createBackup(data: BackupSource, exportedAt: number): Backup {
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    notes: data.notes,
    moods: data.moods,
    areas: data.areas,
    planItems: data.planItems,
    reviews: data.reviews,
    meta: { uiLanguage: data.meta.uiLanguage, firstUseAt: data.meta.firstUseAt, onboardingDone: data.meta.onboardingDone },
  }
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 1)
}

/** `daily-journal-backup-YYYY-MM-DD.json`, with the local date (never toISOString). */
export function backupFileName(at: Date): string {
  return `${BACKUP_APP}-backup-${todayLocal(at)}.json`
}

/**
 * tooLarge: over MAX_BACKUP_BYTES; notJson: not parseable; notBackup: root not
 * an object or `app` is not ours; unsupportedVersion: schemaVersion is not 1;
 * invalid: anything else malformed.
 */
export type BackupErrorCode = 'tooLarge' | 'notJson' | 'notBackup' | 'unsupportedVersion' | 'invalid'

/** `detail` is for tests and debugging only; the UI shows a message per `code`. */
export type ParseBackupResult = { ok: true; backup: Backup } | { ok: false; code: BackupErrorCode; detail: string }

type Obj = Record<string, unknown>

const LEVELS: readonly PlanLevel[] = ['year', 'month', 'week']
const STATUSES: readonly PlanStatus[] = ['open', 'done', 'carried', 'dropped']
const AREA_KEYS: readonly AreaKey[] = ['work', 'health', 'relationships', 'money', 'learning']
const MOODS: readonly Mood[] = [1, 2, 3, 4, 5]
const META_KEYS: readonly (keyof BackupMeta)[] = ['uiLanguage', 'firstUseAt', 'onboardingDone']
const YEAR_RE = /^\d{4}$/
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DAY_MS = 86_400_000
/** The largest epoch ms a JS Date can hold; beyond it, date formatting throws. */
const MAX_DATE_MS = 8.64e15

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const oneOf = <T>(values: readonly T[], v: unknown): v is T => (values as readonly unknown[]).includes(v)
/** Epoch ms that forms a valid Date (so it can always be formatted). */
const isTimestamp = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= MAX_DATE_MS
/** A timestamp shown as "when" (exportedAt, firstUseAt): also not later than now + 1 day (clock skew). */
const isPastTimestamp = (v: unknown, now: number): v is number => isTimestamp(v) && v <= now + DAY_MS
const isDay = (v: unknown): v is string => typeof v === 'string' && isValidDateString(v)

/** Period format per level: 'YYYY' | 'YYYY-MM' | the Monday 'YYYY-MM-DD' of a Week. */
export function isPeriodOf(level: PlanLevel, period: unknown): period is string {
  if (typeof period !== 'string') return false
  if (level === 'year') return YEAR_RE.test(period)
  if (level === 'month') return MONTH_RE.test(period)
  return isValidDateString(period) && weekOf(period) === period
}

class Invalid extends Error {}

function fail(detail: string): never {
  throw new Invalid(detail)
}

function readNote(v: unknown, i: number): Note {
  const at = `notes[${i}]`
  if (!isObj(v)) fail(`${at} is not an object`)
  if (!isId(v.id)) fail(`${at}.id`)
  if (!isDay(v.date)) fail(`${at}.date`)
  if (!isText(v.text)) fail(`${at}.text`)
  if (typeof v.starred !== 'boolean') fail(`${at}.starred`)
  if (!isTimestamp(v.createdAt)) fail(`${at}.createdAt`)
  if (!isTimestamp(v.updatedAt)) fail(`${at}.updatedAt`)
  return { id: v.id, date: v.date, text: v.text, starred: v.starred, createdAt: v.createdAt, updatedAt: v.updatedAt }
}

function readMood(v: unknown, i: number): DayMood {
  const at = `moods[${i}]`
  if (!isObj(v)) fail(`${at} is not an object`)
  if (!isDay(v.date)) fail(`${at}.date`)
  if (!oneOf(MOODS, v.mood)) fail(`${at}.mood`)
  if (!isTimestamp(v.updatedAt)) fail(`${at}.updatedAt`)
  return { date: v.date, mood: v.mood, updatedAt: v.updatedAt }
}

function readArea(v: unknown, i: number): LifeArea {
  const at = `areas[${i}]`
  if (!isObj(v)) fail(`${at} is not an object`)
  if (!isId(v.id)) fail(`${at}.id`)
  if (v.defaultKey !== undefined && !oneOf(AREA_KEYS, v.defaultKey)) fail(`${at}.defaultKey`)
  if (v.name !== undefined && typeof v.name !== 'string') fail(`${at}.name`)
  if (typeof v.emoji !== 'string') fail(`${at}.emoji`)
  if (typeof v.hidden !== 'boolean') fail(`${at}.hidden`)
  if (!Number.isFinite(v.order)) fail(`${at}.order`)
  const area: LifeArea = { id: v.id, emoji: v.emoji, hidden: v.hidden, order: v.order as number }
  if (v.defaultKey !== undefined) area.defaultKey = v.defaultKey
  if (v.name !== undefined) area.name = v.name as string
  return area
}

/** Field and period checks only; references are checked once every table is read. */
function readPlanItem(v: unknown, i: number): PlanItem {
  const at = `planItems[${i}]`
  if (!isObj(v)) fail(`${at} is not an object`)
  if (!isId(v.id)) fail(`${at}.id`)
  if (!oneOf(LEVELS, v.level)) fail(`${at}.level`)
  if (!isPeriodOf(v.level, v.period)) fail(`${at}.period does not fit level ${v.level}`)
  if (!isText(v.text)) fail(`${at}.text`)
  if (v.areaId !== undefined && !isId(v.areaId)) fail(`${at}.areaId`)
  if (v.parentId !== undefined && !isId(v.parentId)) fail(`${at}.parentId`)
  if (!oneOf(STATUSES, v.status)) fail(`${at}.status`)
  if (v.carriedFromId !== undefined && !isId(v.carriedFromId)) fail(`${at}.carriedFromId`)
  if (!Number.isFinite(v.order)) fail(`${at}.order`)
  if (!isTimestamp(v.createdAt)) fail(`${at}.createdAt`)
  if (!isTimestamp(v.updatedAt)) fail(`${at}.updatedAt`)
  const item: PlanItem = {
    id: v.id,
    level: v.level,
    period: v.period as string,
    text: v.text,
    status: v.status,
    order: v.order as number,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  }
  if (v.areaId !== undefined) item.areaId = v.areaId as string
  if (v.parentId !== undefined) item.parentId = v.parentId as string
  if (v.carriedFromId !== undefined) item.carriedFromId = v.carriedFromId as string
  return item
}

function readReview(v: unknown, i: number): Review {
  const at = `reviews[${i}]`
  if (!isObj(v)) fail(`${at} is not an object`)
  if (!oneOf(LEVELS, v.level)) fail(`${at}.level`)
  if (!isPeriodOf(v.level, v.period)) fail(`${at}.period does not fit level ${v.level}`)
  if (v.id !== `${v.level}:${v.period}`) fail(`${at}.id is not level:period`)
  for (const k of ['best', 'missed', 'focus'] as const) if (typeof v[k] !== 'string') fail(`${at}.${k}`)
  if (!isTimestamp(v.updatedAt)) fail(`${at}.updatedAt`)
  return {
    id: v.id as string,
    level: v.level,
    period: v.period as string,
    best: v.best as string,
    missed: v.missed as string,
    focus: v.focus as string,
    updatedAt: v.updatedAt,
  }
}

function readMeta(v: unknown, now: number): BackupMeta {
  if (!isObj(v)) fail('meta is not an object')
  const keys = Object.keys(v)
  if (keys.length !== META_KEYS.length || !keys.every((k) => oneOf(META_KEYS, k))) {
    fail(`meta must have exactly ${META_KEYS.join(', ')}; has ${keys.join(', ')}`)
  }
  if (!oneOf<Lang>(LANGS, v.uiLanguage)) fail('meta.uiLanguage')
  if (!isPastTimestamp(v.firstUseAt, now)) fail('meta.firstUseAt')
  if (typeof v.onboardingDone !== 'boolean') fail('meta.onboardingDone')
  return { uiLanguage: v.uiLanguage, firstUseAt: v.firstUseAt, onboardingDone: v.onboardingDone }
}

function readArray<T>(v: unknown, name: string, read: (item: unknown, i: number) => T): T[] {
  if (!Array.isArray(v)) fail(`${name} is not an array`)
  return v.map(read)
}

function requireUnique(keys: string[], what: string): Set<string> {
  const seen = new Set<string>()
  for (const k of keys) {
    if (seen.has(k)) fail(`duplicate ${what} ${k}`)
    seen.add(k)
  }
  return seen
}

/** Cross-record rules: Area / parent / carried-from references and the parent's level and year. */
function checkPlanReferences(items: PlanItem[], areaIds: Set<string>): void {
  const byId = new Map(items.map((p) => [p.id, p]))
  items.forEach((p, i) => {
    const at = `planItems[${i}]`
    if (p.areaId !== undefined && !areaIds.has(p.areaId)) fail(`${at}.areaId refers to no Area`)
    if (p.carriedFromId !== undefined && !byId.has(p.carriedFromId)) fail(`${at}.carriedFromId refers to no item`)
    if (p.parentId !== undefined) {
      if (p.level !== 'month') fail(`${at}.parentId on a ${p.level} item`)
      const parent = byId.get(p.parentId)
      if (!parent) fail(`${at}.parentId refers to no item`)
      if (parent.level !== 'year') fail(`${at}.parentId is not a Year Goal`)
      if (parent.period !== p.period.slice(0, 4)) fail(`${at}.parentId is a Year Goal of another year`)
    }
  })
}

/**
 * Parses and fully validates a Backup file's text (see the file comment).
 * `now` bounds `exportedAt` and `meta.firstUseAt` (at most one day ahead).
 * Total: never throws; every failure is a `{ ok: false }` result.
 */
export function parseBackup(text: string, now: number = Date.now()): ParseBackupResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, code: 'tooLarge', detail: `${text.length} characters` }
  let root: unknown
  try {
    root = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  } catch {
    return { ok: false, code: 'notJson', detail: 'not JSON' }
  }
  if (!isObj(root)) return { ok: false, code: 'notBackup', detail: 'root is not an object' }
  if (root.app !== BACKUP_APP) return { ok: false, code: 'notBackup', detail: 'app' }
  if (root.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    // Never coerce an untrusted value to a string: String({"toString": 1}) throws.
    const v = root.schemaVersion
    return { ok: false, code: 'unsupportedVersion', detail: `schemaVersion ${typeof v === 'number' ? v : typeof v}` }
  }

  try {
    if (!isPastTimestamp(root.exportedAt, now)) fail('exportedAt')
    const notes = readArray(root.notes, 'notes', readNote)
    const moods = readArray(root.moods, 'moods', readMood)
    const areas = readArray(root.areas, 'areas', readArea)
    const planItems = readArray(root.planItems, 'planItems', readPlanItem)
    const reviews = readArray(root.reviews, 'reviews', readReview)
    const meta = readMeta(root.meta, now)

    requireUnique(notes.map((n) => n.id), 'Note id')
    requireUnique(moods.map((m) => m.date), 'DayMood date')
    const areaIds = requireUnique(areas.map((a) => a.id), 'LifeArea id')
    requireUnique(planItems.map((p) => p.id), 'PlanItem id')
    requireUnique(reviews.map((r) => r.id), 'Review id')
    checkPlanReferences(planItems, areaIds)

    return {
      ok: true,
      backup: {
        app: BACKUP_APP,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: root.exportedAt,
        notes,
        moods,
        areas,
        planItems,
        reviews,
        meta,
      },
    }
  } catch (e) {
    // Total at the boundary: an unexpected error is still a rejected file, never a crash.
    return { ok: false, code: 'invalid', detail: e instanceof Invalid ? e.message : `unexpected ${e instanceof Error ? e.name : typeof e}` }
  }
}
