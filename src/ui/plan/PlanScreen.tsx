// STUB (Task 4 replaces this file): the Plan tab (Year Goals, Month Goals, Week Tasks).
import { useT } from '../../i18n'

/** `week` is the Monday from `#/plan?week=YYYY-MM-DD`, when present (may be in the future). */
export function PlanScreen({ week }: { week?: string }) {
  const { t } = useT()
  return (
    <section data-testid="plan-screen" data-week={week}>
      <h1>{t('nav.plan')}</h1>
    </section>
  )
}
