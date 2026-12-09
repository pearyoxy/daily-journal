import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { carryOverItem, dropItem } from '../../db/carryOver'
import { usePlanItems } from '../../db/plan'
import { getReview, saveReview, type ReviewAnswers } from '../../db/reviews'
import { db } from '../../db/schema'
import { formatMonthLabel, formatWeekLabel } from '../../domain/dates'
import { useT } from '../../i18n'
import type { ReviewLevel } from '../../routes'
import { SummaryCard } from '../period/SummaryCard'
import '../period/period.css'

/** `period` is already validated for `level` (Monday date / YYYY-MM / YYYY) by the router. */
export function ReviewScreen({ level, period }: { level: ReviewLevel; period: string }) {
  // Keyed, so moving to another Review unmounts (and thereby saves) the previous one.
  return <ReviewBody key={`${level}:${period}`} level={level} period={period} />
}

const same = (a: ReviewAnswers, b: ReviewAnswers) => a.best === b.best && a.missed === b.missed && a.focus === b.focus

function ReviewBody({ level, period }: { level: ReviewLevel; period: string }) {
  const { t, lang } = useT()
  const [answers, setAnswers] = useState<ReviewAnswers | null>(null)
  const current = useRef<ReviewAnswers | null>(null)
  const saved = useRef<ReviewAnswers | null>(null)

  // Load once; the textareas appear after the saved answers are known, so typing is never overwritten.
  useEffect(() => {
    let cancelled = false
    void getReview(level, period).then((r) => {
      if (cancelled) return
      const loaded = { best: r?.best ?? '', missed: r?.missed ?? '', focus: r?.focus ?? '' }
      saved.current = loaded
      current.current = loaded
      setAnswers(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [level, period])

  // Writes only when something changed since the last save, so merely opening a Review stores nothing.
  const flush = useCallback(() => {
    const now = current.current
    const before = saved.current
    if (!now || !before || same(now, before)) return
    saved.current = now
    void saveReview(level, period, now)
  }, [level, period])

  useEffect(() => {
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', flush)
      flush() // leaving the screen
    }
  }, [flush])

  const items = usePlanItems(level, period)
  const open = (items ?? []).filter((i) => i.status === 'open')

  const title =
    level === 'week' ? t('period.reviewWeek') : level === 'month' ? t('period.reviewMonth') : t('period.reviewYear', { year: period })
  const subtitle = level === 'week' ? formatWeekLabel(period, lang) : level === 'month' ? formatMonthLabel(period, lang) : undefined
  const thisPeriod = t(`review.this.${level}`)
  const nextPeriod = t(`review.next.${level}`)

  const prompts: Array<{ field: keyof ReviewAnswers; label: string }> = [
    { field: 'best', label: t('review.q1', { period: thisPeriod }) },
    { field: 'missed', label: t('review.q2') },
    { field: 'focus', label: t('review.q3', { period: nextPeriod }) },
  ]

  return (
    <section data-testid="review-screen">
      <h1>{title}</h1>
      {subtitle && <p className="muted">{subtitle}</p>}
      <SummaryCard level={level} period={period} />
      {level === 'year' && <YearGoals year={period} />}

      {answers && (
        <section className="card" data-testid="review-prompts">
          {prompts.map(({ field, label }) => (
            <label key={field} className="review-field">
              <span>{label}</span>
              <textarea
                rows={3}
                value={answers[field]}
                onChange={(e) => {
                  const next = { ...answers, [field]: e.target.value }
                  current.current = next
                  setAnswers(next)
                }}
                onBlur={flush}
              />
            </label>
          ))}
        </section>
      )}

      {open.length > 0 && (
        <section className="card" data-testid="unfinished">
          <h2>{t('review.unfinished')}</h2>
          <ul className="goal-list">
            {open.map((item) => (
              <li key={item.id} className="unfinished-item">
                <div className="goal-text">{item.text}</div>
                <div className="plan-actions">
                  <button type="button" className="btn" onClick={() => void carryOverItem(item.id)}>
                    {t(`review.carry.${level}`)}
                  </button>
                  <button type="button" className="btn" onClick={() => void dropItem(item.id)}>
                    {t('review.drop')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}

/** Every Year Goal with its status and the count of its done child Month Goals. */
function YearGoals({ year }: { year: string }) {
  const { t } = useT()
  const goals = usePlanItems('year', year)
  const doneCounts = useLiveQuery(async () => {
    const ids = (await db.planItems.where('[level+period]').equals(['year', year]).toArray()).map((g) => g.id)
    const children = await db.planItems.where('parentId').anyOf(ids).toArray()
    const counts = new Map<string, number>()
    for (const c of children) if (c.status === 'done' && c.parentId) counts.set(c.parentId, (counts.get(c.parentId) ?? 0) + 1)
    return counts
  }, [year])

  if (!goals || goals.length === 0) return null
  return (
    <section className="card" data-testid="year-goals">
      <h2>{t('review.yearGoals')}</h2>
      <ul className="goal-list">
        {goals.map((g) => (
          <li key={g.id} className={`year-goal goal is-${g.status}`}>
            <span className="goal-text">{g.text}</span>
            <span className="muted">{g.status === 'carried' ? t('plan.carried') : t(`review.status.${g.status}`)}</span>
            {doneCounts && <span className="muted">{t('review.monthGoalsDone', { n: doneCounts.get(g.id) ?? 0 })}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}
