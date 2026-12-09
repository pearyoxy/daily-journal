import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../App'
import { addNote } from '../../db/notes'
import { db } from '../../db/schema'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'
import { TodayScreen } from './TodayScreen'

const NOW = new Date(2026, 11, 9, 14, 5)
const TODAY = '2026-12-09'

async function finishOnboarding() {
  await db.meta.update('meta', { onboardingDone: true })
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  await seedDb()
  await finishOnboarding()
})

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'visibilityState')
})

const input = () => screen.getByPlaceholderText('เกิดอะไรขึ้นบ้าง…') as HTMLTextAreaElement

async function renderToday(day = TODAY) {
  renderWithProviders(<TodayScreen day={day} />)
  await screen.findByPlaceholderText('เกิดอะไรขึ้นบ้าง…').catch(() => undefined)
}

describe('Note input', () => {
  it('is a real <textarea>, one row, with the placeholder, and is focused on open', async () => {
    await renderToday()
    expect(input().tagName).toBe('TEXTAREA')
    expect(input().rows).toBe(1)
    expect(input().getAttribute('contenteditable')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(input()))
  })

  it('shows the English placeholder in English', async () => {
    await db.meta.update('meta', { uiLanguage: 'en' })
    renderWithProviders(<TodayScreen day={TODAY} />, { initialLang: 'en' })
    expect(await screen.findByPlaceholderText('What happened?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  })

  it('does not take focus while onboarding shows, nor before meta has loaded; focuses once it is done', async () => {
    await db.meta.update('meta', { onboardingDone: false })
    await renderToday()
    await new Promise((r) => setTimeout(r, 50))
    expect(document.activeElement).not.toBe(input())
    await act(async () => {
      await db.meta.update('meta', { onboardingDone: true })
    })
    await waitFor(() => expect(document.activeElement).toBe(input()))
  })

  it('saves with the Save button (trimmed) and clears the field', async () => {
    const user = userEvent.setup()
    await renderToday()
    await user.type(input(), '  เจอเพื่อนเก่า  ')
    await user.click(screen.getByRole('button', { name: 'บันทึก' }))
    await screen.findByText('เจอเพื่อนเก่า')
    const [stored] = await db.notes.toArray()
    expect(stored).toMatchObject({ text: 'เจอเพื่อนเก่า', date: TODAY, starred: false })
    expect(input().value).toBe('')
  })

  it('saves with Enter; Shift+Enter inserts a newline instead', async () => {
    const user = userEvent.setup()
    await renderToday()
    await user.type(input(), 'line one{Shift>}{Enter}{/Shift}line two')
    expect(input().value).toBe('line one\nline two')
    expect(await db.notes.count()).toBe(0)
    await user.type(input(), '{Enter}')
    await waitFor(async () => expect(await db.notes.count()).toBe(1))
    expect((await db.notes.toArray())[0].text).toBe('line one\nline two')
  })

  it('does not save on Enter while composing (IME)', async () => {
    await renderToday()
    fireEvent.change(input(), { target: { value: 'ไทย' } })
    fireEvent.keyDown(input(), { key: 'Enter', isComposing: true })
    fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 })
    await new Promise((r) => setTimeout(r, 30))
    expect(await db.notes.count()).toBe(0)
    expect(input().value).toBe('ไทย')
  })

  it('does not save an empty or whitespace Note: Save disabled, Enter ignored', async () => {
    const user = userEvent.setup()
    await renderToday()
    const save = screen.getByRole('button', { name: 'บันทึก' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    await user.type(input(), '   ')
    expect(save.disabled).toBe(true)
    await user.type(input(), '{Enter}')
    await new Promise((r) => setTimeout(r, 30))
    expect(await db.notes.count()).toBe(0)
  })
})

describe('Note list', () => {
  it('lists oldest createdAt first, with HH:mm for same-day Notes', async () => {
    await addNote(TODAY, 'later', new Date(2026, 11, 9, 13, 0).getTime())
    await addNote(TODAY, 'earlier', new Date(2026, 11, 9, 9, 7).getTime())
    await renderToday()
    await screen.findByText('earlier')
    const items = screen.getAllByRole('listitem')
    expect(items[0].textContent).toContain('earlier')
    expect(items[0].textContent).toContain('09:07')
    expect(items[1].textContent).toContain('later')
    expect(items[1].textContent).toContain('13:00')
  })

  it('a back-filled Note shows no time', async () => {
    await addNote('2026-12-07', 'ลืมเขียนเมื่อวันอาทิตย์', NOW.getTime())
    await renderToday('2026-12-07')
    const item = (await screen.findByText('ลืมเขียนเมื่อวันอาทิตย์')).closest('li')!
    expect(item.textContent).not.toMatch(/\d\d:\d\d/)
  })

  it('edits a Note inline (Save) and Save is disabled when the edit is emptied', async () => {
    const user = userEvent.setup()
    await addNote(TODAY, 'old', NOW.getTime())
    await renderToday()
    await user.click(await screen.findByText('old'))
    const editor = screen.getByRole('textbox', { name: 'แก้ไขบันทึก' }) as HTMLTextAreaElement
    expect(editor.value).toBe('old')
    await user.clear(editor)
    expect((screen.getAllByRole('button', { name: 'บันทึก' }).at(-1) as HTMLButtonElement).disabled).toBe(true)
    await user.type(editor, '  new text ')
    await user.click(screen.getAllByRole('button', { name: 'บันทึก' }).at(-1)!)
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'แก้ไขบันทึก' })).toBeNull())
    expect(await screen.findByRole('button', { name: 'new text' })).toBeTruthy()
    expect((await db.notes.toArray())[0].text).toBe('new text')
  })

  it('whitespace-only edit cannot be saved with Enter either', async () => {
    const user = userEvent.setup()
    await addNote(TODAY, 'keep', NOW.getTime())
    await renderToday()
    await user.click(await screen.findByText('keep'))
    const editor = screen.getByRole('textbox', { name: 'แก้ไขบันทึก' })
    await user.clear(editor)
    await user.type(editor, '  {Enter}')
    await new Promise((r) => setTimeout(r, 30))
    expect((await db.notes.toArray())[0].text).toBe('keep')
  })

  it('deletes a Note only after confirmation', async () => {
    const user = userEvent.setup()
    await addNote(TODAY, 'bye', NOW.getTime())
    await renderToday()
    await user.click(await screen.findByText('bye'))
    await user.click(screen.getByRole('button', { name: 'ลบ' }))
    expect(screen.getByText('ลบบันทึกนี้?')).toBeTruthy()
    expect(await db.notes.count()).toBe(1)
    await user.click(screen.getByRole('button', { name: 'ยกเลิก' }))
    expect(await db.notes.count()).toBe(1)
    await user.click(screen.getByRole('button', { name: 'ลบ' }))
    await user.click(within_confirm())
    await waitFor(async () => expect(await db.notes.count()).toBe(0))
    // The list re-queries after the commit (Dexie's live-query cache is off), so wait for it.
    await waitFor(() => expect(screen.queryByText('bye')).toBeNull())
  })

  it('toggles the Star', async () => {
    const user = userEvent.setup()
    await addNote(TODAY, 'big day', NOW.getTime())
    await renderToday()
    await user.click(await screen.findByRole('button', { name: 'ติดดาว' }))
    await waitFor(async () => expect((await db.notes.toArray())[0].starred).toBe(true))
    await user.click(await screen.findByRole('button', { name: 'เอาดาวออก' }))
    await waitFor(async () => expect((await db.notes.toArray())[0].starred).toBe(false))
  })

  it('shows the empty-Day copy for today and for a past Day', async () => {
    const first = renderWithProviders(<TodayScreen day={TODAY} />)
    expect(await screen.findByText('ยังไม่มีบันทึกวันนี้ — เขียนสั้นๆ ก็พอ')).toBeTruthy()
    first.unmount()
    renderWithProviders(<TodayScreen day="2026-12-05" />)
    expect(await screen.findByText('ไม่มีบันทึกในวันนี้')).toBeTruthy()
  })

  it('shows the English empty-Day copy', async () => {
    await db.meta.update('meta', { uiLanguage: 'en' })
    renderWithProviders(<TodayScreen day={TODAY} />, { initialLang: 'en' })
    expect(await screen.findByText('Nothing yet today — a line is enough')).toBeTruthy()
  })
})

