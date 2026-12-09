import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { listAreas, setAreaHidden } from '../../db/areas'
import { updateMeta } from '../../db/meta'
import { addPlanItem, listPlanItems } from '../../db/plan'
import { db, type PlanLevel } from '../../db/schema'
import { addMonths, addWeeks, currentMonth, currentYear, formatMonthLabel, formatWeekLabel, todayLocal, weekOf } from '../../domain/dates'
import { I18nProvider } from '../../i18n'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'
import { PlanScreen } from './PlanScreen'

const YEAR = currentYear()
const MONTH = currentMonth()
const WEEK = weekOf(todayLocal())

const LEVELS: Array<{ level: PlanLevel; period: string; testid: string; placeholder: string }> = [
  { level: 'year', period: YEAR, testid: 'plan-year', placeholder: 'Add a Year Goal' },
  { level: 'month', period: MONTH, testid: 'plan-month', placeholder: 'Add a Month Goal' },
  { level: 'week', period: WEEK, testid: 'plan-week', placeholder: 'Add a Week Task' },
]

beforeEach(async () => {
  await seedDb()
  await updateMeta({ uiLanguage: 'en' })
})

function renderPlan(week?: string) {
  return renderWithProviders(<PlanScreen week={week} />, { initialLang: 'en' })
}

async function addVia(section: HTMLElement, placeholder: string, text: string) {
  const user = userEvent.setup()
  await user.type(within(section).getByPlaceholderText(placeholder), text)
  await user.click(within(section).getByRole('button', { name: 'Add' }))
}

describe('PlanScreen sections', () => {
  it('shows the three section titles for the current year, month and Week', async () => {
    renderPlan()
    expect(await screen.findByRole('heading', { name: `🎯 Year ${YEAR}` })).toBeTruthy()
    expect(screen.getByRole('heading', { name: `📅 ${formatMonthLabel(MONTH, 'en')}` })).toBeTruthy()
    expect(screen.getByRole('heading', { name: `🗓 ${formatWeekLabel(WEEK, 'en')}` })).toBeTruthy()
  })

  it('titles follow the language (Thai)', async () => {
    await updateMeta({ uiLanguage: 'th' })
    renderWithProviders(<PlanScreen />, { initialLang: 'th' })
    expect(await screen.findByRole('heading', { name: `🎯 ปี ${YEAR}` })).toBeTruthy()
  })

  it('#/plan?week= opens that Week (even in the future)', async () => {
    const future = addWeeks(WEEK, 30)
    renderPlan(future)
    expect(await screen.findByRole('heading', { name: `🗓 ${formatWeekLabel(future, 'en')}` })).toBeTruthy()
    expect(screen.getByTestId('plan-screen').getAttribute('data-week')).toBe(future)
    // the other two sections stay on the current month / year
    expect(screen.getByRole('heading', { name: `🎯 Year ${YEAR}` })).toBeTruthy()
  })

  it('moves to the week given by a later route change', async () => {
    const { rerender } = renderPlan(WEEK)
    await screen.findByRole('heading', { name: `🗓 ${formatWeekLabel(WEEK, 'en')}` })
    const next = addWeeks(WEEK, 2)
    rerender(
      <I18nProvider initialLang="en">
        <PlanScreen week={next} />
      </I18nProvider>,
    )
    expect(await screen.findByRole('heading', { name: `🗓 ${formatWeekLabel(next, 'en')}` })).toBeTruthy()
  })

  it('navigates each section independently with the arrows, into the future', async () => {
    const user = userEvent.setup()
    renderPlan()
    const year = await screen.findByTestId('plan-year')
    await user.click(within(year).getByRole('button', { name: 'Next' }))
    expect(within(year).getByRole('heading', { name: `🎯 Year ${Number(YEAR) + 1}` })).toBeTruthy()
    await user.click(within(year).getByRole('button', { name: 'Previous' }))
    await user.click(within(year).getByRole('button', { name: 'Previous' }))
    expect(within(year).getByRole('heading', { name: `🎯 Year ${Number(YEAR) - 1}` })).toBeTruthy()
    const month = screen.getByTestId('plan-month')
    await user.click(within(month).getByRole('button', { name: 'Next' }))
    expect(within(month).getByRole('heading', { name: `📅 ${formatMonthLabel(addMonths(MONTH, 1), 'en')}` })).toBeTruthy()
    const week = screen.getByTestId('plan-week')
    await user.click(within(week).getByRole('button', { name: 'Next' }))
    expect(within(week).getByRole('heading', { name: `🗓 ${formatWeekLabel(addWeeks(WEEK, 1), 'en')}` })).toBeTruthy()
    // month/year sections untouched by the week arrows
    expect(within(year).getByRole('heading', { name: `🎯 Year ${Number(YEAR) - 1}` })).toBeTruthy()
  })
})

