import { useState } from 'react'
import { areaDisplayName } from '../../db/areas'
import { deletePlanItem, movePlanItem, setPlanStatus, updatePlanItem } from '../../db/plan'
import type { LifeArea, PlanItem } from '../../db/schema'
import { useT } from '../../i18n'

/** Checkbox + text (tap to edit) + Area chip + "↳ parent" for a Month Goal. */
export function PlanItemRow({
  item,
  area,
  parentText,
  onEdit,
}: {
  item: PlanItem
  area?: LifeArea
  parentText?: string
  onEdit: () => void
}) {
  const { t } = useT()
  const inactive = item.status === 'dropped' || item.status === 'carried'
  const cls = `plan-item${item.status === 'dropped' ? ' is-dropped' : ''}${item.status === 'carried' ? ' is-carried' : ''}`
  return (
    <li className={cls}>
      <label className="plan-check">
        <input
          type="checkbox"
          aria-label={item.text}
          checked={item.status === 'done'}
          disabled={inactive}
          onChange={() => void setPlanStatus(item.id, item.status === 'done' ? 'open' : 'done')}
        />
      </label>
      <div className="plan-item-body">
        <button type="button" className="plan-text" onClick={onEdit}>
          {item.text}
        </button>
        {(area || parentText || item.status === 'carried') && (
          <div className="plan-meta">
            {item.status === 'carried' && <span>{`→ ${t('plan.carried')}`}</span>}
            {area && <span className="plan-chip">{`${area.emoji} ${areaDisplayName(area, t)}`}</span>}
            {parentText && <span>{`↳ ${parentText}`}</span>}
          </div>
        )}
      </div>
    </li>
  )
}

/** Inline editor: text, Area, parent (Month Goals), Drop/Restore, Delete (confirmed), reorder. */
export function PlanItemEditor({
  item,
  areas,
  parentOptions,
  isFirst,
  isLast,
  onClose,
}: {
  item: PlanItem
  /** Areas offered: the visible ones plus this item's current Area. */
  areas: LifeArea[]
  /** Year Goals offered (Month Goals only; `undefined` hides the picker). */
  parentOptions?: PlanItem[]
  isFirst: boolean
  isLast: boolean
  onClose: () => void
}) {
  const { t } = useT()
  const [text, setText] = useState(item.text)
  const [areaId, setAreaId] = useState(item.areaId ?? '')
  const [parentId, setParentId] = useState(item.parentId ?? '')
  const [confirming, setConfirming] = useState(false)

  const canSave = text.trim() !== ''

  const save = async () => {
    if (!canSave) return
    await updatePlanItem(item.id, {
      text,
      areaId: areaId || null,
      ...(parentOptions ? { parentId: parentId || null } : {}),
    })
    onClose()
  }

  return (
    <li className="plan-edit-row" style={{ listStyle: 'none' }}>
      <form
        className="plan-edit"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label>
          {t('plan.field.text')}
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <label>
          {t('plan.field.area')}
          <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">{t('plan.none')}</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {`${a.emoji} ${areaDisplayName(a, t)}`}
              </option>
            ))}
          </select>
        </label>
        {parentOptions && (
          <label>
            {t('plan.field.parent')}
            <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">{t('plan.none')}</option>
              {parentOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.text}
                </option>
              ))}
            </select>
          </label>
        )}
        {confirming ? (
          <div className="plan-actions" role="alert">
            <span>{t('plan.deleteConfirm')}</span>
            <button
              type="button"
              className="btn"
              onClick={() => {
                void deletePlanItem(item.id).then(onClose)
              }}
            >
              {t('plan.delete')}
            </button>
            <button type="button" className="btn" onClick={() => setConfirming(false)}>
              {t('plan.cancel')}
            </button>
          </div>
        ) : (
          <>
            <div className="plan-actions">
              <button type="submit" className="btn" disabled={!canSave}>
                {t('plan.save')}
              </button>
              <button type="button" className="btn" onClick={onClose}>
                {t('plan.cancel')}
              </button>
            </div>
            <div className="plan-actions">
              <button type="button" className="btn" disabled={isFirst} onClick={() => void movePlanItem(item.id, 'up')}>
                {t('plan.moveUp')}
              </button>
              <button type="button" className="btn" disabled={isLast} onClick={() => void movePlanItem(item.id, 'down')}>
                {t('plan.moveDown')}
              </button>
              {item.status === 'carried' ? null : item.status === 'dropped' ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    void setPlanStatus(item.id, 'open').then(onClose)
                  }}
                >
                  {t('plan.restore')}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    void setPlanStatus(item.id, 'dropped').then(onClose)
                  }}
                >
                  {t('plan.drop')}
                </button>
              )}
              <button type="button" className="btn" onClick={() => setConfirming(true)}>
                {t('plan.delete')}
              </button>
            </div>
          </>
        )}
      </form>
    </li>
  )
}
