import { useState } from 'react'
import { weekOf } from '../../domain/dates'
import { useT } from '../../i18n'
import { reviewHref } from '../../routes'
import { useOldestDueReview } from '../review/useDueReviews'
import { useCurrentDay } from '../useCurrentDay'
import { MonthView } from './MonthView'
import { WeekView } from './WeekView'
import './period.css'

type Mode = 'week' | 'month'

/** The Week/Month tab: สัปดาห์ / เดือน switch, the due-Review banner, and the chosen view. */
export function PeriodScreen() {
  const { t } = useT()
  const [today] = useCurrentDay()
  const [mode, setMode] = useState<Mode>('week')
  const [week, setWeek] = useState(() => weekOf(today))
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const due = useOldestDueReview()

  return (
    <section data-testid="period-screen">
      {due && (
        <a className="review-banner" href={reviewHref(due.level, due.period)} data-testid="review-banner">
          {t('nav.reviewDue')}
        </a>
      )}
      <div className="segmented" role="group" aria-label={t('period.switch')}>
        <button type="button" className={`seg${mode === 'week' ? ' active' : ''}`} aria-pressed={mode === 'week'} onClick={() => setMode('week')}>
          {t('nav.week')}
        </button>
        <button type="button" className={`seg${mode === 'month' ? ' active' : ''}`} aria-pressed={mode === 'month'} onClick={() => setMode('month')}>
          {t('period.month')}
        </button>
      </div>
      {mode === 'week' ? (
        <WeekView week={week} today={today} onWeek={setWeek} />
      ) : (
        <MonthView month={month} today={today} onMonth={setMonth} />
      )}
    </section>
  )
}
