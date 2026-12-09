import { useState } from 'react'
import {
  addMonths,
  addWeeks,
  addYears,
  currentMonth,
  currentYear,
  formatMonthLabel,
  formatWeekLabel,
  todayLocal,
  weekOf,
} from '../../domain/dates'
import { useT } from '../../i18n'
import { PlanSection } from './PlanSection'

/**
 * The Plan tab: Year Goals, Month Goals, Week Tasks, each with its own ‹ › period
 * navigation (future periods allowed). `week` is the Monday from `#/plan?week=`.
 */
export function PlanScreen({ week }: { week?: string }) {
  const { t, lang } = useT()
  const [year, setYear] = useState(() => currentYear())
  const [month, setMonth] = useState(() => currentMonth())
  const [shownWeek, setShownWeek] = useState(() => week ?? weekOf(todayLocal()))
  // A later route change (`#/plan?week=…`) moves the Week section.
  const [routeWeek, setRouteWeek] = useState(week)
  if (week !== routeWeek) {
    setRouteWeek(week)
    if (week) setShownWeek(week)
  }

  return (
    <section data-testid="plan-screen" data-week={shownWeek}>
      <h1>{t('nav.plan')}</h1>
      <PlanSection
        level="year"
        period={year}
        testId="plan-year"
        title={t('plan.yearTitle', { year })}
        onPrev={() => setYear((y) => addYears(y, -1))}
        onNext={() => setYear((y) => addYears(y, 1))}
      />
      <PlanSection
        level="month"
        period={month}
        testId="plan-month"
        title={t('plan.monthTitle', { month: formatMonthLabel(month, lang) })}
        onPrev={() => setMonth((m) => addMonths(m, -1))}
        onNext={() => setMonth((m) => addMonths(m, 1))}
      />
      <PlanSection
        level="week"
        period={shownWeek}
        testId="plan-week"
        title={t('plan.weekTitle', { label: formatWeekLabel(shownWeek, lang) })}
        onPrev={() => setShownWeek((w) => addWeeks(w, -1))}
        onNext={() => setShownWeek((w) => addWeeks(w, 1))}
      />
    </section>
  )
}