describe.each(LEVELS)('$level items', ({ level, period, testid, placeholder }) => {
  it('adds with the quick-add input (Add button and Enter), trimmed, and clears the input', async () => {
    const user = userEvent.setup()
    renderPlan()
    const section = await screen.findByTestId(testid)
    await addVia(section, placeholder, '  first  ')
    expect(await within(section).findByText('first')).toBeTruthy()
    await user.type(within(section).getByPlaceholderText(placeholder), 'second{Enter}')
    expect(await within(section).findByText('second')).toBeTruthy()
    expect((within(section).getByPlaceholderText(placeholder) as HTMLInputElement).value).toBe('')
    expect((await listPlanItems(level, period)).map((i) => [i.text, i.status])).toEqual([
      ['first', 'open'],
      ['second', 'open'],
    ])
  })

  it('does not add empty text', async () => {
    const user = userEvent.setup()
    renderPlan()
    const section = await screen.findByTestId(testid)
    await user.type(within(section).getByPlaceholderText(placeholder), '   ')
    await user.click(within(section).getByRole('button', { name: 'Add' }))
    expect(await listPlanItems(level, period)).toEqual([])
  })

  it('ticks and unticks (open <-> done)', async () => {
    const user = userEvent.setup()
    const item = await addPlanItem({ level, period, text: 'tick me' })
    renderPlan()
    const section = await screen.findByTestId(testid)
    const box = await within(section).findByRole('checkbox', { name: 'tick me' })
    await user.click(box)
    await waitFor(async () => expect((await db.planItems.get(item.id))!.status).toBe('done'))
    await waitFor(() => expect((box as HTMLInputElement).checked).toBe(true))
    await user.click(box)
    await waitFor(async () => expect((await db.planItems.get(item.id))!.status).toBe('open'))
  })

  it('edits the text; empty text cannot be saved', async () => {
    const user = userEvent.setup()
    const item = await addPlanItem({ level, period, text: 'old' })
    renderPlan()
    const section = await screen.findByTestId(testid)
    await user.click(await within(section).findByRole('button', { name: 'old' }))
    const input = within(section).getByLabelText('Text')
    await user.clear(input)
    expect((within(section).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    await user.type(input, '  new  ')
    await user.click(within(section).getByRole('button', { name: 'Save' }))
    expect(await within(section).findByText('new')).toBeTruthy()
    expect((await db.planItems.get(item.id))!.text).toBe('new')
    expect(within(section).queryByLabelText('Text')).toBeNull()
  })

  it('cancel discards edits', async () => {
    const user = userEvent.setup()
    const item = await addPlanItem({ level, period, text: 'keep' })
    renderPlan()
    const section = await screen.findByTestId(testid)
    await user.click(await within(section).findByRole('button', { name: 'keep' }))
    await user.type(within(section).getByLabelText('Text'), ' extra')
    await user.click(within(section).getByRole('button', { name: 'Cancel' }))
    expect((await db.planItems.get(item.id))!.text).toBe('keep')
    expect(within(section).getByRole('button', { name: 'keep' })).toBeTruthy()
  })

  it('drops an item (struck through and greyed) and restores it', async () => {
    const user = userEvent.setup()
    const item = await addPlanItem({ level, period, text: 'drop me' })
    renderPlan()
    const section = await screen.findByTestId(testid)
    await user.click(await within(section).findByRole('button', { name: 'drop me' }))
    await user.click(within(section).getByRole('button', { name: 'Drop' }))
    await waitFor(async () => expect((await db.planItems.get(item.id))!.status).toBe('dropped'))
    const row = (await within(section).findByText('drop me')).closest('li')!
    expect(row.classList.contains('is-dropped')).toBe(true)
    expect((within(row).getByRole('checkbox') as HTMLInputElement).disabled).toBe(true)
    await user.click(within(section).getByRole('button', { name: 'drop me' }))
    await user.click(within(section).getByRole('button', { name: 'Restore' }))
    await waitFor(async () => expect((await db.planItems.get(item.id))!.status).toBe('open'))
  })

  it('deletes only after confirmation', async () => {
    const user = userEvent.setup()
    const item = await addPlanItem({ level, period, text: 'bye' })
    renderPlan()
    const section = await screen.findByTestId(testid)
    await user.click(await within(section).findByRole('button', { name: 'bye' }))
    await user.click(within(section).getByRole('button', { name: 'Delete' }))
    expect(within(section).getByText('Delete this item?')).toBeTruthy()
    await user.click(within(section).getByRole('button', { name: 'Cancel' }))
    expect(await db.planItems.get(item.id)).toBeDefined()
    // back in the edit form
    await user.click(within(section).getByRole('button', { name: 'Delete' }))
    await user.click(within(section).getByRole('button', { name: 'Delete' }))
    await waitFor(async () => expect(await db.planItems.get(item.id)).toBeUndefined())
    await waitFor(() => expect(within(section).queryByText('bye')).toBeNull())
  })

  it('reorders with up/down buttons in edit mode', async () => {
    const user = userEvent.setup()
    await addPlanItem({ level, period, text: 'a' })
    await addPlanItem({ level, period, text: 'b' })
    renderPlan()
    const section = await screen.findByTestId(testid)
    await user.click(await within(section).findByRole('button', { name: 'b' }))
    await user.click(within(section).getByRole('button', { name: 'Move up' }))
    await waitFor(async () => expect((await listPlanItems(level, period)).map((i) => i.text)).toEqual(['b', 'a']))
    // first item: Move up disabled, Move down enabled
    await waitFor(() =>
      expect((within(section).getByRole('button', { name: 'Move up' }) as HTMLButtonElement).disabled).toBe(true),
    )
    await user.click(within(section).getByRole('button', { name: 'Move down' }))
    await waitFor(async () => expect((await listPlanItems(level, period)).map((i) => i.text)).toEqual(['a', 'b']))
    await user.click(within(section).getByRole('button', { name: 'Cancel' }))
    const texts = () => within(section).getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))
    await waitFor(() => expect(texts()).toEqual(['a', 'b']))
  })

  it('shows the soft hint at 6 items, not at 5', async () => {
    const user = userEvent.setup()
    for (let i = 1; i <= 5; i++) await addPlanItem({ level, period, text: `i${i}` })
    renderPlan()
    const section = await screen.findByTestId(testid)
    await within(section).findByText('i5')
    expect(within(section).queryByText('Tip: 5 or fewer')).toBeNull()
    await user.type(within(section).getByPlaceholderText(placeholder), 'i6{Enter}')
    expect(await within(section).findByText('Tip: 5 or fewer')).toBeTruthy()
  })

  it('the hint does not count dropped items', async () => {
    for (let i = 1; i <= 6; i++) {
      const item = await addPlanItem({ level, period, text: `i${i}` })
      if (i === 6) await db.planItems.update(item.id, { status: 'dropped' })
    }
    renderPlan()
    const section = await screen.findByTestId(testid)
    await within(section).findByText('i6')
    expect(within(section).queryByText('Tip: 5 or fewer')).toBeNull()
  })
})

