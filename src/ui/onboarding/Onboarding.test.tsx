import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../App'
import { getMeta, updateMeta } from '../../db/meta'
import { db, type PlanItem } from '../../db/schema'
import { seedDb } from '../../test/db'
import { renderWithProviders, stubStandalone } from '../../test/render'
import { Onboarding } from './Onboarding'

beforeEach(async () => {
  await seedDb()
  await updateMeta({ uiLanguage: 'en' })
})

afterEach(() => {
  vi.useRealTimers()
})

function renderOnboarding(today = '2026-06-15') {
  return renderWithProviders(<Onboarding today={today} />, { initialLang: 'en' })
}

const next = () => screen.getByRole('button', { name: 'Next' })
const skip = () => screen.getByRole('button', { name: 'Skip' })

async function allItems(level: PlanItem['level']) {
  return (await db.planItems.toArray()).filter((i) => i.level === level).sort((a, b) => a.order - b.order)
}

describe('Step 1: language', () => {
  it('switches the UI language immediately', async () => {
    const user = userEvent.setup()
    await updateMeta({ uiLanguage: 'th' })
    renderWithProviders(<Onboarding today="2026-06-15" />, { initialLang: 'th' })
    await user.click(await screen.findByRole('button', { name: 'English' }))
    expect(await screen.findByRole('button', { name: 'Next' })).toBeTruthy()
    expect((await getMeta())?.uiLanguage).toBe('en')
    await user.click(screen.getByRole('button', { name: 'ไทย' }))
    expect(await screen.findByRole('button', { name: 'ถัดไป' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'ข้าม' })).toBeTruthy()
    expect((await getMeta())?.uiLanguage).toBe('th')
  })

  it('Next and Skip both move to Step 2 without saving anything', async () => {
    const user = userEvent.setup()
    renderOnboarding()
    await user.click(await screen.findByRole('button', { name: 'Skip' }))
    expect(await screen.findByText('Set your goals for 2026')).toBeTruthy()
    expect(await db.planItems.count()).toBe(0)
  })
})

describe('targets', () => {
  it('non-December: current year and month, with the full month name', async () => {
    const user = userEvent.setup()
    renderOnboarding('2026-06-15')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Set your goals for 2026')).toBeTruthy()
    await user.click(next())
    expect(await screen.findByText('Goals for June')).toBeTruthy()
  })

  it('December: next year and January (Thai headings)', async () => {
    const user = userEvent.setup()
    await updateMeta({ uiLanguage: 'th' })
    renderWithProviders(<Onboarding today="2026-12-09" />, { initialLang: 'th' })
    await user.click(await screen.findByRole('button', { name: 'ถัดไป' }))
    expect(await screen.findByText('ตั้งเป้าหมายปี 2027')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'ถัดไป' }))
    expect(await screen.findByText('เป้าหมายเดือนมกราคม')).toBeTruthy()
  })

  it('December goals are created for 2027 and 2027-01', async () => {
    const user = userEvent.setup()
    renderOnboarding('2026-12-09')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText('Goal 1'), 'Run a marathon')
    await user.click(next())
    await screen.findByText('Goals for January')
    await user.type(screen.getByLabelText('Goal 1'), 'Train three times')
    await user.click(next())
    await waitFor(async () => expect((await getMeta())?.onboardingDone).toBe(true))
    expect((await allItems('year')).map((i) => [i.period, i.text])).toEqual([['2027', 'Run a marathon']])
    expect((await allItems('month')).map((i) => [i.period, i.text])).toEqual([['2027-01', 'Train three times']])
  })
})

describe('Skip', () => {
  it('Skip on Step 2 does not save that step\'s lines and moves on; Skip on Step 3 finishes', async () => {
    const user = userEvent.setup()
    renderOnboarding()
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText('Goal 1'), 'Typed but skipped')
    await user.click(skip())
    expect(await screen.findByText('Goals for June')).toBeTruthy()
    expect(await db.planItems.count()).toBe(0)
    expect((await getMeta())?.onboardingDone).toBe(false)

    await user.type(screen.getByLabelText('Goal 1'), 'Also skipped')
    await user.click(skip())
    await waitFor(async () => expect((await getMeta())?.onboardingDone).toBe(true))
    expect(await db.planItems.count()).toBe(0)
  })
})

