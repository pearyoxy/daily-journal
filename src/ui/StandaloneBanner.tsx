import { useEffect, useState } from 'react'
import { useT } from '../i18n'
import { isStandalone } from './standalone'

/** Non-blocking notice shown only when the app runs in a browser tab. */
export function StandaloneBanner() {
  const { t } = useT()
  const [standalone, setStandalone] = useState(isStandalone)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(display-mode: standalone)')
    const onChange = () => setStandalone(isStandalone())
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  if (standalone) return null
  return (
    <div className="banner" role="note">
      {t('banner.standalone')}
    </div>
  )
}
