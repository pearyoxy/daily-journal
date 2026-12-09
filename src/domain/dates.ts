/**
 * Local-date helpers. A local date is a `YYYY-MM-DD` string built from local
 * date parts; it is never derived from toISOString() (wrong between 00:00 and
 * 07:00 in Bangkok) and never shifted by a timezone conversion. All arithmetic
 * goes through UTC calendar maths on the parts, so DST never matters.
 *
 * Keys:
 * - Day:   `YYYY-MM-DD`
 * - Week:  the `YYYY-MM-DD` of its Monday (a Week starts on Monday)
 * - Month: `YYYY-MM`
 * - Year:  `YYYY`
 */
import type { Lang } from '../i18n/lang'

export type DateStr = string
export type MonthKey = string
export type YearKey = string

const pad2 = (n: number) => String(n).padStart(2, '0')
const pad4 = (n: number) => String(n).padStart(4, '0')

function parseDate(date: DateStr): { y: number; m: number; d: number } {
  const [y, m, d] = date.split('-').map(Number)
  return { y, m, d }
}

function utcMs(date: DateStr): number {
  const { y, m, d } = parseDate(date)
  return Date.UTC(y, m - 1, d)
}

function fromUtcMs(ms: number): DateStr {
  const dt = new Date(ms)
  return `${pad4(dt.getUTCFullYear())}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`
}

const DAY_MS = 86_400_000

export function todayLocal(now: Date = new Date()): DateStr {
  return `${pad4(now.getFullYear())}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

export function currentMonth(now: Date = new Date()): MonthKey {
  return todayLocal(now).slice(0, 7)
}

export function currentYear(now: Date = new Date()): YearKey {
  return todayLocal(now).slice(0, 4)
}

export function monthOf(date: DateStr): MonthKey {
  return date.slice(0, 7)
}

export function yearOf(date: DateStr | MonthKey): YearKey {
  return date.slice(0, 4)
}

/** True for a real calendar date in `YYYY-MM-DD` form (rejects 2026-02-30). */
export function isValidDateString(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

/** Strictly after `today` (string comparison works for YYYY-MM-DD). */
export function isFutureDate(date: DateStr, today: DateStr): boolean {
  return date > today
}

export function addDays(date: DateStr, delta: number): DateStr {
  return fromUtcMs(utcMs(date) + delta * DAY_MS)
}

/** The Monday of the Week containing `date`. */
export function weekOf(date: DateStr): DateStr {
  const dow = new Date(utcMs(date)).getUTCDay() // 0 = Sunday
  return addDays(date, -((dow + 6) % 7))
}

/** The seven Days of a Week, Monday to Sunday. `week` may be any Day of that Week. */
export function weekDays(week: DateStr): DateStr[] {
  const monday = weekOf(week)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export function addWeeks(week: DateStr, delta: number): DateStr {
  return addDays(weekOf(week), delta * 7)
}

/** ISO 8601 week number (1-53) of the Week containing `date`. */
export function isoWeek(date: DateStr): number {
  const thursday = addDays(weekOf(date), 3)
  const { y } = parseDate(thursday)
  const jan1 = Date.UTC(y, 0, 1)
  const dayOfYear = Math.round((utcMs(thursday) - jan1) / DAY_MS)
  return Math.floor(dayOfYear / 7) + 1
}

function parseMonth(month: MonthKey): { y: number; m: number } {
  const [y, m] = month.split('-').map(Number)
  return { y, m }
}

export function addMonths(month: MonthKey, delta: number): MonthKey {
  const { y, m } = parseMonth(month)
  const index = y * 12 + (m - 1) + delta
  return `${pad4(Math.floor(index / 12))}-${pad2((index % 12) + 1)}`
}

export function addYears(year: YearKey, delta: number): YearKey {
  return pad4(Number(year) + delta)
}

/** Half-open date range of a Month: `from <= date < toExclusive`. */
export function monthRange(month: MonthKey): { from: DateStr; toExclusive: DateStr } {
  return { from: `${month}-01`, toExclusive: `${addMonths(month, 1)}-01` }
}

// ---- Formatting -----------------------------------------------------------
// `th-TH-u-ca-gregory` keeps Thai names but Gregorian (ค.ศ.) years; plain
// th-TH would give พ.ศ. Formatting uses timeZone 'UTC' on a UTC date built from
// the parts, so the output never depends on the process zone.

const LOCALE: Record<Lang, string> = { th: 'th-TH-u-ca-gregory', en: 'en-GB' }

function parts(date: DateStr, lang: Lang, options: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {}
  const fmt = new Intl.DateTimeFormat(LOCALE[lang], { ...options, timeZone: 'UTC' })
  for (const p of fmt.formatToParts(new Date(utcMs(date)))) {
    if (p.type !== 'literal') out[p.type] = p.value
  }
  return out
}

/** "9 ธ.ค. 2026" / "9 Dec 2026" */
export function formatDate(date: DateStr, lang: Lang): string {
  const p = parts(date, lang, { day: 'numeric', month: 'short', year: 'numeric' })
  return `${p.day} ${p.month} ${p.year}`
}

/** "วันพุธ 9 ธันวาคม 2026" / "Wednesday 9 December 2026" */
export function formatDateLong(date: DateStr, lang: Lang): string {
  const p = parts(date, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return `${p.weekday} ${p.day} ${p.month} ${p.year}`
}

/** Weekday name of a Day: "วันพุธ" / "Wed" depending on style. */
export function formatWeekday(date: DateStr, lang: Lang, style: 'long' | 'short' | 'narrow' = 'long'): string {
  return parts(date, lang, { weekday: style }).weekday
}

/** "ธันวาคม 2026" / "December 2026" */
export function formatMonthLabel(month: MonthKey, lang: Lang): string {
  const p = parts(`${month}-01`, lang, { month: 'long', year: 'numeric' })
  return `${p.month} ${p.year}`
}

/**
 * Monday-to-Sunday range of a Week. Years appear only when the range crosses a
 * year: "7–13 ธ.ค.", "30 พ.ย. – 6 ธ.ค.", "28 ธ.ค. 2026 – 3 ม.ค. 2027".
 */
export function formatWeekRange(week: DateStr, lang: Lang): string {
  const start = weekOf(week)
  const end = addDays(start, 6)
  const s = parts(start, lang, { day: 'numeric', month: 'short', year: 'numeric' })
  const e = parts(end, lang, { day: 'numeric', month: 'short', year: 'numeric' })
  if (s.year !== e.year) return `${s.day} ${s.month} ${s.year} – ${e.day} ${e.month} ${e.year}`
  if (s.month === e.month) return `${s.day}–${e.day} ${s.month}`
  return `${s.day} ${s.month} – ${e.day} ${e.month}`
}

/** "สัปดาห์ที่ 53 · 28 ธ.ค. 2026 – 3 ม.ค. 2027" / "Week 53 · 28 Dec 2026 – 3 Jan 2027" */
export function formatWeekLabel(week: DateStr, lang: Lang): string {
  const n = isoWeek(week)
  const range = formatWeekRange(week, lang)
  return lang === 'th' ? `สัปดาห์ที่ ${n} · ${range}` : `Week ${n} · ${range}`
}
