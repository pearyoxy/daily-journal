import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta } from '../../db/meta'
import { db } from '../../db/schema'
import { isBackupReminderDue } from '../../domain/reminder'
import { useT } from '../../i18n'
import { BackupStatusView, useBackup, useSnapshot } from './useBackup'

/**
 * Today-tab banner (Global Constraints): shown when lastBackupAt — or
 * firstUseAt if never backed up — is more than 30 days ago and at least one
 * Note exists. Its button runs Backup; once lastBackupAt is recorded the
 * condition is false and the banner unmounts.
 */
export function BackupReminder() {
  const state = useLiveQuery(async () => ({ meta: await getMeta(), noteCount: await db.notes.count() }), [])
  const meta = state?.meta
  if (!state || !meta) return null
  const due = isBackupReminderDue({
    lastBackupAt: meta.lastBackupAt,
    firstUseAt: meta.firstUseAt,
    noteCount: state.noteCount,
    now: Date.now(),
  })
  if (!due) return null
  return <ReminderBanner neverBackedUp={meta.lastBackupAt === undefined} />
}

function ReminderBanner({ neverBackedUp }: { neverBackedUp: boolean }) {
  const { t } = useT()
  // Only read all data while the banner is actually shown.
  const backup = useBackup(useSnapshot())
  return (
    <div className="bk-reminder" role="region" aria-label={t('backup.reminder')}>
      <p>{t(neverBackedUp ? 'backup.reminderNever' : 'backup.reminderOld')}</p>
      <button type="button" className="btn bk-primary" disabled={!backup.ready} onClick={backup.run}>
        {t('backup.run')}
      </button>
      <BackupStatusView status={backup.status} onAnswer={backup.answerSaved} />
    </div>
  )
}
