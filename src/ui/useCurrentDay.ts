import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { todayLocal } from '../domain/dates'

/**
 * The Day a screen is showing, starting at the current local Day.
 *
 * An installed PWA can sit in the background across midnight. When the app
 * becomes visible again (or the window gets focus) and today has changed since
 * the last check, a screen that was showing what was then today moves to the
 * new today; a screen the owner had navigated elsewhere is left alone. Local
 * date parts only (`todayLocal`), never UTC. `App` uses `[today]` to resolve the
 * default route.
 */
export function useCurrentDay(): [string, Dispatch<SetStateAction<string>>] {
  const [day, setDay] = useState<string>(() => todayLocal())
  const lastToday = useRef<string | null>(null)
  if (lastToday.current === null) lastToday.current = day

  useEffect(() => {
    const check = () => {
      const now = todayLocal()
      const previous = lastToday.current
      if (now === previous) return
      lastToday.current = now
      setDay((shown) => (shown === previous ? now : shown))
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', check)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', check)
    }
  }, [])

  return [day, setDay]
}
