import { useT, type TKey } from '../i18n'
import type { TabId } from '../routes'

export type { TabId } from '../routes'

export const TABS: ReadonlyArray<{ id: TabId; labelKey: TKey; icon: string }> = [
  { id: 'today', labelKey: 'nav.today', icon: '✏️' },
  { id: 'week', labelKey: 'nav.week', icon: '🗓' },
  { id: 'plan', labelKey: 'nav.plan', icon: '🎯' },
  { id: 'settings', labelKey: 'nav.settings', icon: '⚙️' },
]

interface Props {
  active: TabId
  onSelect: (id: TabId) => void
  /** Show the "time to review" dot on the Week/Month tab (fed from `useReviewDue()`). */
  badge?: boolean
}

export function TabBar({ active, onSelect, badge = false }: Props) {
  const { t } = useT()
  return (
    <nav className="tabbar" role="tablist" aria-label={t('nav.mainMenu')}>
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === active}
          aria-label={t(tab.labelKey)}
          className={tab.id === active ? 'tab active' : 'tab'}
          onClick={() => onSelect(tab.id)}
        >
          <span aria-hidden="true" className="tab-icon">
            {tab.icon}
          </span>
          <span className="tab-label">{t(tab.labelKey)}</span>
          {tab.id === 'week' && badge && (
            <span className="tab-badge" data-testid="tab-badge" title={t('nav.reviewDue')} aria-hidden="true" />
          )}
        </button>
      ))}
    </nav>
  )
}
