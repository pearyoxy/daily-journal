import { describe, expect, it } from 'vitest'
import {
  BACKUP_APP,
  BACKUP_MIME,
  BACKUP_SCHEMA_VERSION,
  MAX_BACKUP_BYTES,
  backupFileName,
  createBackup,
  parseBackup,
  serializeBackup,
  type Backup,
} from './backup'
import { FIXTURE_EXPORTED_AT, INVALID_CASES, fixtureData, validBackupText } from './backup.fixtures'

const YEAR_MS = 365 * 86_400_000

function accepted(text: string): Backup {
  const r = parseBackup(text)
  if (!r.ok) throw new Error(`unexpectedly rejected (${r.code}): ${r.detail}`)
  return r.backup
}

function validJson(): Record<string, any> {
  return JSON.parse(validBackupText())
}

describe('createBackup', () => {
  it('has exactly the agreed top-level shape', () => {
    const b = createBackup(fixtureData(), FIXTURE_EXPORTED_AT)
    expect(Object.keys(b)).toEqual(['app', 'schemaVersion', 'exportedAt', 'notes', 'moods', 'areas', 'planItems', 'reviews', 'meta'])
    expect(b.app).toBe('daily-journal')
    expect(b.schemaVersion).toBe(1)
    expect(b.exportedAt).toBe(FIXTURE_EXPORTED_AT)
    const d = fixtureData()
    expect(b.notes).toEqual(d.notes)
    expect(b.moods).toEqual(d.moods)
    expect(b.areas).toEqual(d.areas)
    expect(b.planItems).toEqual(d.planItems)
    expect(b.reviews).toEqual(d.reviews)
  })

  it('meta carries only uiLanguage, firstUseAt and onboardingDone (never id, lastBackupAt, persisted, persistRequested)', () => {
    const b = createBackup(fixtureData(), FIXTURE_EXPORTED_AT)
    expect(b.meta).toEqual({ uiLanguage: 'en', firstUseAt: 1_790_000_000_000, onboardingDone: true })
    expect(Object.keys(b.meta).sort()).toEqual(['firstUseAt', 'onboardingDone', 'uiLanguage'])
  })

  it('serialises to JSON that parses back to an equal Backup', () => {
    const b = createBackup(fixtureData(), FIXTURE_EXPORTED_AT)
    expect(parseBackup(serializeBackup(b))).toEqual({ ok: true, backup: b })
  })
})

describe('backupFileName', () => {
  it('is daily-journal-backup-YYYY-MM-DD.json with the local date', () => {
    expect(backupFileName(new Date(2027, 0, 1, 0, 30))).toBe('daily-journal-backup-2027-01-01.json')
    expect(backupFileName(new Date(2026, 11, 31, 23, 59))).toBe('daily-journal-backup-2026-12-31.json')
    expect(backupFileName(new Date(2026, 11, 9, 6, 59))).toBe('daily-journal-backup-2026-12-09.json')
  })
})

describe('parseBackup accepts', () => {
  it('a file produced by createBackup, keeping ids and every field', () => {
    const b = accepted(validBackupText())
    const d = fixtureData()
    expect(b.notes).toEqual(d.notes)
    expect(b.moods).toEqual(d.moods)
    expect(b.areas).toEqual(d.areas)
    expect(b.planItems).toEqual(d.planItems)
    expect(b.reviews).toEqual(d.reviews)
    expect(b.meta).toEqual({ uiLanguage: 'en', firstUseAt: 1_790_000_000_000, onboardingDone: true })
    expect(b.exportedAt).toBe(FIXTURE_EXPORTED_AT)
  })

  it('a Backup with every table empty (a fresh install, even with no Life Areas)', () => {
    const f = validJson()
    for (const k of ['notes', 'moods', 'areas', 'planItems', 'reviews']) f[k] = []
    const b = accepted(JSON.stringify(f))
    expect([b.notes, b.moods, b.areas, b.planItems, b.reviews].every((t) => t.length === 0)).toBe(true)
  })

  it('a leading UTF-8 BOM', () => {
    expect(parseBackup('﻿' + validBackupText()).ok).toBe(true)
  })

  it('timestamps in the future (the iPad clock was wrong when they were written): no "not in the future" bound', () => {
    const future = Date.now() + 10 * YEAR_MS
    const f = validJson()
    f.exportedAt = future
    f.meta.firstUseAt = future + 1
    f.notes[0].createdAt = future + 2
    f.notes[0].updatedAt = future + 3
    f.moods[0].updatedAt = future
    f.planItems[0].createdAt = future
    f.planItems[0].updatedAt = future
    f.reviews[0].updatedAt = future
    const b = accepted(JSON.stringify(f))
    expect(b.exportedAt).toBe(future)
    expect(b.meta.firstUseAt).toBe(future + 1)
    expect(b.notes[0]).toMatchObject({ createdAt: future + 2, updatedAt: future + 3 })
  })

  it('timestamps up to the largest valid Date (they are always formattable)', () => {
    const f = validJson()
    f.exportedAt = 8.64e15
    f.meta.firstUseAt = 8.64e15
    expect(parseBackup(JSON.stringify(f)).ok).toBe(true)
  })

  it('a Month Goal without a parent, and one whose parent is a dropped or carried Year Goal of its year', () => {
    const f = validJson()
    f.planItems.push({ ...f.planItems.find((p: { id: string }) => p.id === 'm2'), id: 'm3', parentId: 'y26', period: '2026-12' })
    expect(parseBackup(JSON.stringify(f)).ok).toBe(true)
  })

  it('a text exactly at the size limit is not refused for its size', () => {
    const text = validBackupText()
    const padded = text + ' '.repeat(MAX_BACKUP_BYTES - text.length)
    expect(padded.length).toBe(MAX_BACKUP_BYTES)
    expect(parseBackup(padded).ok).toBe(true)
  })
})

