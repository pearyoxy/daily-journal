import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { updateMeta } from '../../db/meta'
import { addPlanItem } from '../../db/plan'
import { db } from '../../db/schema'
import { addWeeks, todayLocal, weekOf } from '../../domain/dates'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'
import { PlanScreen } from './PlanScreen'
import { WeekTasksCard } from './WeekTasksCard'

const WEEK = weekOf(todayLocal())

beforeEach(async () => {
  await seedDb()
  await updateMeta({ uiLanguage: 'en' })
})

describe('WeekTasksCard', () => {
  it('lists the Week Tasks with checkboxes and a done/total count', async () => {
    const user = userEvent.setup()
    const a = await addPlanItem({ level: 'week', period: WEEK, text: 'Write report' })
    await addPlanItem({ level: 'week', period: WEEK, text: 'Call mum' })
    await addPlanItem({ level: 'week', period: addWeeks(WEEK, 1), text: 'Other week' })
    renderWithProviders(<WeekTasksCard week={WEEK} />, { initialLang: 'en' })
    expect(await screen.findByText('0/2')).toBeTruthy()
    expect(screen.queryByText('Other week')).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: 'Write report' }))
    expect(await screen.findByText('1/2')).toBeTruthy()
    expect((await db.planItems.get(a.id))!.status).toBe('done')
  })

  it('does not count or list dropped tasks', async () => {
    const a = await addPlanItem({ level: 'week', period: WEEK, text: 'kept' })
    const b = await addPlanItem({ level: 'week', period: WEEK, text: 'dropped one' })
    await db.planItems.update(b.id, { status: 'dropped' })
    renderWithProviders(<WeekTasksCard week={WEEK} />, { initialLang: 'en' })
    expect(await screen.findByText('0/1')).toBeTruthy()
    expect(screen.queryByText('dropped one')).toBeNull()
    expect(a.id).toBeTruthy()
  })

  it('when empty links to the Plan tab on that Week', async () => {
    const future = addWeeks(WEEK, 3)
    renderWithProviders(<WeekTasksCard week={future} />, { initialLang: 'en' })
    const link = await screen.findByRole('link', { name: 'Plan this week' })
    expect(link.getAttribute('href')).toBe(`#/plan?week=${future}`)
    expect(link.classList.contains('plan-this-week')).toBe(true)
  })

  it('shows the link in Thai too', async () => {
    await updateMeta({ uiLanguage: 'th' })
    renderWithProviders(<WeekTasksCard week={WEEK} />, { initialLang: 'th' })
    expect(await screen.findByRole('link', { name: 'วางแผนสัปดาห์นี้' })).toBeTruthy()
  })

  it('reflects ticks made on the Plan tab (and vice versa)', async () => {
    const user = userEvent.setup()
    await addPlanItem({ level: 'week', period: WEEK, text: 'Task A' })
    await addPlanItem({ level: 'week', period: WEEK, text: 'Task B' })
    renderWithProviders(
      <>
        <div data-testid="card">
          <WeekTasksCard week={WEEK} />
        </div>
        <PlanScreen />
      </>,
      { initialLang: 'en' },
    )
    const card = await screen.findByTestId('card')
    await within(card).findByText('0/2')
    const plan = screen.getByTestId('plan-week')
    await user.click(await within(plan).findByRole('checkbox', { name: 'Task A' }))
    await within(card).findByText('1/2')
    expect((within(card).getByRole('checkbox', { name: 'Task A' }) as HTMLInputElement).checked).toBe(true)
    // and the other direction
    await user.click(within(card).getByRole('checkbox', { name: 'Task B' }))
    await waitFor(() => expect((within(plan).getByRole('checkbox', { name: 'Task B' }) as HTMLInputElement).checked).toBe(true))
    await within(card).findByText('2/2')
  })
})
