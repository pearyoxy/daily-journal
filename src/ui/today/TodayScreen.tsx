// STUB (Task 3 replaces this file). It already wires the mount points other tasks fill:
// <BackupReminder/> (Task 7a), the 🔍 link to #/search (Task 6) and <WeekTasksCard/> (Task 4).
import { weekOf, formatDate } from '../../domain/dates'
import { useT } from '../../i18n'
import { SEARCH_HREF } from '../../routes'
import { BackupReminder } from '../backup/BackupReminder'
import { WeekTasksCard } from '../plan/WeekTasksCard'

/** `day` comes from routing (`#/day/YYYY-MM-DD`, default today); it is never in the future. */
export function TodayScreen({ day }: { day: string }) {
  const { t, lang } = useT()
  return (
    <section data-testid="today-screen" data-day={day}>
      <header className="screen-header">
        <h1>{formatDate(day, lang)}</h1>
        <a className="icon-btn" href={SEARCH_HREF} aria-label={t('today.search')}>
          🔍
        </a>
      </header>
      <BackupReminder />
      <WeekTasksCard week={weekOf(day)} />
    </section>
  )
}
