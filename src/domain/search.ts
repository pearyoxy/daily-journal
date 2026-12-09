/**
 * Note search: case-insensitive substring match, with both the Note text and
 * the query NFC-normalised.
 *
 * NFC alone does not unify Thai sara am "ำ" (U+0E33) with its decomposed form
 * nikhahit + sara aa "ํา" (U+0E4D U+0E32): that equivalence is compatibility
 * (NFKC) only. Notes typed or pasted from different sources can contain either,
 * so `normalizeForSearch` folds the decomposed form into U+0E33 as well
 * (a tone mark typed between the two moves in front of the sara am).
 */
import type { Note } from '../db/schema'

const SARA_AM_DECOMPOSED = /ํ([่-๋]*)า/g

/** NFC plus the Thai sara am fold. Does not change case. */
export function normalizeForSearch(text: string): string {
  return text.normalize('NFC').replace(SARA_AM_DECOMPOSED, '$1ำ')
}

/** Half-open `[start, end)` index ranges into `text`. */
export type Range = readonly [number, number]

export interface Match {
  /** The normalised text; `ranges` index into this string, not the stored original. */
  text: string
  ranges: Range[]
}

/** Lower-cased text with, for every lower-cased code unit, the span of the source character it came from. */
function lowerWithSpans(text: string): { lower: string; starts: number[]; ends: number[] } {
  let lower = ''
  const starts: number[] = []
  const ends: number[] = []
  let offset = 0
  for (const ch of text) {
    const lc = ch.toLowerCase()
    for (let i = 0; i < lc.length; i++) {
      starts.push(offset)
      ends.push(offset + ch.length)
    }
    lower += lc
    offset += ch.length
  }
  return { lower, starts, ends }
}

/**
 * All non-overlapping occurrences of `query` in `text`, or null when there is
 * none. The query is trimmed; an empty query never matches.
 */
export function findMatches(text: string, query: string): Match | null {
  const q = normalizeForSearch(query.trim()).toLowerCase()
  if (!q) return null
  const normalised = normalizeForSearch(text)
  const { lower, starts, ends } = lowerWithSpans(normalised)
  const ranges: Range[] = []
  let from = 0
  for (;;) {
    const at = lower.indexOf(q, from)
    if (at === -1) break
    ranges.push([starts[at], ends[at + q.length - 1]])
    from = at + q.length
  }
  return ranges.length > 0 ? { text: normalised, ranges } : null
}

export interface SearchHit {
  note: Note
  match: Match
}

export interface DayResults {
  date: string
  hits: SearchHit[]
}

/** Matching Notes grouped by Day, newest Day first; within a Day, oldest `createdAt` first. */
export function searchNotes(notes: readonly Note[], query: string): DayResults[] {
  const byDate = new Map<string, SearchHit[]>()
  for (const note of notes) {
    const match = findMatches(note.text, query)
    if (!match) continue
    const hits = byDate.get(note.date)
    if (hits) hits.push({ note, match })
    else byDate.set(note.date, [{ note, match }])
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, hits]) => ({ date, hits: hits.sort((a, b) => a.note.createdAt - b.note.createdAt) }))
}
