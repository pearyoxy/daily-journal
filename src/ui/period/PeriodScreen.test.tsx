import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateMeta } from '../../db/meta'
import { setDayMood } from '../../db/moods'
import { addNote, toggleNoteStar } from '../../db/notes'
import { addPlanItem } from '../../db/plan'
import { saveReview } from '../../db/reviews'
import { db } from '../../db/schema'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'
import { PeriodScreen } from './PeriodScreen'

// Wed 9 Dec 2026, local noon. Its Week is Mon 2026-12-07 .. Sun 2026-12-13.
const NOW = new Date(2026, 11, 9, 12, 0)
const at = (date: string) => new Date(`${date}T12:00:00`).getTime()

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW, shouldAdvanceTime: true })
  await seedDb(() => new Date(2026, 11, 7).getTime()) // first use: Monday of this Week, so nothing is due
  await updateMeta({ uiLanguage: 'en' })
})
afterEach(() => vi.useRealTimers())

const renderScreen = () => renderWithProviders(<PeriodScreen />, { initialLang: 'en' })

describe('Week view', () => {
  it('shows the Week label and the segmented switch', async () => {
    renderScreen()
    expect((await screen.findByTestId('period-label')).textContent).toBe('Week 50 · 7–13 Dec')
    expect(screen.getByRole('button', { name: 'Week' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Month' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('shows Mood emojis (or "·") on the 7 Day chips and links Days to #/day/<date>', async () => {
    await setDayMood('2026-12-07', 4, at('2026-12-07'))
    await setDayMood('2026-12-09', 1, at('2026-12-09'))
    renderScreen()
    const chip = await screen.findByRole('link', { name: /Monday 7 December 2026/ })
    await waitFor(() => expect(chip.textContent).toContain('😊'))
    expect(chip.getAttribute('href')).toBe('#/day/2026-12-07')
    expect(chip.textContent).toContain('M')
    expect(screen.getByRole('link', { name: /Wednesday 9 December 2026/ }).textContent).toContain('😞')
    expect(screen.getByRole('link', { name: /Tuesday 8 December 2026/ }).textContent).toContain('·')
  })

  it('future Day chips are greyed and not links', async () => {
    renderScreen()
    await screen.findByTestId('week-view')
    const future = screen.getByLabelText(/Thursday 10 December 2026/)
    expect(future.tagName).not.toBe('A')
    expect(future.getAttribute('aria-disabled')).toBe('true')
    expect(future.classList.contains('is-future')).toBe(true)
    expect(screen.getAllByRole('link', { name: /2026/ })).toHaveLength(3) // Mon, Tue, Wed
  })

  it('tapping a Day chip goes to #/day/<date>', async () => {
    const user = userEvent.setup()
    renderScreen()
    await user.click(await screen.findByRole('link', { name: /Tuesday 8 December 2026/ }))
    expect(window.location.hash).toBe('#/day/2026-12-08')
  })

  it('lists Starred Notes of the Week as "{weekday} · text"', async () => {
    const a = await addNote('2026-12-08', 'Got the job', at('2026-12-08'))
    await addNote('2026-12-08', 'plain', at('2026-12-08'))
    await toggleNoteStar(a.id)
    const old = await addNote('2026-12-02', 'last week star', at('2026-12-02'))
    await toggleNoteStar(old.id)
    renderScreen()
    const card = await screen.findByTestId('starred-notes')
    expect(await within(card).findByText('Tue · Got the job')).toBeTruthy()
    expect(within(card).queryByText(/plain/)).toBeNull()
    expect(within(card).queryByText(/last week star/)).toBeNull()
    expect(within(card).getByRole('heading').textContent).toBe('★ Starred')
  })

  it('shows the Week Tasks card, the summary and the Review button', async () => {
    const t1 = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'Task one' })
    await addPlanItem({ level: 'week', period: '2026-12-07', text: 'Task two' })
    await db.planItems.update(t1.id, { status: 'done' })
    await setDayMood('2026-12-07', 4, at('2026-12-07'))
    await setDayMood('2026-12-08', 5, at('2026-12-08'))
    const n = await addNote('2026-12-08', 'x', at('2026-12-08'))
    await toggleNoteStar(n.id)
    renderScreen()
    expect(await screen.findByText('Task one')).toBeTruthy()
    expect(within(screen.getByTestId('week-tasks-card')).getByText('1/2')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('summary-mood').textContent).toBe('🤩 4.5'))
    expect(screen.getByTestId('summary-days').textContent).toBe('1/3')
    expect(screen.getByTestId('summary-starred').textContent).toBe('★ 1')
    expect(screen.getByTestId('summary-plan').textContent).toBe('1/2')
    expect(screen.getByRole('link', { name: 'Review week' }).getAttribute('href')).toBe('#/review/week/2026-12-07')
  })

  it('summary shows "—" without Moods', async () => {
    renderScreen()
    await waitFor(() => expect(screen.getByTestId('summary-mood').textContent).toBe('—'))
  })

  it('‹ › move between Weeks, including into the future', async () => {
    const user = userEvent.setup()
    renderScreen()
    await screen.findByTestId('week-view')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByTestId('period-label').textContent).toBe('Week 51 · 14–20 Dec')
    expect(screen.getByRole('link', { name: 'Review week' }).getAttribute('href')).toBe('#/review/week/2026-12-14')
    expect(screen.queryAllByRole('link', { name: /2026/ })).toHaveLength(0) // all future: nothing tappable
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    expect(screen.getByTestId('period-label').textContent).toBe('Week 49 · 30 Nov – 6 Dec')
  })
})