describe('saving', () => {
  it('creates Year Goals and Month Goals with parents; blank lines ignored, text trimmed', async () => {
    const user = userEvent.setup()
    renderOnboarding('2026-06-15')
    await user.click(await screen.findByRole('button', { name: 'Next' }))

    await user.type(screen.getByLabelText('Goal 1'), '  Get fit  ')
    await user.type(screen.getByLabelText('Goal 3'), 'Learn Thai')
    await user.type(screen.getByLabelText('Goal 4'), '   ')
    await user.click(next())

    await screen.findByText('Goals for June')
    await user.type(screen.getByLabelText('Goal 1'), 'Run 5k')
    await user.type(screen.getByLabelText('Goal 2'), 'Read a book')
    await user.type(screen.getByLabelText('Goal 5'), ' Cook weekly ')
    const pickers = screen.getAllByLabelText('Year Goal')
    expect(pickers).toHaveLength(5)
    // Options: none + the two Year Goals just saved.
    expect(within(pickers[0]).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'No Year Goal',
      'Get fit',
      'Learn Thai',
    ])
    await user.selectOptions(pickers[0], 'Get fit')
    await user.selectOptions(pickers[4], 'Learn Thai')
    await user.click(next())

    await waitFor(async () => expect((await getMeta())?.onboardingDone).toBe(true))
    const years = await allItems('year')
    expect(years.map((i) => [i.period, i.text, i.status])).toEqual([
      ['2026', 'Get fit', 'open'],
      ['2026', 'Learn Thai', 'open'],
    ])
    const months = await allItems('month')
    expect(months.map((i) => [i.period, i.text, i.parentId])).toEqual([
      ['2026-06', 'Run 5k', years[0].id],
      ['2026-06', 'Read a book', undefined],
      ['2026-06', 'Cook weekly', years[1].id],
    ])
  })

  it('hides the parent picker when Step 2 was skipped and the year has no goals', async () => {
    const user = userEvent.setup()
    renderOnboarding()
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.click(skip())
    expect(await screen.findByText('Goals for June')).toBeTruthy()
    expect(screen.queryByLabelText('Year Goal')).toBeNull()
  })

  it('hides the picker when Step 2 was completed with only blank lines', async () => {
    const user = userEvent.setup()
    renderOnboarding()
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText('Goal 1'), '   ')
    await user.click(next())
    expect(await screen.findByText('Goals for June')).toBeTruthy()
    expect(screen.queryByLabelText('Year Goal')).toBeNull()
  })

  it('offers existing Year Goals of that year from the DB, even when Step 2 was skipped', async () => {
    const user = userEvent.setup()
    const now = Date.now()
    await db.planItems.bulkAdd([
      { id: 'y1', level: 'year', period: '2026', text: 'Existing goal', status: 'open', order: 0, createdAt: now, updatedAt: now },
      { id: 'y2', level: 'year', period: '2025', text: 'Other year', status: 'open', order: 0, createdAt: now, updatedAt: now },
    ])
    renderOnboarding('2026-06-15')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.click(skip())
    const pickers = await screen.findAllByLabelText('Year Goal')
    expect(within(pickers[0]).getAllByRole('option').map((o) => o.textContent)).toEqual(['No Year Goal', 'Existing goal'])
    await user.type(screen.getByLabelText('Goal 1'), 'Month thing')
    await user.selectOptions(pickers[0], 'Existing goal')
    await user.click(next())
    await waitFor(async () => expect((await getMeta())?.onboardingDone).toBe(true))
    const month = (await allItems('month'))[0]
    expect(month.parentId).toBe('y1')
  })

  it('does not create duplicates on a double click of Next', async () => {
    const user = userEvent.setup()
    renderOnboarding()
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.type(screen.getByLabelText('Goal 1'), 'Once')
    await user.dblClick(next())
    await screen.findByText('Goals for June')
    expect((await allItems('year')).length).toBe(1)
  })
})

describe('inside the App', () => {
  it('shows over the app while onboardingDone is false, and never again once done', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 15, 10, 0) })
    stubStandalone(true)
    const user = userEvent.setup()
    const first = renderWithProviders(<App />, { initialLang: 'en' })
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Skip' }))
    await user.click(within(dialog).getByRole('button', { name: 'Skip' }))
    await user.click(within(dialog).getByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await getMeta())?.onboardingDone).toBe(true)

    first.unmount()
    renderWithProviders(<App />, { initialLang: 'en' })
    await screen.findByRole('tablist')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    vi.useRealTimers()
  })
})
