import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { updateMeta } from '../../db/meta'
import { addPlanItem } from '../../db/plan'
import { getReview, saveReview } from '../../db/reviews'
import { db } from '../../db/schema'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'
import { ReviewScreen } from './ReviewScreen'

beforeEach(async () => {
  await seedDb()
  await updateMeta({ uiLanguage: 'en' })
})

const renderReview = (level: 'week' | 'month' | 'year', period: string) =>
  renderWithProviders(<ReviewScreen level={level} period={period} />, { initialLang: 'en' })

describe('Review prompts', () => {
  it('shows the three prompts in English for each level', async () => {
    const { unmount } = renderReview('week', '2026-12-07')
    expect(await screen.findByLabelText('The best thing this week was…')).toBeTruthy()
    expect(screen.getByLabelText("What didn't go to plan…")).toBeTruthy()
    expect(screen.getByLabelText("Next week I'll focus on…")).toBeTruthy()
    unmount()
    renderReview('month', '2026-12')
    expect(await screen.findByLabelText('The best thing this month was…')).toBeTruthy()
    expect(screen.getByLabelText("Next month I'll focus on…")).toBeTruthy()
  })

  it('shows the Thai prompts', async () => {
    await updateMeta({ uiLanguage: 'th' })
    renderWithProviders(<ReviewScreen level="year" period="2026" />, { initialLang: 'th' })
    expect(await screen.findByLabelText('ดีที่สุดของปีนี้คือ…')).toBeTruthy()
    expect(screen.getByLabelText('อะไรไม่เป็นไปตามแผน…')).toBeTruthy()
    expect(screen.getByLabelText('ปีหน้าจะโฟกัส…')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'ทบทวนปี 2026' })).toBeTruthy()
  })
})

describe('autosave', () => {
  it('saves on blur and reloads the answers', async () => {
    const user = userEvent.setup()
    const { unmount } = renderReview('week', '2026-12-07')
    await user.type(await screen.findByLabelText('The best thing this week was…'), 'Finished the report')
    await user.tab()
    await waitFor(async () => expect((await getReview('week', '2026-12-07'))?.best).toBe('Finished the report'))
    unmount()
    renderReview('week', '2026-12-07')
    expect(((await screen.findByLabelText('The best thing this week was…')) as HTMLTextAreaElement).value).toBe('Finished the report')
  })

  it('saves on visibilitychange without a blur', async () => {
    const user = userEvent.setup()
    renderReview('month', '2026-12')
    await user.type(await screen.findByLabelText("What didn't go to plan…"), 'Sleep')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(async () => expect((await getReview('month', '2026-12'))?.missed).toBe('Sleep'))
  })

  it('saves on pagehide', async () => {
    const user = userEvent.setup()
    renderReview('year', '2026')
    await user.type(await screen.findByLabelText("Next year I'll focus on…"), 'Health')
    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })
    await waitFor(async () => expect((await getReview('year', '2026'))?.focus).toBe('Health'))
  })

  it('saves when leaving the screen (unmount)', async () => {
    const user = userEvent.setup()
    const { unmount } = renderReview('week', '2026-12-14')
    await user.type(await screen.findByLabelText('The best thing this week was…'), 'abc')
    unmount()
    await waitFor(async () => expect((await getReview('week', '2026-12-14'))?.best).toBe('abc'))
  })

  it('does not create an empty Review when nothing was typed', async () => {
    const { unmount } = renderReview('week', '2026-12-07')
    const box = await screen.findByLabelText('The best thing this week was…')
    fireEvent.blur(box)
    unmount()
    await new Promise((r) => setTimeout(r, 30))
    expect(await db.reviews.count()).toBe(0)
  })

  it('an existing Review can be emptied (all answers may be empty)', async () => {
    await saveReview('week', '2026-12-07', { best: 'x', missed: '', focus: '' })
    const user = userEvent.setup()
    renderReview('week', '2026-12-07')
    const box = await screen.findByLabelText('The best thing this week was…')
    expect((box as HTMLTextAreaElement).value).toBe('x')
    await user.clear(box)
    await user.tab()
    await waitFor(async () => expect((await getReview('week', '2026-12-07'))?.best).toBe(''))
  })
})

describe('summary', () => {
  it('renders the period summary', async () => {
    renderReview('week', '2026-12-07')
    expect(await screen.findByTestId('period-summary')).toBeTruthy()
  })
})

