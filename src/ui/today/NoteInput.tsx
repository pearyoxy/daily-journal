import { useEffect, useRef, useState } from 'react'
import { addNote } from '../../db/notes'
import { useT } from '../../i18n'
import { isSaveKey } from './noteKeys'
import { useAutoGrow } from './useAutoGrow'

/**
 * The new-Note field: a real <textarea> (Scribble works), one line tall, growing.
 * `focusWhenReady` becomes true once the screen may take focus (not while
 * onboarding shows); focus is taken once, on the first false -> true.
 */
export function NoteInput({ day, focusWhenReady }: { day: string; focusWhenReady: boolean }) {
  const { t } = useT()
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  const focused = useRef(false)
  useAutoGrow(ref, text)

  useEffect(() => {
    if (focusWhenReady && !focused.current) {
      focused.current = true
      ref.current?.focus()
    }
  }, [focusWhenReady])

  const canSave = text.trim().length > 0

  const save = async () => {
    if (!canSave) return
    const value = text
    setText('')
    try {
      await addNote(day, value)
    } catch {
      setText(value)
      return
    }
    ref.current?.focus()
  }

  return (
    <form
      className="note-form"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <textarea
        ref={ref}
        rows={1}
        value={text}
        placeholder={t('today.notePlaceholder')}
        aria-label={t('today.notePlaceholder')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (isSaveKey(e)) {
            e.preventDefault()
            void save()
          }
        }}
      />
      <button type="submit" className="btn" disabled={!canSave}>
        {t('today.save')}
      </button>
    </form>
  )
}
