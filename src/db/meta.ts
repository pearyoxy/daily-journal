import { useLiveQuery } from 'dexie-react-hooks'
import type { Lang } from '../i18n/lang'
import { META_ID, db, seedIfFirstLaunch, type DailyDB, type Meta } from './schema'

export function getMeta(database: DailyDB = db): Promise<Meta | undefined> {
  return database.meta.get(META_ID)
}

/** Merge `patch` into the meta row (which exists after startup seeding). */
export async function updateMeta(patch: Partial<Omit<Meta, 'id'>>, database: DailyDB = db): Promise<void> {
  await database.meta.update(META_ID, patch)
}

export function setUiLanguage(uiLanguage: Lang, database: DailyDB = db): Promise<void> {
  return updateMeta({ uiLanguage }, database)
}

/**
 * Live meta row: `undefined` until the first read resolves (or before seeding).
 * Re-renders on any change to the row, e.g. `useMeta()?.onboardingDone === false`
 * means "show onboarding".
 */
export function useMeta(): Meta | undefined {
  return useLiveQuery(() => getMeta(), [])
}

export interface PersistableStorage {
  persist(): Promise<boolean>
  persisted(): Promise<boolean>
}

/**
 * Standalone startup persistence handling:
 * - never in a browser tab (the installed app is the only place data lives);
 * - navigator.storage.persist() is requested once, ever (meta.persistRequested);
 * - persisted() is re-checked and stored on every standalone startup.
 * The grant is heuristic, so the returned booleans are stored, never assumed.
 */
export async function initPersistence(
  database: DailyDB,
  opts: { standalone: boolean; storage: PersistableStorage | undefined },
): Promise<void> {
  const { standalone, storage } = opts
  if (!standalone || !storage) return

  const meta = await database.meta.get(META_ID)
  if (!meta) return

  let persisted = false
  try {
    if (!meta.persistRequested) {
      persisted = await storage.persist()
      await database.meta.update(META_ID, { persistRequested: true, persisted })
      return
    }
    persisted = await storage.persisted()
  } catch {
    // persist()/persisted() can reject; leave the stored value as a safe false
    persisted = false
  }
  await database.meta.update(META_ID, { persisted })
}

/** Everything that must happen once per app launch, before the UI relies on the DB. */
export async function startup(
  standalone: boolean,
  database: DailyDB = db,
  storage: PersistableStorage | undefined = typeof navigator !== 'undefined' ? navigator.storage : undefined,
): Promise<void> {
  await seedIfFirstLaunch(database)
  await initPersistence(database, { standalone, storage })
}
