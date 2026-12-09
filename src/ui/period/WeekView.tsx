import { MOOD_EMOJI } from '../../db/moods'
import { addWeeks, formatWeekLabel, formatWeekday, weekDays, formatDateLong, isFutureDate } from '../../domain/dates'
import { useT } from '../../i18n'
import { dayHref, reviewHref } from '../../routes'
import { WeekTasksCard } from '../plan/WeekTasksCard'
import { SummaryCard } from './SummaryCard'
import { usePeriodData } from './usePeriodData'
import './period.css'

/** Week view: label with ‹ ›, 7 Day chips, Starred Notes, Week Tasks, summary, Review button. */
export function WeekView({ week, today, onWeek }: { week: string; today: string; onWeek: (week: string) => void }) {
  const { t, lang } = useT()
  const data = usePeriodData('week', week)
  const days = weekDays(week)
  const moodOf = new Map((data?.moods ?? []).map((m) => [m.date, m.mood]))
  const starred = (data?.notes ?? []).filter((n) => n.starred)

  return (
    <div data-testid="week-view">
      <div className="period-header">
        <button type="button" className="icon-btn" aria-label={t('plan.prev')} onClick={() => onWeek(addWeeks(week, -1))}>
          ‹
        </button>
        <h2 data-testid="period-label">{formatWeekLabel(week, lang)}</h2>
        <button type="button" className="icon-btn" aria-label={t('plan.next')} onClick={() => onWeek(addWeeks(week, 1))}>
          ›
        </button>
      </div>

      <ul className="day-chips" aria-label={t('period.dayChips')}>
        {days.map((date) => {
          const mood = moodOf.get(date)
          const content = (
            <>
              <span className="chip-weekday">{formatWeekday(date, lang, 'narrow')}</span>
              <span className="chip-mood">{mood ? MOOD_EMOJI[mood] : '·'}</span>
            </>
          )
          const label = formatDateLong(date, lang)
          return (
            <li key={date}>
              {isFutureDate(date, today) ? (
                <span className="day-chip is-future" aria-disabled="true" aria-label={label} data-date={date}>
                  {content}
                </span>
              ) : (
                <a className="day-chip" href={dayHref(date)} aria-label={label} data-date={date}>
                  {content}
                </a>
              )}
            </li>
          )
        })}
      </ul>

      <section className="card" data-testid="starred-notes">
        <h2>{t('period.starred')}</h2>
        {starred.length === 0 ? (
          <p className="muted">—</p>
        ) : (
          <ul className="starred-list">
            {starred.map((n) => (
              <li key={n.id}>{`${formatWeekday(n.date, lang, 'short')} · ${n.text}`}</li>
            ))}
          </ul>
        )}
      </section>

      <WeekTasksCard week={week} />
      <SummaryCard level="week" period={week} />
      <a className="btn" href={reviewHref('week', week)}>
        {t('period.reviewWeek')}
      </a>
    </div>
  )
}