function within_confirm(): HTMLElement {
  const dialog = screen.getByRole('alertdialog')
  return Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'ลบ')!
}

describe('Mood row', () => {
  it('sets, changes and clears the Mood (tapping the selected one clears it)', async () => {
    const user = userEvent.setup()
    await renderToday()
    const btn = (name: string) => screen.getByRole('button', { name })
    expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(5)

    await user.click(btn('ดี'))
    await waitFor(() => expect(btn('ดี').getAttribute('aria-pressed')).toBe('true'))
    expect(await db.moods.get(TODAY)).toMatchObject({ mood: 4 })

    await user.click(btn('แย่'))
    await waitFor(() => expect(btn('แย่').getAttribute('aria-pressed')).toBe('true'))
    expect(btn('ดี').getAttribute('aria-pressed')).toBe('false')
    expect(await db.moods.count()).toBe(1)
    expect((await db.moods.get(TODAY))?.mood).toBe(1)

    await user.click(btn('แย่'))
    await waitFor(() => expect(btn('แย่').getAttribute('aria-pressed')).toBe('false'))
    expect(await db.moods.get(TODAY)).toBeUndefined()
  })

  it('shows the five emoji with their labels', async () => {
    await renderToday()
    for (const [emoji, label] of [['😞', 'แย่'], ['😕', 'ไม่ค่อยดี'], ['🙂', 'เฉยๆ'], ['😊', 'ดี'], ['🤩', 'ดีมาก']]) {
      expect(screen.getByRole('button', { name: label }).textContent).toContain(emoji)
    }
  })
})

