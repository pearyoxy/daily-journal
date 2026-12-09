import { useState, type FormEvent } from 'react'
import { useAreas } from '../../db/areas'
import { addPlanItem, usePlanItems } from '../../db/plan'
import type { PlanLevel } from '../../db/schema'
import { yearOf } from '../../domain/dates'
import { useT, type TKey } from '../../i18n'
import { PlanItemEditor, PlanItemRow } from './PlanItemRow'
import './plan.css'

const SUGGESTED_MAX = 5
const ADD_KEY: Record<PlanLevel, TKey> = { year: 'plan.addYear', month: 'plan.addMonth', week: 'plan.addWeek' }

/** One Plan level for one period: ‹ title ›, quick-add, items, soft size hint. */
export function PlanSection({
  level,
  period,
  title,
  testId,
  onPrev,
  onNext,
}: {
  level: PlanLevel
  period: string
  title: string
  testId: string
  onPrev: () => void
  onNext: () => void
}) {
  const { t } = useT()
  const items = usePlanItems(level, period)
  const areas = useAreas()
  // Month Goals pick a parent from the Year Goals of their own year.
  const yearGoals = usePlanItems('year', level === 'month' ? yearOf(period) : '')
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<{ id: string; period: string } | null>(null)
  const editingId = editing?.period === period ? editing.id : null

  const list = items ?? []
  const planned = list.filter((i) => i.status === 'open' || i.status === 'done').length
  const placeholder = t(ADD_KEY[level])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    await addPlanItem({ level, period, text: draft })
    setDraft('')
  }

  return (
    <section className="card plan-section" data-testid={testId} aria-label={title}>
      <div className="plan-header">
        <button type="button" className="icon-btn" aria-label={t('plan.prev')} onClick={onPrev}>
          ‹
        </button>
        <h2>{title}</h2>
        <button type="button" className="icon-btn" aria-label={t('plan.next')} onClick={onNext}>
          ›
        </button>
      </div>
      {planned > SUGGESTED_MAX && <p className="plan-hint">{t('plan.hint')}</p>}
      <ul className="plan-list">
        {list.map((item, index) => {
          if (item.id === editingId) {
            return (
              <PlanItemEditor
                key={item.id}
                item={item}
                areas={(areas ?? []).filter((a) => !a.hidden || a.id === item.areaId)}
                parentOptions={
                  level === 'month'
                    ? (yearGoals ?? []).filter((g) => g.status !== 'dropped' || g.id === item.parentId)
                    : undefined
                }
                isFirst={index === 0}
                isLast={index === list.length - 1}
                onClose={() => setEditing(null)}
              />
            )
          }
          const parent = item.parentId ? (yearGoals ?? []).find((g) => g.id === item.parentId) : undefined
          return (
            <PlanItemRow
              key={item.id}
              item={item}
              area={item.areaId ? (areas ?? []).find((a) => a.id === item.areaId) : undefined}
              parentText={parent?.text}
              onEdit={() => setEditing({ id: item.id, period })}
            />
          )
        })}
      </ul>
      <form className="plan-add" onSubmit={(e) => void submit(e)}>
        <input type="text" value={draft} placeholder={placeholder} aria-label={placeholder} onChange={(e) => setDraft(e.target.value)} />
        <button type="submit" className="btn">
          {t('plan.add')}
        </button>
      </form>
    </section>
  )
}