describe('Month view', () => {
  async function openMonth() {
    const user = userEvent.setup()
    renderScreen()
    await user.click(await screen.findByRole('button', { name: 'Month' }))
    await screen.findByTestId('month-view')
    return user
  }

  it('shows the month label with ‹ ›', async () => {
    const user = await openMonth()
    expect(screen.getByTestId('period-label').textContent).toBe('December 2026')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByTestId('period-label').textContent).toBe('January 2027')
  })

  it('lays the calendar out Monday-first', async () => {
    const user = await openMonth()
    // Dec 2026 starts on a Tuesday: one blank cell first
    let cells = within(screen.getByTestId('cal-grid')).getAllByText(/^\d+$/)
    expect(cells[0].textContent).toBe('1')
    expect(screen.getByTestId('cal-grid').children[0].classList.contains('is-blank')).toBe(true)
    expect(screen.getByTestId('cal-grid').children[1].textContent).toBe('1')
    expect(cells).toHaveLength(31)
    // Jan 2027 starts on a Friday: four blanks; Feb 2027 starts on a Monday: none
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByTestId('cal-grid').querySelectorAll('.is-blank')).toHaveLength(4)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByTestId('cal-grid').querySelectorAll('.is-blank')).toHaveLength(0)
    cells = within(screen.getByTestId('cal-grid')).getAllByText(/^\d+$/)
    expect(cells).toHaveLength(28)
  })

  it('tints cells by Mood and dots Days that have Notes', async () => {
    await setDayMood('2026-12-02', 5, at('2026-12-02'))
    await setDayMood('2026-12-03', 1, at('2026-12-03'))
    await addNote('2026-12-03', 'hi', at('2026-12-03'))
    await addNote('2026-12-04', 'hi', at('2026-12-04'))
    await openMonth()
    await waitFor(() => expect(screen.getByLabelText(/Wednesday 2 December 2026/).getAttribute('data-mood')).toBe('5'))
    const d2 = screen.getByLabelText(/Wednesday 2 December 2026/)
    const d3 = screen.getByLabelText(/Thursday 3 December 2026/)
    const d4 = screen.getByLabelText(/Friday 4 December 2026/)
    const d5 = screen.getByLabelText(/Saturday 5 December 2026/)
    expect(d2.classList.contains('mood-5')).toBe(true)
    expect(d3.getAttribute('data-mood')).toBe('1')
    expect(d3.classList.contains('mood-1')).toBe(true)
    expect(d4.getAttribute('data-mood')).toBeNull() // no Mood: no tint
    expect(d4.className).not.toMatch(/mood-/)
    expect(d5.getAttribute('data-mood')).toBeNull()
    expect(within(d2).queryByTestId('cal-dot')).toBeNull()
    expect(within(d3).getByTestId('cal-dot')).toBeTruthy()
    expect(within(d4).getByTestId('cal-dot')).toBeTruthy()
    expect(within(d5).queryByTestId('cal-dot')).toBeNull()
  })

  it('past and today cells link to #/day/<date>; future cells are not tappable', async () => {
    const user = await openMonth()
    const today = screen.getByLabelText(/Wednesday 9 December 2026/)
    expect(today.getAttribute('href')).toBe('#/day/2026-12-09')
    const future = screen.getByLabelText(/Thursday 10 December 2026/)
    expect(future.tagName).not.toBe('A')
    expect(future.getAttribute('aria-disabled')).toBe('true')
    expect(future.getAttribute('href')).toBeNull()
    await user.click(screen.getByLabelText(/Tuesday 1 December 2026/))
    expect(window.location.hash).toBe('#/day/2026-12-01')
    await user.click(future)
    expect(window.location.hash).toBe('#/day/2026-12-01')
  })

  it('lists Starred Notes of the month, Month Goals with status, the summary and Review links', async () => {
    const n = await addNote('2026-12-02', 'Big day', at('2026-12-02'))
    await toggleNoteStar(n.id)
    const g1 = await addPlanItem({ level: 'month', period: '2026-12', text: 'Ship v1' })
    const g2 = await addPlanItem({ level: 'month', period: '2026-12', text: 'Read books' })
    await db.planItems.update(g1.id, { status: 'done' })
    await db.planItems.update(g2.id, { status: 'dropped' })
    await addPlanItem({ level: 'month', period: '2026-12', text: 'Walk more' })
    await openMonth()
    expect(await screen.findByText('2 Dec 2026 · Big day')).toBeTruthy()
    const goals = screen.getByTestId('month-goals')
    expect(within(within(goals).getByText('Ship v1').closest('li')!).getByText('Done')).toBeTruthy()
    expect(within(within(goals).getByText('Read books').closest('li')!).getByText('Dropped')).toBeTruthy()
    expect(within(within(goals).getByText('Walk more').closest('li')!).getByText('Open')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('summary-plan').textContent).toBe('1/2'))
    expect(screen.getByTestId('summary-days').textContent).toBe('0/3') // the 2 Dec Note is before first use (7 Dec): not counted
    expect(screen.getByRole('link', { name: 'Review month' }).getAttribute('href')).toBe('#/review/month/2026-12')
  })

  it('"Review {Y}" link is at the bottom in every month', async () => {
    const user = await openMonth()
    const link = () => screen.getByRole('link', { name: /^Review 20\d\d$/ })
    expect(link().textContent).toBe('Review 2026')
    expect(link().getAttribute('href')).toBe('#/review/year/2026')
    // it is the last thing in the view
    expect(screen.getByTestId('month-view').lastElementChild).toBe(link())
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(link().textContent).toBe('Review 2027')
    expect(link().getAttribute('href')).toBe('#/review/year/2027')
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    await user.click(screen.getByRole('button', { name: 'Previous' }))
    expect(link().textContent).toBe('Review 2026') // November
  })

  it('shows the Thai copy', async () => {
    await updateMeta({ uiLanguage: 'th' })
    const user = userEvent.setup()
    renderWithProviders(<PeriodScreen />, { initialLang: 'th' })
    await user.click(await screen.findByRole('button', { name: 'เดือน' }))
    expect(await screen.findByRole('link', { name: 'ทบทวนเดือน' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'ทบทวนปี 2026' })).toBeTruthy()
    expect(screen.getByText('★ เหตุการณ์ที่มาร์กไว้')).toBeTruthy()
  })
})

