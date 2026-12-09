import { useT } from '../i18n'
import { useServiceWorker } from '../pwa/useServiceWorker'

/** Shown when a new version is waiting. Reloads only when the owner taps it. */
export function UpdatePrompt() {
  const { t } = useT()
  const { needRefresh, update } = useServiceWorker()
  if (!needRefresh) return null
  return (
    <button type="button" className="update-prompt" onClick={update}>
      {t('update.prompt')}
    </button>
  )
}