describe('unfinished items and Carry Over', () => {
  it('lists only open items of that level and period', async () => {
    await addPlanItem({ level: 'week', period: '2026-12-07', text: 'open task' })
    const d = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'done task' })
    await db.planItems.update(d.id, { status: 'done' })
    await addPlanItem({ level: 'week', period: '2026-12-14', text: 'other week' })
    renderReview('week', '2026-12-07')
    expect(await screen.findByText('open task')).toBeTruthy()
    expect(screen.queryByText('done task')).toBeNull()
    expect(screen.queryByText('other week')).toBeNull()
  })

  it('Carry over creates exactly one open copy in the next period and marks the original carried', async () => {
    const user = userEvent.setup()
    const orig = await addPlanItem({ level: 'week', period: '2026-12-28', text: 'Call mum', areaId: 'x' })
    renderReview('week', '2026-12-28')
    const row = (await screen.findByText('Call mum')).closest('li')!
    await user.click(within(row).getByRole('button', { name: 'Carry over' }))
    await waitFor(async () => expect((await db.planItems.get(orig.id))!.status).toBe('carried'))
    const copies = await db.planItems.where('carriedFromId').equals(orig.id).toArray()
    expect(copies).toHaveLength(1)
    expect(copies[0]).toMatchObject({ level: 'week', period: '2027-01-04', text: 'Call mum', status: 'open', areaId: 'x' })
    expect(await db.planItems.count()).toBe(2)
    await waitFor(() => expect(screen.queryByText('Call mum')).toBeNull())
  })

  it('Drop sets the item to dropped and removes it from the list', async () => {
    const user = userEvent.setup()
    const orig = await addPlanItem({ level: 'month', period: '2026-12', text: 'Read' })
    renderReview('month', '2026-12')
    const row = (await screen.findByText('Read')).closest('li')!
    await user.click(within(row).getByRole('button', { name: 'Drop' }))
    await waitFor(async () => expect((await db.planItems.get(orig.id))!.status).toBe('dropped'))
    expect(await db.planItems.count()).toBe(1)
  })

  it('Thai buttons: ยกไป{ช่วงหน้า} and ตัดทิ้ง', async () => {
    await updateMeta({ uiLanguage: 'th' })
    await addPlanItem({ level: 'week', period: '2026-12-07', text: 'งาน' })
    renderWithProviders(<ReviewScreen level="week" period="2026-12-07" />, { initialLang: 'th' })
    expect(await screen.findByRole('button', { name: 'ยกไปสัปดาห์หน้า' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'ตัดทิ้ง' })).toBeTruthy()
  })
})

describe('Year Review', () => {
  it('lists every Year Goal with its status and its count of done Month Goals', async () => {
    const a = await addPlanItem({ level: 'year', period: '2026', text: 'Get fit' })
    const b = await addPlanItem({ level: 'year', period: '2026', text: 'Learn Thai' })
    const c = await addPlanItem({ level: 'year', period: '2026', text: 'Old idea' })
    await db.planItems.update(b.id, { status: 'done' })
    await db.planItems.update(c.id, { status: 'dropped' })
    const m1 = await addPlanItem({ level: 'month', period: '2026-03', text: 'm1', parentId: a.id })
    const m2 = await addPlanItem({ level: 'month', period: '2026-04', text: 'm2', parentId: a.id })
    await addPlanItem({ level: 'month', period: '2026-05', text: 'm3', parentId: a.id })
    await db.planItems.update(m1.id, { status: 'done' })
    await db.planItems.update(m2.id, { status: 'done' })
    renderReview('year', '2026')
    const goals = within(await screen.findByTestId('year-goals'))
    const goalA = (await goals.findByText('Get fit')).closest('li')!
    expect(within(goalA).getByText('Open')).toBeTruthy()
    expect(await within(goalA).findByText('2 Month Goals done')).toBeTruthy()
    const goalB = goals.getByText('Learn Thai').closest('li')!
    expect(within(goalB).getByText('Done')).toBeTruthy()
    expect(await within(goalB).findByText('0 Month Goals done')).toBeTruthy()
    const goalC = goals.getByText('Old idea').closest('li')!
    expect(within(goalC).getByText('Dropped')).toBeTruthy()
  })

  it('Carry over a Year Goal goes to next year', async () => {
    const user = userEvent.setup()
    const y = await addPlanItem({ level: 'year', period: '2026', text: 'Get fit' })
    renderReview('year', '2026')
    const unfinished = await screen.findByTestId('unfinished')
    await user.click(within(unfinished).getByRole('button', { name: 'Carry over' }))
    await waitFor(async () => expect((await db.planItems.where('carriedFromId').equals(y.id).toArray())[0]?.period).toBe('2027'))
  })
})
