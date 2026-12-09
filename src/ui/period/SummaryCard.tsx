import { useMeta } from '../../db/meta'
import { MOOD_EMOJI } from '../../db/moods'
import { usePlanItems } from '../../db/plan'
import { todayLocal } from '../../domain/dates'
import { summarize, type PeriodLevel } from '../../domain/summary'
import { useT } from '../../i18n'
import { useCurrentDay } from '../useCurrentDay'
import { usePeriodData } from './usePeriodData'
import './period.css'

/** Period summary: average Mood, Days written / elapsed, Starred, Plan done / total. */
export function SummaryCard({ level, period }: { level: PeriodLevel; period: string }) {
  const { t } = useT()
  const meta = useMeta()
  const [today] = useCurrentDay()
  const data = usePeriodData(level, period)
  const items = usePlanItems(level, period)
  if (!meta || !data || !items) return null

  const s = summarize({
    level,
    period,
    moods: data.moods,
    notes: data.notes,
    planItems: items,
    today,
    firstUseDate: todayLocal(new Date(meta.firstUseAt)),
  })
  const mood = s.avgMood === null || s.avgMoodRounded === null ? '—' : `${MOOD_EMOJI[s.avgMoodRounded]} ${s.avgMood.toFixed(1)}`

  return (
    <section className="card summary-card" data-testid="period-summary">
      <dl className="summary-grid">
        <div>
          <dt>{t('summary.mood')}</dt>
          <dd data-testid="summary-mood">{mood}</dd>
        </div>
        <div>
          <dt>{t('summary.days')}</dt>
          <dd data-testid="summary-days">{`${s.daysWritten}/${s.daysElapsed}`}</dd>
        </div>
        <div>
          <dt>{t('summary.starred')}</dt>
          <dd data-testid="summary-starred">{`★ ${s.starred}`}</dd>
        </div>
        <div>
          <dt>{t('summary.plan')}</dt>
          <dd data-testid="summary-plan">{`${s.planDone}/${s.planTotal}`}</dd>
        </div>
      </dl>
    </section>
  )
}
