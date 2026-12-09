import { usePlanItems } from '../../db/plan'
import { addDays, addMonths, formatDate, formatDateLong, formatMonthLabel, formatWeekday, isFutureDate, weekDays, weekOf, yearOf } from '../../domain/dates'
import { periodRange } from '../../domain/summary'
import { useT } from '../../i18n'
import { dayHref, reviewHref } from '../../routes'
import { SummaryCard } from './SummaryCard'
import { usePeriodData } from './usePeriodData'
import './period.css'

const STATUS_MARK = { open: '○', done: '✓', carried: '→', dropped: '✕' } as const

/** Month view: label with ‹ ›, Mood calendar (Monday first), Starred, Month Goals, summary, Review links. */
export function MonthView({ month, today, onMonth }: { month: string; today: string; onMonth: (month: string) => void }) {
  const { t, lang } = useT()
  const data = usePeriodData('month', month)
  const goals = usePlanItems('month', month)
  const { from, to } = periodRange('month', month)

  const moodOf = new Map((data?.moods ?? []).map((m) => [m.date, m.mood]))
  const noted = new Set((data?.notes ?? []).map((n) => n.date))
  const starred = (data?.notes ?? []).filter((n) => n.starred)

  // Monday-first grid: blanks before the 1st, then every Day of the month.
  const lead = weekDays(weekOf(from)).findIndex((d) => d === from)
  const cells: Array<string | null> = Array.from({ length: lead }, () => null)
  for (let d = from; d <= to; d = addDays(d, 1)) cells.push(d)

  const year = yearOf(month)

  return (
    <div data-testid="month-view">
      <div className="period-header">
        <button type="button" className="icon-btn" aria-label={t('plan.prev')} onClick={() => onMonth(addMonths(month, -1))}>
          ‹
        </button>
        <h2 data-testid="period-label">{formatMonthLabel(month, lang)}</h2>
        <button type="button" className="icon-btn" aria-label={t('plan.next')} onClick={() => onMonth(addMonths(month, 1))}>
          ›
        </button>
      </div>

      <div className="cal">
        <div className="cal-head" aria-hidden="true">
          {weekDays(weekOf(from)).map((d) => (
            <span key={d}>
              {formatWeekday(d, lang, 'narrow')}
            </span>
          ))}
        </div>
        <div className="cal-grid" data-testid="cal-grid">
          {cells.map((date, i) => {
            if (!date) return <span key={`b${i}`} className="cal-cell is-blank" aria-hidden="true" />
            const mood = moodOf.get(date)
            const hasNotes = noted.has(date)
            const props = {
              className: `cal-cell${mood ? ` mood-${mood}` : ''}${isFutureDate(date, today) ? ' is-future' : ''}`,
              'aria-label': formatDateLong(date, lang),
              'data-date': date,
              'data-mood': mood,
              'data-notes': hasNotes ? 'true' : undefined,
            }
            const inner = (
              <>
                <span className="cal-num">{Number(date.slice(8))}</span>
                {hasNotes && <span className="cal-dot" data-testid="cal-dot" aria-hidden="true" />}
              </>
            )
            return isFutureDate(date, today) ? (
              <span key={date} {...props} aria-disabled="true">
                {inner}
              </span>
            ) : (
              <a key={date} {...props} href={dayHref(date)}>
                {inner}
              </a>
            )
          })}
        </div>
      </div>

      <section className="card" data-testid="starred-notes">
        <h2>{t('period.starred')}</h2>
        {starred.length === 0 ? (
          <p className="muted">—</p>
        ) : (
          <ul className="starred-list">
            {starred.map((n) => (
              <li key={n.id}>{`${formatDate(n.date, lang)} · ${n.text}`}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" data-testid="month-goals">
        <h2>{t('period.monthGoals')}</h2>
        {!goals || goals.length === 0 ? (
          <p className="muted">—</p>
        ) : (
          <ul className="goal-list">
            {goals.map((g) => (
              <li key={g.id} className={`goal is-${g.status}`}>
                <span aria-hidden="true">{STATUS_MARK[g.status]}</span>
                <span className="goal-text">{g.text}</span>
                <span className="muted">{g.status === 'carried' ? t('plan.carried') : t(`review.status.${g.status}`)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SummaryCard level="month" period={month} />
      <a className="btn" href={reviewHref('month', month)}>
        {t('period.reviewMonth')}
      </a>
      <a className="btn" href={reviewHref('year', year)}>
        {t('period.reviewYear', { year })}
      </a>
    </div>
  )
}
