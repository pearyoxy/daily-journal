import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { updateMeta } from '../../db/meta'
import { db } from '../../db/schema'
import { SearchScreen } from './SearchScreen'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'

async function note(id: string, date: string, text: string, createdAt: number) {
  await db.notes.add({ id, date, text, starred: false, createdAt, updatedAt: createdAt })
}

beforeEach(async () => {
  await seedDb()
  await updateMeta({ uiLanguage: 'en' })
  await note('1', '2026-12-01', 'Coffee with Alice', 10)
  await note('2', '2026-12-09', 'ไปกินข้าวกับเพื่อน', 20)
  await note('3', '2026-12-09', 'More COFFEE today', 30)
  await note('4', '2026-11-20', 'นํ้าใสที่ทะเล', 40) // decomposed sara am
})

function renderSearch() {
  return renderWithProviders(<SearchScreen />, { initialLang: 'en' })
}

describe('SearchScreen', () => {
  it('shows nothing for an empty or whitespace query', async () => {
    const user = userEvent.setup()
    renderSearch()
    const input = await screen.findByPlaceholderText('Search notes')
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByText('No notes found')).toBeNull()
    await user.type(input, '   ')
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByText('No notes found')).toBeNull()
  })

  it('groups results by Day, newest first, with the date and the highlighted match', async () => {
    const user = userEvent.setup()
    renderSearch()
    await user.type(await screen.findByPlaceholderText('Search notes'), 'coffee')

    const headings = await screen.findAllByRole('heading', { level: 2 })
    expect(headings.map((h) => h.textContent)).toEqual(['9 Dec 2026', '1 Dec 2026'])

    const links = screen.getAllByRole('link', { name: /coffee/i }).filter((a) => a.getAttribute('href')?.startsWith('#/day/'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['#/day/2026-12-09', '#/day/2026-12-01'])
    const marks = within(links[0]).getAllByText('COFFEE', { selector: 'mark' })
    expect(marks).toHaveLength(1)
    expect(within(links[1]).getByText('Coffee', { selector: 'mark' })).toBeTruthy()
    expect(links[1].textContent).toBe('Coffee with Alice')
  })

  it('finds Thai text and decomposed-vs-composed Thai text', async () => {
    const user = userEvent.setup()
    renderSearch()
    const input = await screen.findByPlaceholderText('Search notes')
    await user.type(input, 'เพื่อน')
    expect((await screen.findByText('เพื่อน', { selector: 'mark' })).closest('a')?.getAttribute('href')).toBe('#/day/2026-12-09')

    await user.clear(input)
    await user.type(input, 'น้ำ') // composed ำ query vs decomposed stored text
    expect((await screen.findByText('20 Nov 2026', { selector: 'h2' }))).toBeTruthy()
  })

  it('shows "No notes found" when nothing matches', async () => {
    const user = userEvent.setup()
    renderSearch()
    await user.type(await screen.findByPlaceholderText('Search notes'), 'zzzz')
    expect(await screen.findByText('No notes found')).toBeTruthy()
  })

  it('shows dates in Gregorian years in Thai too, and the Thai empty message', async () => {
    await updateMeta({ uiLanguage: 'th' })
    const user = userEvent.setup()
    renderWithProviders(<SearchScreen />, { initialLang: 'th' })
    const input = await screen.findByPlaceholderText('ค้นหาในบันทึก')
    await user.type(input, 'coffee')
    const heading = await screen.findAllByRole('heading', { level: 2 })
    expect(heading[0].textContent).toContain('2026')
    expect(heading[0].textContent).not.toContain('2569')
    await user.clear(input)
    await user.type(input, 'zzzz')
    expect(await screen.findByText('ไม่พบบันทึก')).toBeTruthy()
  })

  it('a result links to #/day/<date> and opens it', async () => {
    const user = userEvent.setup()
    renderSearch()
    await user.type(await screen.findByPlaceholderText('Search notes'), 'Alice')
    const link = (await screen.findByText('Alice', { selector: 'mark' })).closest('a')!
    expect(link.getAttribute('href')).toBe('#/day/2026-12-01')
    await user.click(link)
    await waitFor(() => expect(window.location.hash).toBe('#/day/2026-12-01'))
  })

  it('has a way back to Today', async () => {
    renderSearch()
    const back = await screen.findByRole('link', { name: 'Back' })
    expect(back.getAttribute('href')).toBe('#/today')
  })
})