describe('due-Review banner', () => {
  it('links to the oldest due Review', async () => {
    await updateMeta({ firstUseAt: new Date(2020, 0, 1).getTime() })
    renderScreen()
    const banner = await screen.findByTestId('review-banner')
    expect(banner.textContent).toBe('Time to review')
    // Wed 9 Dec 2026: previous Year (2025), Month (2026-11) and Week are due; the year starts first
    expect(banner.getAttribute('href')).toBe('#/review/year/2025')
  })

  it('moves on to the next oldest once the oldest is answered', async () => {
    await updateMeta({ firstUseAt: new Date(2020, 0, 1).getTime() })
    await saveReview('year', '2025', { best: 'good year', missed: '', focus: '' })
    renderScreen()
    expect((await screen.findByTestId('review-banner')).getAttribute('href')).toBe('#/review/month/2026-11')
  })

  it('a Review with only empty answers is still due', async () => {
    await updateMeta({ firstUseAt: new Date(2020, 0, 1).getTime() })
    await saveReview('year', '2025', { best: '', missed: ' ', focus: '' })
    renderScreen()
    expect((await screen.findByTestId('review-banner')).getAttribute('href')).toBe('#/review/year/2025')
  })

  it('has no banner when nothing is due (first use today)', async () => {
    renderScreen()
    await screen.findByTestId('week-view')
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByTestId('review-banner')).toBeNull()
  })

  it('shows the Thai banner text', async () => {
    await updateMeta({ uiLanguage: 'th', firstUseAt: new Date(2020, 0, 1).getTime() })
    renderWithProviders(<PeriodScreen />, { initialLang: 'th' })
    expect((await screen.findByTestId('review-banner')).textContent).toBe('ถึงเวลาทบทวน')
  })
})
