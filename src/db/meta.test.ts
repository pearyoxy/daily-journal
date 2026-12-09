import { describe, expect, it, vi } from 'vitest'
import { freshDb } from '../test/db'
import { getMeta, initPersistence, setUiLanguage, startup, updateMeta } from './meta'
import { seedIfFirstLaunch } from './schema'

async function seededDb() {
  const db = freshDb()
  await seedIfFirstLaunch(db)
  return db
}

function storageMock(persistResult: boolean, persistedResult = persistResult) {
  return {
    persist: vi.fn().mockResolvedValue(persistResult),
    persisted: vi.fn().mockResolvedValue(persistedResult),
  }
}

describe('initPersistence', () => {
  it('does nothing when not standalone', async () => {
    const db = await seededDb()
    const storage = storageMock(true)
    await initPersistence(db, { standalone: false, storage })
    expect(storage.persist).not.toHaveBeenCalled()
    expect(storage.persisted).not.toHaveBeenCalled()
    expect((await getMeta(db))!.persisted).toBe(false)
    expect((await getMeta(db))!.persistRequested).toBe(false)
  })

  it('calls persist() once in standalone mode and stores the result', async () => {
    const db = await seededDb()
    const storage = storageMock(true)
    await initPersistence(db, { standalone: true, storage })
    expect(storage.persist).toHaveBeenCalledTimes(1)
    const meta = (await getMeta(db))!
    expect(meta.persisted).toBe(true)
    expect(meta.persistRequested).toBe(true)
  })

  it('stores false when persist() is denied', async () => {
    const db = await seededDb()
    await initPersistence(db, { standalone: true, storage: storageMock(false) })
    expect((await getMeta(db))!.persisted).toBe(false)
  })

  it('does not call persist() again on later startups but re-checks persisted()', async () => {
    const db = await seededDb()
    await initPersistence(db, { standalone: true, storage: storageMock(true) })

    const later = storageMock(true, false) // eviction of the persistent flag
    await initPersistence(db, { standalone: true, storage: later })
    expect(later.persist).not.toHaveBeenCalled()
    expect(later.persisted).toHaveBeenCalledTimes(1)
    expect((await getMeta(db))!.persisted).toBe(false)
  })

  it('tolerates a missing Storage API', async () => {
    const db = await seededDb()
    await initPersistence(db, { standalone: true, storage: undefined })
    expect((await getMeta(db))!.persisted).toBe(false)
  })

  it('tolerates persist() rejecting', async () => {
    const db = await seededDb()
    const storage = {
      persist: vi.fn().mockRejectedValue(new Error('nope')),
      persisted: vi.fn().mockResolvedValue(false),
    }
    await initPersistence(db, { standalone: true, storage })
    expect((await getMeta(db))!.persisted).toBe(false)
  })
})

describe('startup', () => {
  it('seeds before handling persistence', async () => {
    const db = freshDb()
    const storage = storageMock(true)
    await startup(true, db, storage)
    const meta = (await getMeta(db))!
    expect(meta.persisted).toBe(true)
    expect(await db.areas.count()).toBe(5)
  })
})

describe('updateMeta / setUiLanguage', () => {
  it('patches the meta row and persists the language', async () => {
    const db = await seededDb()
    await setUiLanguage('en', db)
    expect((await getMeta(db))!.uiLanguage).toBe('en')
    await updateMeta({ onboardingDone: true }, db)
    const meta = (await getMeta(db))!
    expect(meta.onboardingDone).toBe(true)
    expect(meta.uiLanguage).toBe('en')
  })
})
