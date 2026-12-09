import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateMeta } from '../../db/meta'
import { saveReview } from '../../db/reviews'
import { seedDb } from '../../test/db'
import { renderWithProviders, stubStandalone } from '../../test/render'
import { App } from '../../App'

const NOW = new Date(2026, 11, 9, 12, 0) // Wed 9 Dec 2026

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW, shouldAdvanceTime: true })
  stubStandalone(true)
  await seedDb(() => NOW.getTime())
  await updateMeta({ onboardingDone: true })
})
afterEach(() => vi.useRealTimers())

describe('tab badge', () => {
  it('renders on the Week tab when a Review is due', async () => {
    await updateMeta({ firstUseAt: new Date(2026, 10, 1).getTime() }) // used since 1 Nov: last Week and 2026-11 are due
    renderWithProviders(<App />)
    expect(await screen.findByTestId('tab-badge')).toBeTruthy()
  })

  it('is absent when nothing is due', async () => {
    renderWithProviders(<App />)
    await screen.findByRole('tablist')
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByTestId('tab-badge')).toBeNull()
  })

  it('goes away once every due Review has an answer', async () => {
    await updateMeta({ firstUseAt: new Date(2026, 10, 1).getTime() })
    for (const [level, period] of [
      ['month', '2026-11'],
      ['week', '2026-11-30'],
    ] as const) {
      await saveReview(level, period, { best: 'ok', missed: '', focus: '' })
    }
    renderWithProviders(<App />)
    await screen.findByRole('tablist')
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByTestId('tab-badge')).toBeNull()
  })
})
