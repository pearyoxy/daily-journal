import { useMeta } from '../../db/meta'
import { useDayNotes, useNoteDates } from '../../db/notes'
import { addDays, formatDate, isFutureDate, weekOf } from '../../domain/dates'
import { computeStreak } from '../../domain/streak'
import { useT } from '../../i18n'
import { dayHref, SEARCH_HREF } from '../../routes'
import { BackupReminder } from '../backup/BackupReminder'
import { WeekTasksCard } from '../plan/WeekTasksCard'
import { useCurrentDay } from '../useCurrentDay'
import { MoodRow } from './MoodRow'
import { NoteInput } from './NoteInput'
import { NoteList } from './NoteList'
import './today.css'

function goToDay(date: string) {
  window.location.hash = dayHref(date)
}

/** `day` comes from routing (`#/day/YYYY-MM-DD`, default today); it is never in the future. */
export function TodayScreen({ day }: { day: string }) {
  const { t, lang } = useT()
  const [today] = useCurrentDay()
  const meta = useMeta()
  const notes = useDayNotes(day)
  const noteDates = useNoteDates()

  const isToday = day === today
  const canWrite = !isFutureDate(day, today)
  const streak = noteDates ? computeStreak(noteDates, today) : 0
  // Never grab focus while onboarding shows, or before we know whether it does.
  const focusWhenReady = meta?.onboardingDone === true

  return (
    <section data-testid="today-screen" data-day={day}>
      <header className="screen-header today-header">
        <button type="button" className="icon-btn" aria-label={t('today.prevDay')} onClick={() => goToDay(addDays(day, -1))}>
          ‹
        </button>
        <div className="date-picker">
          <h1>{formatDate(day, lang)}</h1>
          <input
            type="date"
            aria-label={t('today.pickDate')}
            value={day}
            max={today}
            onChange={(e) => {
              const picked = e.target.value
              if (picked && !isFutureDate(picked, today)) goToDay(picked)
            }}
          />
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('today.nextDay')}
          disabled={isFutureDate(addDays(day, 1), today)}
          onClick={() => goToDay(addDays(day, 1))}
        >
          ›
        </button>
        <a className="icon-btn" href={SEARCH_HREF} aria-label={t('today.search')}>
          🔍
        </a>
      </header>
      {streak > 0 && <div className="streak-chip">{t('today.streak', { n: streak })}</div>}
      <BackupReminder />
      {canWrite && <MoodRow day={day} />}
      {canWrite && <NoteInput day={day} focusWhenReady={focusWhenReady} />}
      {notes && notes.length > 0 ? (
        <NoteList notes={notes} />
      ) : (
        notes && <p className="empty-day">{t(isToday ? 'today.emptyToday' : 'today.emptyPast')}</p>
      )}
      <WeekTasksCard week={weekOf(day)} />
    </section>
  )
}
