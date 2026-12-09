/**
 * Test fixtures for Backup validation (imported only by tests, never by the app).
 *
 * `INVALID_CASES` is the single list of malformed / foreign files, one entry per
 * rule of the plan's "Backup validation" list (several per rule), plus invalid
 * JSON. The domain test checks each is rejected with its code; the Settings
 * test feeds each through the real file input and checks data is unchanged.
 */
import type { DayMood, LifeArea, Meta, Note, PlanItem, Review } from '../db/schema'
import { createBackup, MAX_BACKUP_BYTES, serializeBackup, type BackupErrorCode } from './backup'

/** "Now" for parsing the fixture: 2026-12-09 (UTC), just after every fixture timestamp. */
export const FIXTURE_NOW = 1_796_800_000_000
export const FIXTURE_EXPORTED_AT = 1_796_790_000_000
const T = 1_796_700_000_000
const DAY_MS = 86_400_000

export interface FixtureData {
  notes: Note[]
  moods: DayMood[]
  areas: LifeArea[]
  planItems: PlanItem[]
  reviews: Review[]
  meta: Meta
}

/** A fresh deep copy each call. Covers every optional field and every enum value in use. */
export function fixtureData(): FixtureData {
  return {
    notes: [
      { id: 'n1', date: '2026-12-08', text: 'เจอเพื่อนเก่า', starred: true, createdAt: T, updatedAt: T + 5 },
      { id: 'n2', date: '2026-12-08', text: 'line one\nline "two", ไทย', starred: false, createdAt: T + 10, updatedAt: T + 10 },
      { id: 'n3', date: '2024-02-29', text: 'leap day, back-filled', starred: false, createdAt: T + 20, updatedAt: T + 20 },
    ],
    moods: [
      { date: '2026-12-08', mood: 4, updatedAt: T },
      { date: '2026-12-07', mood: 1, updatedAt: T + 1 },
      { date: '2024-02-29', mood: 5, updatedAt: T + 2 },
    ],
    areas: [
      { id: 'a-work', defaultKey: 'work', emoji: '💼', hidden: false, order: 0 },
      { id: 'a-health', defaultKey: 'health', name: 'ออกกำลังกาย', emoji: '💪', hidden: true, order: 1 },
      { id: 'a-art', name: 'งานอดิเรก', emoji: '🎨', hidden: false, order: 2 },
    ],
    planItems: [
      { id: 'y27', level: 'year', period: '2027', text: 'วิ่งมาราธอน', areaId: 'a-health', status: 'open', order: 0, createdAt: T, updatedAt: T },
      { id: 'y26', level: 'year', period: '2026', text: 'Read 12 books', status: 'carried', order: 0, createdAt: T, updatedAt: T + 1 },
      { id: 'y27c', level: 'year', period: '2027', text: 'Read 12 books', status: 'open', carriedFromId: 'y26', order: 1, createdAt: T + 2, updatedAt: T + 2 },
      { id: 'm1', level: 'month', period: '2027-01', text: 'วิ่ง 50 กม.', areaId: 'a-health', parentId: 'y27', status: 'done', order: 0, createdAt: T, updatedAt: T + 3 },
      { id: 'm2', level: 'month', period: '2027-01', text: 'No parent', status: 'dropped', order: 1, createdAt: T, updatedAt: T },
      { id: 'w1', level: 'week', period: '2026-12-28', text: 'Week task', areaId: 'a-art', status: 'open', order: 0, createdAt: T, updatedAt: T },
    ],
    reviews: [
      { id: 'week:2026-12-07', level: 'week', period: '2026-12-07', best: 'ดีมาก', missed: '', focus: 'sleep', updatedAt: T },
      { id: 'month:2026-11', level: 'month', period: '2026-11', best: '', missed: '', focus: '', updatedAt: T },
      { id: 'year:2026', level: 'year', period: '2026', best: 'a', missed: 'b', focus: 'c', updatedAt: T },
    ],
    meta: {
      id: 'meta',
      uiLanguage: 'en',
      firstUseAt: 1_790_000_000_000,
      onboardingDone: true,
      lastBackupAt: 1_795_000_000_000,
      persisted: true,
      persistRequested: true,
    },
  }
}

/** The fixture as Backup file text (as the app writes it). */
export function validBackupText(): string {
  return serializeBackup(createBackup(fixtureData(), FIXTURE_EXPORTED_AT))
}

// Mutations work on the parsed JSON, which is loosely typed on purpose.
type BackupJson = Record<string, any>

export interface InvalidCase {
  /** Which rule of the plan's validation list it breaks. */
  rule: string
  label: string
  code: BackupErrorCode
  text: () => string
}