describe('carried items are status-locked', () => {
  it('has a disabled checkbox, a Carried over marker, and an editor without Drop/Restore (edit and Delete stay)', async () => {
    const user = userEvent.setup()
    const item = await addPlanItem({ level: 'week', period: WEEK, text: 'moved on' })
    await db.planItems.update(item.id, { status: 'carried' })
    renderPlan()
    const section = await screen.findByTestId('plan-week')
    const box = (await within(section).findByRole('checkbox', { name: 'moved on' })) as HTMLInputElement
    expect(box.disabled).toBe(true)
    const row = box.closest('li')!
    expect(row.classList.contains('is-carried')).toBe(true)
    expect(within(row).getByText('→ Carried over')).toBeTruthy()
    await user.click(box)
    expect((await db.planItems.get(item.id))!.status).toBe('carried')

    await user.click(within(section).getByRole('button', { name: 'moved on' }))
    expect(within(section).queryByRole('button', { name: 'Drop' })).toBeNull()
    expect(within(section).queryByRole('button', { name: 'Restore' })).toBeNull()
    expect(within(section).getByLabelText('Text')).toBeTruthy()
    expect(within(section).getByRole('button', { name: 'Delete' })).toBeTruthy()
    // editing text keeps the status
    await user.type(within(section).getByLabelText('Text'), '!')
    await user.click(within(section).getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect((await db.planItems.get(item.id))!.text).toBe('moved on!'))
    expect((await db.planItems.get(item.id))!.status).toBe('carried')
  })
})

describe('tap targets', () => {
  it('wraps each Plan checkbox in a label sized as the 44px tap area', async () => {
    await addPlanItem({ level: 'week', period: WEEK, text: 'tap' })
    renderPlan()
    const box = await screen.findByRole('checkbox', { name: 'tap' })
    const wrapper = box.closest('label')
    expect(wrapper).not.toBeNull()
    expect(wrapper!.classList.contains('plan-check')).toBe(true)
  })
})

