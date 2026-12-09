// STUB (Task 5 replaces this file): the Week/Month tab, incl. the สัปดาห์/เดือน segmented switch and the due-Review banner.
import { useT } from '../../i18n'

export function PeriodScreen() {
  const { t } = useT()
  return (
    <section data-testid="period-screen">
      <h1>{t('nav.week')}</h1>
    </section>
  )
}
