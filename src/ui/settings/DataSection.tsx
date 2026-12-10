import { useId, useState, type ChangeEvent } from 'react'
import { restoreBackup } from '../../db/backup'
import { MAX_BACKUP_BYTES, parseBackup, type Backup, type BackupErrorCode } from '../../domain/backup'
import { formatDate, todayLocal } from '../../domain/dates'
import { lastBackupLabel } from '../../domain/reminder'
import { useT, type TKey } from '../../i18n'
import { readFileText } from '../backup/fileDelivery'
import { BackupStatusView, useBackup, useSnapshot } from '../backup/useBackup'

type RestoreState =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'error'; message: TKey }
  | { kind: 'confirm'; backup: Backup }
  | { kind: 'done' }

const ERROR_MESSAGE: Record<BackupErrorCode, TKey> = {
  tooLarge: 'backup.error.tooLarge',
  notJson: 'backup.error.notBackup',
  notBackup: 'backup.error.notBackup',
  unsupportedVersion: 'backup.error.unsupportedVersion',
  invalid: 'backup.error.invalid',
}

/**
 * Settings > ข้อมูล / Data: last Backup line, Backup, and Restore.
 *
 * Restore treats the picked file as untrusted: size check before reading,
 * then full validation (parseBackup); only a valid Backup reaches the
 * confirmation (which states the file's Note and PlanItem counts), and only a
 * confirmed one reaches restoreBackup (one transaction). Any failure leaves
 * the data untouched and says so.
 */
export function DataSection() {
  const { t, lang } = useT()
  const headingId = useId()
  const questionId = useId()
  const snapshot = useSnapshot()
  const backup = useBackup(snapshot)
  const [restore, setRestore] = useState<RestoreState>({ kind: 'idle' })

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget
    const file = input.files?.[0]
    input.value = '' // allow picking the same file again
    if (!file) return
    if (file.size > MAX_BACKUP_BYTES) {
      setRestore({ kind: 'error', message: ERROR_MESSAGE.tooLarge })
      return
    }
    setRestore({ kind: 'busy' })
    let text: string
    try {
      text = await readFileText(file)
    } catch {
      setRestore({ kind: 'error', message: 'backup.error.read' })
      return
    }
    const result = parseBackup(text)
    setRestore(result.ok ? { kind: 'confirm', backup: result.backup } : { kind: 'error', message: ERROR_MESSAGE[result.code] })
  }

  const confirmRestore = async () => {
    if (restore.kind !== 'confirm') return
    const chosen = restore.backup
    setRestore({ kind: 'busy' })
    try {
      await restoreBackup(chosen)
      setRestore({ kind: 'done' })
    } catch {
      setRestore({ kind: 'error', message: 'backup.error.restore' })
    }
  }

  return (
    <section className="card bk-section" aria-labelledby={headingId}>
      <h2 id={headingId}>{t('backup.title')}</h2>
      <p className="bk-last" data-testid="last-backup">
        {snapshot?.meta ? lastBackupLabel(snapshot.meta.lastBackupAt, lang, t) : '…'}
      </p>

      <button type="button" className="btn bk-primary" disabled={!backup.ready} onClick={backup.run}>
        {t('backup.run')}
      </button>
      <BackupStatusView status={backup.status} onAnswer={backup.answerSaved} />

      <label className="btn bk-file">
        {t('backup.restore')}
        {/* No `accept`: on iOS a filter can grey out .json files in Files (ledger ADR-0003). */}
        <input type="file" onChange={onPick} disabled={restore.kind === 'busy'} />
      </label>
      {restore.kind === 'confirm' && (
        <div className="bk-confirm bk-confirm-danger" role="alertdialog" aria-labelledby={questionId}>
          <p id={questionId} className="bk-question">
            {t('backup.restoreQuestion')}
          </p>
          <p>
            {t('backup.restoreFile', {
              notes: restore.backup.notes.length,
              planItems: restore.backup.planItems.length,
              date: formatDate(todayLocal(new Date(restore.backup.exportedAt)), lang),
            })}
          </p>
          <p>
            {t('backup.restoreReplace', {
              notes: snapshot?.notes.length ?? 0,
              planItems: snapshot?.planItems.length ?? 0,
            })}
          </p>
          <div className="bk-actions">
            <button type="button" className="btn bk-danger" onClick={confirmRestore}>
              {t('backup.restoreConfirm')}
            </button>
            <button type="button" className="btn" onClick={() => setRestore({ kind: 'idle' })}>
              {t('backup.cancel')}
            </button>
          </div>
        </div>
      )}
      {restore.kind === 'error' && (
        <p className="bk-error" role="alert">
          {t(restore.message)}
        </p>
      )}
      {restore.kind === 'done' && (
        <p className="bk-ok" role="status">
          {t('backup.restored')}
        </p>
      )}
    </section>
  )
}