describe('Month Goal parent link', () => {
  it('picks a parent from that year\'s Year Goals, shows "↳ parent", and can clear it', async () => {
    const user = userEvent.setup()
    const y = await addPlanItem({ level: 'year', period: YEAR, text: 'Get fit' })
    await addPlanItem({ level: 'year', period: String(Number(YEAR) + 1), text: 'Next year goal' })
    const m = await addPlanItem({ level: 'month', period: MONTH, text: 'Run 5k' })
    renderPlan()
    const section = await screen.findByTestId('plan-month')
    await user.click(await within(section).findByRole('button', { name: 'Run 5k' }))
    const select = within(section).getByLabelText('Year Goal') as HTMLSelectElement
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(['None', 'Get fit'])
    await user.selectOptions(select, y.id)
    await user.click(within(section).getByRole('button', { name: 'Save' }))
    expect(await within(section).findByText('↳ Get fit')).toBeTruthy()
    expect((await db.planItems.get(m.id))!.parentId).toBe(y.id)

    await user.click(within(section).getByRole('button', { name: 'Run 5k' }))
    await user.selectOptions(within(section).getByLabelText('Year Goal'), '')
    await user.click(within(section).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(within(section).queryByText('↳ Get fit')).toBeNull())
    expect((await db.planItems.get(m.id))!.parentId).toBeUndefined()
  })

  it('has no parent picker on Year Goals or Week Tasks', async () => {
    const user = userEvent.setup()
    await addPlanItem({ level: 'year', period: YEAR, text: 'Y' })
    await addPlanItem({ level: 'week', period: WEEK, text: 'W' })
    renderPlan()
    for (const [testid, name] of [['plan-year', 'Y'], ['plan-week', 'W']] as const) {
      const section = await screen.findByTestId(testid)
      await user.click(await within(section).findByRole('button', { name }))
      expect(within(section).queryByLabelText('Year Goal')).toBeNull()
      await user.click(within(section).getByRole('button', { name: 'Cancel' }))
    }
  })

  it('deleting the Year Goal clears the link shown on the Month Goal', async () => {
    const user = userEvent.setup()
    const y = await addPlanItem({ level: 'year', period: YEAR, text: 'Get fit' })
    const m = await addPlanItem({ level: 'month', period: MONTH, text: 'Run', parentId: y.id })
    renderPlan()
    expect(await screen.findByText('↳ Get fit')).toBeTruthy()
    const year = screen.getByTestId('plan-year')
    await user.click(within(year).getByRole('button', { name: 'Get fit' }))
    await user.click(within(year).getByRole('button', { name: 'Delete' }))
    await user.click(within(year).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('↳ Get fit')).toBeNull())
    expect((await db.planItems.get(m.id))!.parentId).toBeUndefined()
  })
})

describe('Life Area chips', () => {
  it('sets an Area on an item and shows the chip', async () => {
    const user = userEvent.setup()
    await addPlanItem({ level: 'week', period: WEEK, text: 'Gym' })
    renderPlan()
    const section = await screen.findByTestId('plan-week')
    await user.click(await within(section).findByRole('button', { name: 'Gym' }))
    const areas = await listAreas()
    await user.selectOptions(within(section).getByLabelText('Life area'), areas[1].id)
    await user.click(within(section).getByRole('button', { name: 'Save' }))
    expect(await within(section).findByText('💪 Health')).toBeTruthy()
  })

  it('a hidden Area still shows on existing items but is not offered for new ones', async () => {
    const user = userEvent.setup()
    const [work, health] = await listAreas()
    await addPlanItem({ level: 'week', period: WEEK, text: 'Old work task', areaId: work.id })
    await addPlanItem({ level: 'week', period: WEEK, text: 'Other task' })
    await addPlanItem({ level: 'week', period: WEEK, text: 'Health task', areaId: health.id })
    await setAreaHidden(work.id, true)
    renderPlan()
    const section = await screen.findByTestId('plan-week')
    expect(await within(section).findByText('💼 Work')).toBeTruthy()

    // another item: hidden Area is not offered
    await user.click(within(section).getByRole('button', { name: 'Other task' }))
    let options = Array.from((within(section).getByLabelText('Life area') as HTMLSelectElement).options).map((o) => o.textContent)
    expect(options).toEqual(['None', '💪 Health', '❤️ Relationships', '💰 Money', '📚 Learning'])
    await user.click(within(section).getByRole('button', { name: 'Cancel' }))

    // the item that has it keeps it selected (and listed) while editing
    await user.click(within(section).getByRole('button', { name: 'Old work task' }))
    const select = within(section).getByLabelText('Life area') as HTMLSelectElement
    options = Array.from(select.options).map((o) => o.textContent)
    expect(options).toContain('💼 Work')
    expect(select.value).toBe(work.id)
    await user.click(within(section).getByRole('button', { name: 'Cancel' }))
  })
})
