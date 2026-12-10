import type { Backup, BackupData } from '../domain/backup'
import { META_ID, db, type DailyDB, type Meta } from './schema'

export interface JournalSnapshot extends BackupData {
  meta: Meta | undefined
}

/**
 * All data, read in one read-only transaction so the tables are consistent
 * with each other. The UI keeps this live (useLiveQuery) so the Backup tap
 * handler can build its file synchronously (iOS user activation).
 */
export function readSnapshot(database: DailyDB = db): Promise<JournalSnapshot> {
  return database.transaction('r', database.tables, async () => {
    const [notes, moods, areas, planItems, reviews, meta] = await Promise.all([
      database.notes.toArray(),
      database.moods.toArray(),
      database.areas.toArray(),
      database.planItems.toArray(),
      database.reviews.toArray(),
      database.meta.get(META_ID),
    ])
    return { notes, moods, areas, planItems, reviews, meta }
  })
}

/**
 * Replaces ALL data with a validated Backup (`parseBackup` result only) in ONE
 * transaction over every table: if any step fails, IndexedDB rolls the whole
 * transaction back and the previous data stays exactly as it was.
 *
 * Meta rule: uiLanguage, firstUseAt and onboardingDone come from the file,
 * lastBackupAt is the file's exportedAt; persisted and persistRequested (this
 * device's state) keep their values (false if the device had no meta row).
 */
export function restoreBackup(backup: Backup, database: DailyDB = db): Promise<void> {
  return database.transaction('rw', database.tables, async () => {
    const current = await database.meta.get(META_ID)
    await Promise.all(database.tables.map((t) => t.clear()))
    await database.notes.bulkAdd(backup.notes)
    await database.moods.bulkAdd(backup.moods)
    await database.areas.bulkAdd(backup.areas)
    await database.planItems.bulkAdd(backup.planItems)
    await database.reviews.bulkAdd(backup.reviews)
    await database.meta.add({
      id: META_ID,
      uiLanguage: backup.meta.uiLanguage,
      firstUseAt: backup.meta.firstUseAt,
      onboardingDone: backup.meta.onboardingDone,
      lastBackupAt: backup.exportedAt,
      persisted: current?.persisted ?? false,
      persistRequested: current?.persistRequested ?? false,
    })
  })
}

/** Records a successful Backup. Only lastBackupAt changes. */
export async function markBackedUp(at: number, database: DailyDB = db): Promise<void> {
  await database.meta.update(META_ID, { lastBackupAt: at })
}
