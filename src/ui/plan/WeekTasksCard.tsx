import { setPlanStatus, usePlanItems } from '../../db/plan'
import { useT } from '../../i18n'
import { planHref } from '../../routes'
import './plan.css'

/**
 * The given Week's Tasks with checkboxes and a done/total count. Dropped and
 * carried tasks are left out (like the Plan progress count). When there are
 * none, links to the Plan tab on that Week. `week` is the Monday (YYYY-MM-DD).
 */
export function WeekTasksCard({ week }: { week: string }) {
  const { t } = useT()
  const items = usePlanItems('week', week)
  if (!items) return null
  const tasks = items.filter((i) => i.status === 'open' || i.status === 'done')
  const done = tasks.filter((i) => i.status === 'done').length

  return (
    <section className="card" data-testid="week-tasks-card">
      {tasks.length === 0 ? (
        <a href={planHref(week)}>{t('plan.planThisWeek')}</a>
      ) : (
        <>
          <h2>
            {t('plan.weekTasks')}
            <span className="plan-card-count">{`${done}/${tasks.length}`}</span>
          </h2>
          <ul className="plan-list">
            {tasks.map((task) => (
              <li key={task.id} className="plan-item">
                <label className="plan-item-body" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    aria-label={task.text}
                    checked={task.status === 'done'}
                    onChange={() => void setPlanStatus(task.id, task.status === 'done' ? 'open' : 'done')}
                  />
                  <span>{task.text}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