describe('parseBackup strips what is not part of the data model (untrusted input)', () => {
  it('drops unknown fields on records and at the root instead of storing them', () => {
    const f = validJson()
    f.notes[0].html = '<img src=x onerror=alert(1)>'
    f.moods[0].note = 'x'
    f.areas[0].color = 'red'
    f.planItems[0].priority = 1
    f.reviews[0].extra = true
    f.somethingElse = { a: 1 }
    const b = accepted(JSON.stringify(f))
    const d = fixtureData()
    expect(b.notes[0]).toEqual(d.notes[0])
    expect(b.moods[0]).toEqual(d.moods[0])
    expect(b.areas[0]).toEqual(d.areas[0])
    expect(b.planItems[0]).toEqual(d.planItems[0])
    expect(b.reviews[0]).toEqual(d.reviews[0])
    expect('somethingElse' in b).toBe(false)
  })

  it('"__proto__" / "constructor" keys in records never reach the result or Object.prototype', () => {
    const text = validBackupText()
      .replace('"id": "n1"', '"__proto__": {"polluted": true}, "constructor": {"prototype": {"polluted": true}}, "id": "n1"')
      .replace('"app": "daily-journal"', '"__proto__": {"polluted": true}, "app": "daily-journal"')
    expect(text).toContain('"__proto__"')
    const b = accepted(text)
    expect(b.notes[0]).toEqual(fixtureData().notes[0])
    expect(Object.getPrototypeOf(b.notes[0])).toBe(Object.prototype)
    expect(Object.keys(b.notes[0])).not.toContain('__proto__')
    expect(Object.keys(b.notes[0])).not.toContain('constructor')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.getPrototypeOf(b)).toBe(Object.prototype)
  })

  it('returns new objects, never the parsed ones (so nothing unvalidated is passed on)', () => {
    const f = validJson()
    const b = accepted(JSON.stringify(f))
    expect(Object.isFrozen(b)).toBe(false)
    for (const n of b.notes) expect(Object.keys(n).sort()).toEqual(['createdAt', 'date', 'id', 'starred', 'text', 'updatedAt'])
  })
})

describe('parseBackup rejects (one test per case of the plan validation list)', () => {
  it('the fixture used for the mutations is itself valid', () => {
    expect(parseBackup(validBackupText()).ok).toBe(true)
  })

  it.each(INVALID_CASES.map((c) => [`${c.label} [${c.rule}]`, c] as const))('%s', (_name, c) => {
    const r = parseBackup(c.text())
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.code).toBe(c.code)
  })

  it('covers every rule of the plan validation list', () => {
    const rules = new Set(INVALID_CASES.map((c) => c.rule))
    expect(rules.size).toBe(12)
  })
})

describe('constants', () => {
  it('are the agreed identifiers', () => {
    expect(BACKUP_APP).toBe('daily-journal')
    expect(BACKUP_SCHEMA_VERSION).toBe(1)
    expect(BACKUP_MIME).toBe('application/json')
  })
})
