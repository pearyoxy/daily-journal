import { useLiveQuery } from 'dexie-react-hooks'
import { useId, useState } from 'react'
import { markBackedUp, readSnapshot, type JournalSnapshot } from '../../db/backup'
import { BACKUP_MIME, backupFileName, createBackup, parseBackup, serializeBackup } from '../../domain/backup'
import { useT } from '../../i18n'
import { deliverFile } from './fileDelivery'
import './backup.css'

/** A live copy of all data, so the Backup tap handler can build its file synchronously. */
export function useSnapshot(): JournalSnapshot | undefined {
  return useLiveQuery(() => readSnapshot(), [])
}

export type BackupStatus =
  | { kind: 'idle' }
  /** Download fallback: we cannot know whether the owner saved the file, so we ask. */
  | { kind: 'askSaved'; exportedAt: number }
  | { kind: 'saved' }
  | { kind: 'failed' }
  /** The generated file did not pass Restore's own validation, so it was not handed over. */
  | { kind: 'malformed' }

/**
 * The Backup action, shared by Settings > ข้อมูล and the reminder banner.
 *
 * `run` is called directly as the button's onClick: it builds the JSON and
 * the File from the live snapshot and calls navigator.share() synchronously,
 * with no await before it (iOS user activation). Before handing it over, the
 * generated text goes through parseBackup (synchronous, the same gate Restore
 * uses): a file Restore would reject is never delivered, so the owner is never
 * left holding a Backup that cannot be restored. lastBackupAt (= the file's
 * exportedAt) is written only after share() resolves, or after the owner
 * answers "Yes" on the download fallback.
 */
export function useBackup(snapshot: JournalSnapshot | undefined) {
  const [status, setStatus] = useState<BackupStatus>({ kind: 'idle' })
  const meta = snapshot?.meta

  const record = (exportedAt: number) =>
    markBackedUp(exportedAt).then(
      () => setStatus({ kind: 'saved' }),
      () => setStatus({ kind: 'failed' }),
    )

  const run = () => {
    if (!snapshot || !meta) return
    const exportedAt = Date.now()
    const text = serializeBackup(createBackup({ ...snapshot, meta }, exportedAt))
    if (!parseBackup(text).ok) {
      setStatus({ kind: 'malformed' })
      return
    }
    const delivery = deliverFile(backupFileName(new Date(exportedAt)), text, BACKUP_MIME)

    if (delivery.via === 'download') setStatus({ kind: 'askSaved', exportedAt })
    else if (delivery.via === 'unavailable') setStatus({ kind: 'failed' })
    else {
      setStatus({ kind: 'idle' })
      void delivery.done.then((outcome) => {
        if (outcome === 'shared') return record(exportedAt)
        // every share failed and the <a download> fallback started: ask whether it was saved
        if (outcome === 'downloaded') setStatus({ kind: 'askSaved', exportedAt })
        else if (outcome === 'failed') setStatus({ kind: 'failed' })
        // cancelled (AbortError): silent, no fallback; busy: a share sheet is already open, ignore this tap
      })
    }
  }

  const answerSaved = (saved: boolean) => {
    if (status.kind !== 'askSaved') return
    if (saved) void record(status.exportedAt)
    else setStatus({ kind: 'idle' })
  }

  return { ready: meta !== undefined, status, run, answerSaved }
}

export function BackupStatusView({ status, onAnswer }: { status: BackupStatus; onAnswer: (saved: boolean) => void }) {
  const { t } = useT()
  const questionId = useId()
  if (status.kind === 'askSaved') {
    return (
      <div className="bk-confirm" role="alertdialog" aria-labelledby={questionId}>
        <p id={questionId} className="bk-question">
          {t('backup.askSaved')}
        </p>
        <p className="muted">{t('backup.askSavedHelp')}</p>
        <div className="bk-actions">
          <button type="button" className="btn bk-primary" onClick={() => onAnswer(true)}>
            {t('backup.yes')}
          </button>
          <button type="button" className="btn" onClick={() => onAnswer(false)}>
            {t('backup.no')}
          </button>
        </div>
      </div>
    )
  }
  if (status.kind === 'saved') {
    return (
      <p className="bk-ok" role="status">
        {t('backup.saved')}
      </p>
    )
  }
  if (status.kind === 'failed' || status.kind === 'malformed') {
    return (
      <p className="bk-error" role="alert">
        {t(status.kind === 'failed' ? 'backup.failed' : 'backup.failedMalformed')}
      </p>
    )
  }
  return null
}
