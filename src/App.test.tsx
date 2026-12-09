import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db/schema'
import { getMeta, updateMeta } from './db/meta'
import { renderWithProviders, stubStandalone } from './test/render'
import { seedDb } from './test/db'

// The real screens are replaced by later tasks; these tests pin the shell's contract with them.
vi.mock('./ui/today/TodayScreen', () => ({
  TodayScreen: ({ day }: { day: string }) => <div data-testid="today" data-day={day} />,
}))
vi.mock('./ui/plan/PlanScreen', () => ({
  PlanScreen: ({ week }: { week?: string }) => <div data-testid="plan" data-week={week ?? ''} />,
}))
vi.mock('./ui/review/ReviewScreen', () => ({
  ReviewScreen: ({ level, period }: { level: string; period: string }) => (
    <div data-testid="review" data-level={level} data-period={period} />
  ),
}))
vi.mock('./ui/search/SearchScreen', () => ({ SearchScreen: () => <div data-testid="search" /> }))
vi.mock('./ui/onboarding/Onboarding', () => ({ Onboarding: () => <div data-testid="onboarding" /> }))
const reviewDue = { value: false }
vi.mock('./ui/review/useReviewDue', () => ({ useReviewDue: () => reviewDue.value }))

import { App } from './App'

const TODAY = '2026-12-09'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 9, 10, 0) })
  stubStandalone(true)
  reviewDue.value = false
  await seedDb()
  await updateMeta({ onboardingDone: true })
})

describe('day routes', () => {
  async function dayShown(hash: string) {
    window.location.hash = hash
    renderWithProviders(<App />)
    return (await screen.findByTestId('today')).getAttribute('data-day')
  }

  it('opens today by default', async () => {
    expect(await dayShown('')).toBe(TODAY)
  })

  it('#/day/2026-12-01 opens that Day', async () => {
    expect(await dayShown('#/day/2026-12-01')).toBe('2026-12-01')
  })

  it('a future date falls back to today', async () => {
    expect(await dayShown('#/day/2026-12-10')).toBe(TODAY)
  })

  it('an impossible date (2026-02-30) falls back to today', async () => {
    expect(await dayShown('#/day/2026-02-30')).toBe(TODAY)
  })

  it('a malformed date (abc) falls back to today', async () => {
    expect(await dayShown('#/day/abc')).toBe(TODAY)
  })

  it('follows hashchange', async () => {
    renderWithProviders(<App />)
    expect((await screen.findByTestId('today')).getAttribute('data-day')).toBe(TODAY)
    act(() => {
      window.location.hash = '#/day/2026-11-30'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(screen.getByTestId('today').getAttribute('data-day')).toBe('2026-11-30')
  })
})

describe('other routes and tabs', () => {
  it('#/search, #/review/<level>/<period> and #/plan?week= open their screens', async () => {
    window.location.hash = '#/search'
    const { unmount } = renderWithProviders(<App />)
    expect(await screen.findByTestId('search')).toBeTruthy()
    unmount()

    window.location.hash = '#/review/month/2026-12'
    const r = renderWithProviders(<App />)
    const review = await screen.findByTestId('review')
    expect(review.getAttribute('data-level')).toBe('month')
    expect(review.getAttribute('data-period')).toBe('2026-12')
    r.unmount()

    window.location.hash = '#/plan?week=2026-12-28'
    renderWithProviders(<App />)
    expect((await screen.findByTestId('plan')).getAttribute('data-week')).toBe('2026-12-28')
  })

  it('the tab bar switches screens via the hash', async () => {
    renderWithProviders(<App />)
    expect(screen.getByRole('tab', { name: 'วันนี้' }).getAttribute('aria-selected')).toBe('true')

    fireEvent.click(screen.getByRole('tab', { name: 'แผน' }))
    expect(window.location.hash).toBe('#/plan')
    expect(screen.getByTestId('plan')).toBeTruthy()

    fireEvent.click(screen.getByRole('tab', { name: 'สัปดาห์' }))
    expect(window.location.hash).toBe('#/week')
    expect(screen.getByTestId('period-screen')).toBeTruthy()

    fireEvent.click(screen.getByRole('tab', { name: 'ตั้งค่า' }))
    expect(window.location.hash).toBe('#/settings')
    expect(screen.getByRole('heading', { name: 'ตั้งค่า' })).toBeTruthy()

    fireEvent.click(screen.getByRole('tab', { name: 'วันนี้' }))
    expect(window.location.hash).toBe('#/today')
    expect(screen.getByTestId('today').getAttribute('data-day')).toBe(TODAY)
  })

  it('keeps Today highlighted on Search and Week highlighted on a Review', async () => {
    window.location.hash = '#/search'
    const { unmount } = renderWithProviders(<App />)
    expect(screen.getByRole('tab', { name: 'วันนี้' }).getAttribute('aria-selected')).toBe('true')
    unmount()
    window.location.hash = '#/review/year/2026'
    renderWithProviders(<App />)
    expect(screen.getByRole('tab', { name: 'สัปดาห์' }).getAttribute('aria-selected')).toBe('true')
  })

  it('feeds the Week tab badge from useReviewDue()', () => {
    renderWithProviders(<App />)
    expect(screen.queryByTestId('tab-badge')).toBeNull()
  })

  it('shows the badge when a Review is due', () => {
    reviewDue.value = true
    renderWithProviders(<App />)
    expect(screen.getByTestId('tab-badge')).toBeTruthy()
  })
})

describe('onboarding overlay', () => {
  it('is rendered while meta.onboardingDone is false, and not once done', async () => {
    await updateMeta({ onboardingDone: false })
    renderWithProviders(<App />)
    expect(await screen.findByTestId('onboarding')).toBeTruthy()
    await act(async () => {
      await updateMeta({ onboardingDone: true })
    })
    await waitFor(() => expect(screen.queryByTestId('onboarding')).toBeNull())
  })

  it('is not rendered before the meta row is read', () => {
    renderWithProviders(<App />)
    expect(screen.queryByTestId('onboarding')).toBeNull()
  })
})

describe('language switch (Settings -> ภาษา / Language)', () => {
  it('re-renders the tab labels immediately and persists the choice', async () => {
    window.location.hash = '#/settings'
    renderWithProviders(<App />)
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(['วันนี้', 'สัปดาห์', 'แผน', 'ตั้งค่า'])

    fireEvent.click(await screen.findByRole('button', { name: 'English' }))
    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(['Today', 'Week', 'Plan', 'Settings']),
    )
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy()
    await waitFor(() => expect(document.documentElement.lang).toBe('en'))
    expect((await getMeta(db))!.uiLanguage).toBe('en')

    fireEvent.click(screen.getByRole('button', { name: 'ไทย' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'วันนี้' })).toBeTruthy())
    expect((await getMeta(db))!.uiLanguage).toBe('th')
  })

  it('opens in the stored language', async () => {
    await updateMeta({ uiLanguage: 'en' })
    renderWithProviders(<App />)
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Today' })).toBeTruthy())
  })
})