function mutate(fn: (f: BackupJson) => void): () => string {
  return () => {
    const f = JSON.parse(validBackupText()) as BackupJson
    fn(f)
    return JSON.stringify(f)
  }
}

const item = (f: BackupJson, id: string) => (f.planItems as BackupJson[]).find((p) => p.id === id)!

const RULES = {
  app: 'app === "daily-journal" and schemaVersion === 1',
  types: 'field types per the data model',
  unique: 'unique ids per table and unique DayMood.date',
  dates: 'real YYYY-MM-DD dates; Moods are integers 1–5',
  period: 'level/period formats agree (a week period is a Monday)',
  parent: 'parentId only on month items, pointing to a year item of the same year',
  refs: 'every areaId, parentId and carriedFromId refers to an existing record',
  reviewId: "Review id === level + ':' + period",
  status: 'statuses in the enum; Note and PlanItem text non-empty after trim',
  meta: 'meta has only the three Backup fields, with the right types',
  json: 'invalid JSON / not a Backup at all',
  size: 'size sanity',
} as const

export const INVALID_CASES: InvalidCase[] = [
  // --- invalid JSON, not a Backup, size
  { rule: RULES.json, label: 'invalid JSON (truncated)', code: 'notJson', text: () => validBackupText().slice(0, 200) },
  { rule: RULES.json, label: 'an empty file', code: 'notJson', text: () => '' },
  { rule: RULES.json, label: 'plain text', code: 'notJson', text: () => 'hello' },
  { rule: RULES.json, label: 'a JSON array root', code: 'notBackup', text: () => '[]' },
  { rule: RULES.json, label: 'a JSON null root', code: 'notBackup', text: () => 'null' },
  { rule: RULES.size, label: 'text longer than the size limit', code: 'tooLarge', text: () => ' '.repeat(MAX_BACKUP_BYTES + 1) },

  // --- app / schemaVersion
  { rule: RULES.app, label: 'another app (monthly-ledger)', code: 'notBackup', text: mutate((f) => void (f.app = 'monthly-ledger')) },
  { rule: RULES.app, label: 'app missing', code: 'notBackup', text: mutate((f) => void delete f.app) },
  { rule: RULES.app, label: 'schemaVersion 2', code: 'unsupportedVersion', text: mutate((f) => void (f.schemaVersion = 2)) },
  { rule: RULES.app, label: 'schemaVersion "1" (a string)', code: 'unsupportedVersion', text: mutate((f) => void (f.schemaVersion = '1')) },
  {
    rule: RULES.app,
    label: 'schemaVersion an object whose toString is not callable (String() would throw)',
    code: 'unsupportedVersion',
    text: mutate((f) => void (f.schemaVersion = { toString: 1, valueOf: 1 })),
  },
  { rule: RULES.app, label: 'app an object posing as a string', code: 'notBackup', text: mutate((f) => void (f.app = { toString: 'daily-journal' })) },

  // --- field types
  { rule: RULES.types, label: 'notes is not an array', code: 'invalid', text: mutate((f) => void (f.notes = {})) },
  { rule: RULES.types, label: 'reviews missing', code: 'invalid', text: mutate((f) => void delete f.reviews) },
  { rule: RULES.types, label: 'a Note that is not an object', code: 'invalid', text: mutate((f) => void (f.notes[0] = 'n1')) },
  { rule: RULES.types, label: 'Note id is a number', code: 'invalid', text: mutate((f) => void (f.notes[0].id = 7)) },
  { rule: RULES.types, label: 'Note id is empty', code: 'invalid', text: mutate((f) => void (f.notes[0].id = '')) },
  { rule: RULES.types, label: 'Note starred is not a boolean', code: 'invalid', text: mutate((f) => void (f.notes[0].starred = 'true')) },
  { rule: RULES.types, label: 'Note createdAt is a date string', code: 'invalid', text: mutate((f) => void (f.notes[0].createdAt = '2026-12-08')) },
  { rule: RULES.types, label: 'Note updatedAt missing', code: 'invalid', text: mutate((f) => void delete f.notes[1].updatedAt) },
  { rule: RULES.types, label: 'Note createdAt beyond the valid Date range', code: 'invalid', text: mutate((f) => void (f.notes[0].createdAt = Number.MAX_SAFE_INTEGER)) },
  { rule: RULES.types, label: 'DayMood updatedAt is a string', code: 'invalid', text: mutate((f) => void (f.moods[0].updatedAt = 'x')) },
  { rule: RULES.types, label: 'LifeArea emoji is not a string', code: 'invalid', text: mutate((f) => void (f.areas[0].emoji = 1)) },
  { rule: RULES.types, label: 'LifeArea hidden is not a boolean', code: 'invalid', text: mutate((f) => void (f.areas[0].hidden = 0)) },
  { rule: RULES.types, label: 'LifeArea order is a string', code: 'invalid', text: mutate((f) => void (f.areas[0].order = '0')) },
  { rule: RULES.types, label: 'LifeArea name is null', code: 'invalid', text: mutate((f) => void (f.areas[2].name = null)) },
  { rule: RULES.types, label: 'LifeArea defaultKey not in the enum', code: 'invalid', text: mutate((f) => void (f.areas[0].defaultKey = 'family')) },
  { rule: RULES.types, label: 'PlanItem level not in the enum', code: 'invalid', text: mutate((f) => void (item(f, 'w1').level = 'day')) },
  { rule: RULES.types, label: 'PlanItem areaId is a number', code: 'invalid', text: mutate((f) => void (item(f, 'w1').areaId = 5)) },
  { rule: RULES.types, label: 'PlanItem order is missing', code: 'invalid', text: mutate((f) => void delete item(f, 'w1').order) },
  { rule: RULES.types, label: 'Review best is null', code: 'invalid', text: mutate((f) => void (f.reviews[0].best = null)) },
  { rule: RULES.types, label: 'Review level not in the enum', code: 'invalid', text: mutate((f) => void (f.reviews[2].level = 'decade')) },
  { rule: RULES.types, label: 'exportedAt is not a number', code: 'invalid', text: mutate((f) => void (f.exportedAt = '2026-12-09')) },
  { rule: RULES.types, label: 'exportedAt is not a valid Date', code: 'invalid', text: mutate((f) => void (f.exportedAt = Number.MAX_SAFE_INTEGER)) },
  { rule: RULES.types, label: 'exportedAt more than a day in the future', code: 'invalid', text: mutate((f) => void (f.exportedAt = FIXTURE_NOW + DAY_MS + 1)) },

  // --- uniqueness
  { rule: RULES.unique, label: 'duplicate Note id', code: 'invalid', text: mutate((f) => void (f.notes[1].id = 'n1')) },
  { rule: RULES.unique, label: 'duplicate LifeArea id', code: 'invalid', text: mutate((f) => void (f.areas[2].id = 'a-work')) },
  { rule: RULES.unique, label: 'duplicate PlanItem id', code: 'invalid', text: mutate((f) => void (item(f, 'w1').id = 'm2')) },
  { rule: RULES.unique, label: 'duplicate Review id', code: 'invalid', text: mutate((f) => void f.reviews.push({ ...f.reviews[0], best: 'other' })) },
  { rule: RULES.unique, label: 'two Moods on the same Day', code: 'invalid', text: mutate((f) => void (f.moods[1].date = '2026-12-08')) },

  // --- dates and Mood values
  { rule: RULES.dates, label: 'Note date 2026-02-30', code: 'invalid', text: mutate((f) => void (f.notes[0].date = '2026-02-30')) },
  { rule: RULES.dates, label: 'Note date without padding', code: 'invalid', text: mutate((f) => void (f.notes[0].date = '2026-12-8')) },
  { rule: RULES.dates, label: 'Note date with a time', code: 'invalid', text: mutate((f) => void (f.notes[0].date = '2026-12-08T00:00:00Z')) },
  { rule: RULES.dates, label: 'DayMood date month 13', code: 'invalid', text: mutate((f) => void (f.moods[0].date = '2026-13-01')) },
  { rule: RULES.dates, label: 'Mood 0', code: 'invalid', text: mutate((f) => void (f.moods[0].mood = 0)) },
  { rule: RULES.dates, label: 'Mood 6', code: 'invalid', text: mutate((f) => void (f.moods[0].mood = 6)) },
  { rule: RULES.dates, label: 'Mood 2.5', code: 'invalid', text: mutate((f) => void (f.moods[0].mood = 2.5)) },
  { rule: RULES.dates, label: 'Mood "3" (a string)', code: 'invalid', text: mutate((f) => void (f.moods[0].mood = '3')) },

  // --- level / period
  { rule: RULES.period, label: 'year item with a month period', code: 'invalid', text: mutate((f) => void (item(f, 'y27').period = '2027-01')) },
  { rule: RULES.period, label: 'month item with month 13', code: 'invalid', text: mutate((f) => void (item(f, 'm2').period = '2027-13')) },
  { rule: RULES.period, label: 'month item with a year period', code: 'invalid', text: mutate((f) => void (item(f, 'm2').period = '2027')) },
  { rule: RULES.period, label: 'week item whose period is a Wednesday', code: 'invalid', text: mutate((f) => void (item(f, 'w1').period = '2026-12-30')) },
  { rule: RULES.period, label: 'week item whose period is not a real date', code: 'invalid', text: mutate((f) => void (item(f, 'w1').period = '2026-02-30')) },
  {
    rule: RULES.period,
    label: 'week Review whose period is a Tuesday (id matching)',
    code: 'invalid',
    text: mutate((f) => void Object.assign(f.reviews[0], { period: '2026-12-08', id: 'week:2026-12-08' })),
  },
  {
    rule: RULES.period,
    label: 'month Review with a year period (id matching)',
    code: 'invalid',
    text: mutate((f) => void Object.assign(f.reviews[1], { period: '2026', id: 'month:2026' })),
  },

  // --- parentId
  { rule: RULES.parent, label: 'parentId on a year item', code: 'invalid', text: mutate((f) => void (item(f, 'y27c').parentId = 'y27')) },
  { rule: RULES.parent, label: 'parentId on a week item', code: 'invalid', text: mutate((f) => void (item(f, 'w1').parentId = 'y27')) },
  { rule: RULES.parent, label: 'Month Goal whose parent is a month item', code: 'invalid', text: mutate((f) => void (item(f, 'm2').parentId = 'm1')) },
  { rule: RULES.parent, label: 'Month Goal whose parent is a Year Goal of another year', code: 'invalid', text: mutate((f) => void (item(f, 'm2').parentId = 'y26')) },

  // --- references
  { rule: RULES.refs, label: 'areaId of a missing Area', code: 'invalid', text: mutate((f) => void (item(f, 'w1').areaId = 'a-gone')) },
  { rule: RULES.refs, label: 'parentId of a missing item', code: 'invalid', text: mutate((f) => void (item(f, 'm1').parentId = 'y-gone')) },
  { rule: RULES.refs, label: 'carriedFromId of a missing item', code: 'invalid', text: mutate((f) => void (item(f, 'y27c').carriedFromId = 'y-gone')) },

  // --- Review id
  { rule: RULES.reviewId, label: 'Review id of another period', code: 'invalid', text: mutate((f) => void (f.reviews[0].id = 'week:2026-12-14')) },
  { rule: RULES.reviewId, label: 'Review id missing', code: 'invalid', text: mutate((f) => void delete f.reviews[0].id) },

  // --- status and text
  { rule: RULES.status, label: 'status not in the enum', code: 'invalid', text: mutate((f) => void (item(f, 'w1').status = 'archived')) },
  { rule: RULES.status, label: 'Note text only spaces', code: 'invalid', text: mutate((f) => void (f.notes[0].text = '   ')) },
  { rule: RULES.status, label: 'Note text empty', code: 'invalid', text: mutate((f) => void (f.notes[0].text = '')) },
  { rule: RULES.status, label: 'Note text not a string', code: 'invalid', text: mutate((f) => void (f.notes[0].text = 42)) },
  { rule: RULES.status, label: 'PlanItem text only whitespace', code: 'invalid', text: mutate((f) => void (item(f, 'm1').text = ' \n\t ')) },

  // --- meta
  { rule: RULES.meta, label: 'meta missing', code: 'invalid', text: mutate((f) => void delete f.meta) },
  { rule: RULES.meta, label: 'meta is an array', code: 'invalid', text: mutate((f) => void (f.meta = [])) },
  { rule: RULES.meta, label: 'meta with an extra field (persisted)', code: 'invalid', text: mutate((f) => void (f.meta.persisted = true)) },
  { rule: RULES.meta, label: 'meta with an extra field (lastBackupAt)', code: 'invalid', text: mutate((f) => void (f.meta.lastBackupAt = 1)) },
  {
    rule: RULES.meta,
    label: 'meta with a "__proto__" key',
    code: 'invalid',
    text: () => validBackupText().replace('"meta": {', '"meta": {"__proto__": {"polluted": true}, '),
  },
  { rule: RULES.meta, label: 'meta without onboardingDone', code: 'invalid', text: mutate((f) => void delete f.meta.onboardingDone) },
  { rule: RULES.meta, label: 'meta uiLanguage "fr"', code: 'invalid', text: mutate((f) => void (f.meta.uiLanguage = 'fr')) },
  { rule: RULES.meta, label: 'meta onboardingDone "yes"', code: 'invalid', text: mutate((f) => void (f.meta.onboardingDone = 'yes')) },
  { rule: RULES.meta, label: 'meta firstUseAt a string', code: 'invalid', text: mutate((f) => void (f.meta.firstUseAt = '2026-09-22')) },
  { rule: RULES.meta, label: 'meta firstUseAt far in the future', code: 'invalid', text: mutate((f) => void (f.meta.firstUseAt = FIXTURE_NOW + 2 * DAY_MS)) },
]
