import { useEffect, useRef, useState } from 'react'
import { deleteNote, noteTime, toggleNoteStar, updateNoteText } from '../../db/notes'
import type { Note } from '../../db/schema'
import { useT } from '../../i18n'
import { isSaveKey } from './noteKeys'
import { useAutoGrow } from './useAutoGrow'

function NoteEditor({ note, onDone }: { note: Note; onDone: () => void }) {
  const { t } = useT()
  const [text, setText] = useState(note.text)
  const [confirming, setConfirming] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  useAutoGrow(ref, text)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  const canSave = text.trim().length > 0

  const save = async () => {
    if (!canSave) return
    try {
      await updateNoteText(note.id, text)
    } catch {
      return
    }
    onDone()
  }

  return (
    <div className="note-edit">
      <textarea
        ref={ref}
        rows={1}
        value={text}
        aria-label={t('today.editNote')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (isSaveKey(e)) {
            e.preventDefault()
            void save()
          } else if (e.key === 'Escape') {
            onDone()
          }
        }}
      />
      {confirming ? (
        <div className="note-actions" role="alertdialog" aria-label={t('today.deleteConfirm')}>
          <span>{t('today.deleteConfirm')}</span>
          <span className="spacer" />
          <button type="button" className="btn danger" onClick={() => void deleteNote(note.id).then(onDone)}>
            {t('today.deleteYes')}
          </button>
          <button type="button" className="btn" onClick={() => setConfirming(false)}>
            {t('today.deleteNo')}
          </button>
        </div>
      ) : (
        <div className="note-actions">
          <button type="button" className="btn" disabled={!canSave} onClick={() => void save()}>
            {t('today.save')}
          </button>
          <span className="spacer" />
          <button type="button" className="btn danger" onClick={() => setConfirming(true)}>
            {t('today.delete')}
          </button>
        </div>
      )}
    </div>
  )
}

export function NoteList({ notes }: { notes: Note[] }) {
  const { t } = useT()
  const [editingId, setEditingId] = useState<string | null>(null)

  return (
    <ul className="note-list" aria-label={t('today.noteList')}>
      {notes.map((n) => {
        const time = noteTime(n)
        const editing = editingId === n.id
        return (
          <li key={n.id} className="note-item">
            {time !== undefined && <span className="note-time">{time}</span>}
            {editing ? (
              <NoteEditor note={n} onDone={() => setEditingId(null)} />
            ) : (
              <button type="button" className="note-text" onClick={() => setEditingId(n.id)}>
                {n.text}
              </button>
            )}
            <button
              type="button"
              className="star-btn"
              aria-pressed={n.starred}
              aria-label={n.starred ? t('today.unstarNote') : t('today.starNote')}
              onClick={() => void toggleNoteStar(n.id)}
            >
              {n.starred ? '★' : '☆'}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