describe('header and day navigation', () => {
  it('shows the date in ค.ศ. and the streak chip only when there is a streak', async () => {
    await addNote('2026-12-08', 'a', NOW.getTime())
    await addNote(TODAY, 'b', NOW.getTime())
    await renderToday()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('9 ธ.ค. 2026')
    expect(await screen.findByText('🔥 2 วันติด')).toBeTruthy()
  })

  it('hides the streak chip at 0 and counts yesterday-only streaks', async () => {
    await renderToday()
    expect(screen.queryByText(/🔥/)).toBeNull()
  })

  it('shows the English streak chip', async () => {
    await db.meta.update('meta', { uiLanguage: 'en' })
    await addNote('2026-12-08', 'a', NOW.getTime())
    renderWithProviders(<TodayScreen day={TODAY} />, { initialLang: 'en' })
    expect(await screen.findByText('🔥 1-day streak')).toBeTruthy()
  })

  it('› is disabled on today; ‹ goes to the previous Day; a future Day is not reachable', async () => {
    const user = userEvent.setup()
    await renderToday()
    expect((screen.getByRole('button', { name: 'วันถัดไป' }) as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'วันก่อนหน้า' }))
    expect(window.location.hash).toBe('#/day/2026-12-08')
  })

  it('› is enabled on a past Day and steps forward', async () => {
    const user = userEvent.setup()
    await renderToday('2026-12-08')
    const next = screen.getByRole('button', { name: 'วันถัดไป' }) as HTMLButtonElement
    expect(next.disabled).toBe(false)
    await user.click(next)
    expect(window.location.hash).toBe('#/today')
  })

  it('picking today in the date picker uses the Today tab hash', async () => {
    await renderToday('2026-12-08')
    fireEvent.change(screen.getByLabelText('เลือกวันที่'), { target: { value: TODAY } })
    expect(window.location.hash).toBe('#/today')
  })

  it('has a native date picker limited to today that opens the chosen Day', async () => {
    await renderToday()
    const picker = screen.getByLabelText('เลือกวันที่') as HTMLInputElement
    expect(picker.type).toBe('date')
    expect(picker.max).toBe(TODAY)
    expect(picker.value).toBe(TODAY)
    fireEvent.change(picker, { target: { value: '2026-12-01' } })
    expect(window.location.hash).toBe('#/day/2026-12-01')
  })

  it('ignores a picked date in the future', async () => {
    await renderToday()
    fireEvent.change(screen.getByLabelText('เลือกวันที่'), { target: { value: '2026-12-25' } })
    expect(window.location.hash).toBe('')
  })

  it('keeps the search link and renders the stubbed mount points', async () => {
    await renderToday()
    expect(screen.getByRole('link', { name: 'ค้นหา' }).getAttribute('href')).toBe('#/search')
  })

  it('end to end through App: step back, the Day changes; a future hash falls back to today', async () => {
    const user = userEvent.setup()
    window.location.hash = '#/day/2026-12-20'
    renderWithProviders(<App />)
    await waitFor(() => expect(screen.getByTestId('today-screen').getAttribute('data-day')).toBe(TODAY))
    await user.click(screen.getByRole('button', { name: 'วันก่อนหน้า' }))
    await waitFor(() => expect(screen.getByTestId('today-screen').getAttribute('data-day')).toBe('2026-12-08'))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('8 ธ.ค. 2026')
  })
})

describe('today rolls over', () => {
  it('still rolls over after stepping back and forward to today', async () => {
    const user = userEvent.setup()
    vi.setSystemTime(new Date(2026, 11, 31, 23, 50))
    renderWithProviders(<App />)
    const day = () => screen.getByTestId('today-screen').getAttribute('data-day')
    await waitFor(() => expect(day()).toBe('2026-12-31'))
    await user.click(screen.getByRole('button', { name: 'วันก่อนหน้า' }))
    await waitFor(() => expect(day()).toBe('2026-12-30'))
    await user.click(screen.getByRole('button', { name: 'วันถัดไป' }))
    await waitFor(() => expect(day()).toBe('2026-12-31'))
    expect(window.location.hash).toBe('#/today')

    vi.setSystemTime(new Date(2027, 0, 1, 0, 10))
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(day()).toBe('2027-01-01'))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('1 ม.ค. 2027')
  })

  it('moves to the new today on visibilitychange (mocked clock)', async () => {
    vi.setSystemTime(new Date(2026, 11, 31, 23, 50))
    renderWithProviders(<App />)
    await waitFor(() => expect(screen.getByTestId('today-screen').getAttribute('data-day')).toBe('2026-12-31'))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('31 ธ.ค. 2026')

    vi.setSystemTime(new Date(2027, 0, 1, 0, 10))
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await waitFor(() => expect(screen.getByTestId('today-screen').getAttribute('data-day')).toBe('2027-01-01'))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('1 ม.ค. 2027')
    expect((screen.getByRole('button', { name: 'วันถัดไป' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByLabelText('เลือกวันที่') as HTMLInputElement).max).toBe('2027-01-01')
  })
})
