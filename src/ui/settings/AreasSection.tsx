import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import {
  addArea,
  areaDisplayName,
  deleteAreaIfUnused,
  moveArea,
  renameArea,
  setAreaHidden,
  useAreas,
} from '../../db/areas'
import { db, type LifeArea } from '../../db/schema'
import { useT } from '../../i18n'
import '../plan/plan.css'

/** Settings -> Life Areas: add, rename, hide/unhide, reorder, delete-if-unused. */
export function AreasSection() {
  const { t } = useT()
  const areas = useAreas()
  // Areas referenced by any PlanItem of any status (cannot be deleted).
  const usedIds = useLiveQuery(async () => new Set(await db.planItems.orderBy('areaId').uniqueKeys()), [])
  const [draft, setDraft] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)

  const list = areas ?? []

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    await addArea({ name: draft })
    setDraft('')
  }

  return (
    <section className="card">
      <h2>{t('areas.title')}</h2>
      <ul className="plan-list">
        {list.map((area, index) => (
          <AreaRow
            key={area.id}
            area={area}
            isFirst={index === 0}
            isLast={index === list.length - 1}
            used={usedIds?.has(area.id) ?? true}
            renaming={renamingId === area.id}
            onRename={() => setRenamingId(area.id)}
            onDone={() => setRenamingId(null)}
          />
        ))}
      </ul>
      <form className="areas-add" onSubmit={(e) => void submit(e)}>
        <input
          type="text"
          value={draft}
          placeholder={t('areas.newName')}
          aria-label={t('areas.newName')}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn">
          {t('areas.add')}
        </button>
      </form>
    </section>
  )
}

function AreaRow({
  area,
  isFirst,
  isLast,
  used,
  renaming,
  onRename,
  onDone,
}: {
  area: LifeArea
  isFirst: boolean
  isLast: boolean
  used: boolean
  renaming: boolean
  onRename: () => void
  onDone: () => void
}) {
  const { t } = useT()
  const [name, setName] = useState('')
  const canSave = name.trim() !== ''

  if (renaming) {
    return (
      <li className="plan-item areas-row">
        <span aria-hidden="true">{area.emoji}</span>
        <form
          className="plan-actions"
          style={{ flex: 1 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (canSave) void renameArea(area.id, name).then(onDone)
          }}
        >
          <input
            type="text"
            aria-label={t('areas.name')}
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            style={{ flex: 1, minWidth: 0 }}
          />
          <button type="submit" className="btn" disabled={!canSave}>
            {t('areas.save')}
          </button>
          <button type="button" className="btn" onClick={onDone}>
            {t('areas.cancel')}
          </button>
        </form>
      </li>
    )
  }

  return (
    <li className={`plan-item areas-row${area.hidden ? ' is-hidden' : ''}`}>
      <span aria-hidden="true">{area.emoji}</span>
      <div className="plan-item-body">
        <span className="plan-text">{areaDisplayName(area, t)}</span>
        {area.hidden && <span className="plan-meta">{t('areas.hidden')}</span>}
        {used && <span className="plan-meta">{t('areas.inUse')}</span>}
      </div>
      <div className="plan-actions">
        <button
          type="button"
          className="btn btn-icon"
          aria-label={t('areas.moveUp')}
          disabled={isFirst}
          onClick={() => void moveArea(area.id, 'up')}
        >
          <span aria-hidden="true">↑</span>
        </button>
        <button
          type="button"
          className="btn btn-icon"
          aria-label={t('areas.moveDown')}
          disabled={isLast}
          onClick={() => void moveArea(area.id, 'down')}
        >
          <span aria-hidden="true">↓</span>
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setName(areaDisplayName(area, t))
            onRename()
          }}
        >
          {t('areas.rename')}
        </button>
        <button type="button" className="btn" onClick={() => void setAreaHidden(area.id, !area.hidden)}>
          {area.hidden ? t('areas.show') : t('areas.hide')}
        </button>
        {!used && (
          <button type="button" className="btn" onClick={() => void deleteAreaIfUnused(area.id)}>
            {t('areas.delete')}
          </button>
        )}
      </div>
    </li>
  )
}
