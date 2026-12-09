import { describe, expect, it } from 'vitest'
import type { Note } from '../db/schema'
import { findMatches, normalizeForSearch, searchNotes } from './search'

function note(id: string, date: string, text: string, createdAt = 0): Note {
  return { id, date, text, starred: false, createdAt, updatedAt: createdAt }
}

const NOTES = [
  note('a', '2026-12-01', 'กินข้าวกับเพื่อน', 1),
  note('b', '2026-12-09', 'Met Alice for Coffee', 2),
  note('c', '2026-12-09', 'coffee again, with ALICE', 3),
  note('d', '2026-11-30', 'ไปทะเล น้ำใส', 4),
  note('e', '2026-12-01', 'Coffee with Bob', 5),
  note('f', '2026-11-30', 'coffee beans', 6),
]

describe('findMatches', () => {
  it('matches Thai text and reports the highlighted range', () => {
    const m = findMatches('กินข้าวกับเพื่อน', 'ข้าว')
    expect(m).not.toBeNull()
    expect(m!.ranges).toEqual([[3, 7]])
    expect(m!.text.slice(...m!.ranges[0])).toBe('ข้าว')
  })

  it('is case-insensitive for English and highlights every occurrence', () => {
    const m = findMatches('Alice met alice and ALICE', 'aLiCe')
    expect(m!.ranges).toEqual([
      [0, 5],
      [10, 15],
      [20, 25],
    ])
  })

  it('returns null when there is no match', () => {
    expect(findMatches('กินข้าวกับเพื่อน', 'ทะเล')).toBeNull()
    expect(findMatches('coffee', 'tea')).toBeNull()
  })

  it('returns null for an empty or whitespace-only query', () => {
    expect(findMatches('anything', '')).toBeNull()
    expect(findMatches('anything', '   ')).toBeNull()
  })

  it('treats NFC and decomposed forms of the same text as equal, in both directions', () => {
    const composed = 'café au lait'
    const decomposed = 'café au lait'
    expect(findMatches(composed, 'café')).not.toBeNull()
    expect(findMatches(decomposed, 'café')).not.toBeNull()
    expect(findMatches(decomposed, 'CAFÉ')).not.toBeNull()
  })

  it('matches Thai sara am (ำ) against nikhahit + sara aa (ํา) in both directions', () => {
    const am = 'น้ำใส' // น้ำใส, composed
    const decomposed = 'นํ้าใส' // น + ํ + ้ + า
    const decomposedOrder2 = 'น้ําใส' // น + ้ + ํ + า
    expect(findMatches(am, 'น้ํา')).not.toBeNull()
    expect(findMatches(decomposed, 'น้ำ')).not.toBeNull()
    expect(findMatches(decomposedOrder2, 'ำ')).not.toBeNull()
    expect(findMatches(am, 'ํา')).not.toBeNull()
    expect(findMatches('ทำ', 'ทํา')).not.toBeNull()
  })

  it('highlight ranges index into the normalised text it returns', () => {
    const m = findMatches('x นํ้า y', 'น้ำ')
    expect(m!.text).toBe('x น้ำ y')
    expect(m!.text.slice(...m!.ranges[0])).toBe('น้ำ')
  })

  it('keeps ranges aligned when lower-casing changes a letter\'s length', () => {
    const m = findMatches('İstanbul trip', 'trip') // İ lower-cases to two code units
    expect(m!.text.slice(...m!.ranges[0])).toBe('trip')
  })
})

describe('normalizeForSearch', () => {
  it('is NFC', () => {
    expect(normalizeForSearch('café')).toBe('café')
  })
})

describe('searchNotes', () => {
  it('groups by Day, newest Day first, Notes within a Day oldest first', () => {
    const groups = searchNotes(NOTES, 'coffee')
    expect(groups.map((g) => g.date)).toEqual(['2026-12-09', '2026-12-01', '2026-11-30'])
    expect(groups[0].hits.map((h) => h.note.id)).toEqual(['b', 'c'])
  })

  it('finds the Thai Notes, ignoring case for English', () => {
    expect(searchNotes(NOTES, 'ALICE').flatMap((g) => g.hits.map((h) => h.note.id))).toEqual(['b', 'c'])
    expect(searchNotes(NOTES, 'เพื่อน').map((g) => g.date)).toEqual(['2026-12-01'])
  })

  it('finds composed text with a decomposed Thai query', () => {
    expect(searchNotes(NOTES, 'นํ้า').map((g) => g.date)).toEqual(['2026-11-30'])
  })

  it('returns nothing for no match and for an empty query', () => {
    expect(searchNotes(NOTES, 'zzz')).toEqual([])
    expect(searchNotes(NOTES, '')).toEqual([])
    expect(searchNotes(NOTES, '  ')).toEqual([])
  })
})
