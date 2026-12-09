import { DailyDB, db, seedIfFirstLaunch } from '../db/schema'

let n = 0

/** An isolated, uniquely-named DB (fake-indexeddb) for tests that take a database argument. */
export function freshDb(): DailyDB {
  return new DailyDB(`test-daily-journal-${++n}`)
}

/** Empties every table of the app singleton `db`, so each test starts from a blank slate. */
export async function resetDb(): Promise<void> {
  await db.open()
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
}

/** Reset the singleton `db` and run first-launch seeding (5 default Areas + meta). */
export async function seedDb(now?: () => number): Promise<void> {
  await resetDb()
  await seedIfFirstLaunch(db, now)
}
