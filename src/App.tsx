import { useEffect, useState } from 'react'
import { useMeta } from './db/meta'
import { dayHref, parseRoute, tabOf, TAB_HREF, type TabId } from './routes'
import { StandaloneBanner } from './ui/StandaloneBanner'
import { TabBar } from './ui/TabBar'
import { UpdatePrompt } from './ui/UpdatePrompt'
import { useCurrentDay } from './ui/useCurrentDay'
import { Onboarding } from './ui/onboarding/Onboarding'
import { PeriodScreen } from './ui/period/PeriodScreen'
import { PlanScreen } from './ui/plan/PlanScreen'
import { ReviewScreen } from './ui/review/ReviewScreen'
import { useReviewDue } from './ui/review/useReviewDue'
import { SearchScreen } from './ui/search/SearchScreen'
import { SettingsScreen } from './ui/settings/SettingsScreen'
import { TodayScreen } from './ui/today/TodayScreen'

export function App() {
  const [hash, setHash] = useState(() => window.location.hash)
  // A Day opened by link (`#/day/<date>`) pins the screen; when that date was "today" and the app
  // is resumed after midnight, move to the Today tab. replaceState (not location.hash) so Back
  // does not return to yesterday's Day; it fires no hashchange, so sync our state by hand.
  const [today] = useCurrentDay((previous) => {
    if (window.location.hash !== dayHref(previous)) return
    window.history.replaceState(window.history.state, '', TAB_HREF.today)
    setHash(TAB_HREF.today)
  })
  const meta = useMeta()
  const reviewDue = useReviewDue()

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const route = parseRoute(hash, today)

  const select = (id: TabId) => {
    window.location.hash = TAB_HREF[id]
    setHash(TAB_HREF[id])
  }

  return (
    <div className="app">
      <StandaloneBanner />
      <UpdatePrompt />
      <main className="screen">
        <div className="column">
          {route.name === 'day' && <TodayScreen day={route.date} />}
          {route.name === 'search' && <SearchScreen />}
          {route.name === 'week' && <PeriodScreen />}
          {route.name === 'review' && <ReviewScreen level={route.level} period={route.period} />}
          {route.name === 'plan' && <PlanScreen week={route.week} />}
          {route.name === 'settings' && <SettingsScreen />}
        </div>
      </main>
      <TabBar active={tabOf(route)} onSelect={select} badge={reviewDue} />
      {meta?.onboardingDone === false && <Onboarding />}
    </div>
  )
}