describe('midnight roll-over on a linked Day', () => {
  function resume() {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }

  it('#/day/<today> moves to #/today and shows the new day, without a Back entry', async () => {
    window.location.hash = '#/day/2026-12-09'
    const historyLength = window.history.length
    renderWithProviders(<App />)
    expect((await screen.findByTestId('today')).getAttribute('data-day')).toBe(TODAY)

    vi.setSystemTime(new Date(2026, 11, 10, 0, 10))
    resume()

    await waitFor(() => expect(screen.getByTestId('today').getAttribute('data-day')).toBe('2026-12-10'))
    expect(window.location.hash).toBe('#/today')
    expect(window.history.length).toBe(historyLength)
  })

  it('#/day/<an older date> is unchanged after the roll-over', async () => {
    window.location.hash = '#/day/2026-12-01'
    renderWithProviders(<App />)
    expect((await screen.findByTestId('today')).getAttribute('data-day')).toBe('2026-12-01')

    vi.setSystemTime(new Date(2026, 11, 10, 0, 10))
    resume()

    expect(window.location.hash).toBe('#/day/2026-12-01')
    expect(screen.getByTestId('today').getAttribute('data-day')).toBe('2026-12-01')
  })

  it('a non-Day route is not touched by the roll-over', async () => {
    window.location.hash = '#/settings'
    renderWithProviders(<App />)
    await screen.findByRole('tab', { name: 'ตั้งค่า' })
    vi.setSystemTime(new Date(2026, 11, 10, 0, 10))
    resume()
    expect(window.location.hash).toBe('#/settings')
  })
})
