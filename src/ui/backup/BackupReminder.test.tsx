import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getMeta } from '../../db/meta'
import { addNote } from '../../db/notes'
import { META_ID, db } from '../../db/schema'
import { parseBackup } from '../../domain/backup'
import { todayLocal } from '../../domain/dates'
import type { Lang } from '../../i18n/lang'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'
import { TodayScreen } from '../today/TodayScreen'
import { BackupReminder } from './BackupReminder'

const FIRST_USE = new Date(2027, 0, 1, 10, 0).getTime()
/** n local calendar days after 2027-01-01, at hour h. */
const day = (n: number, h = 12) => new Date(2027, 0, 1 + n, h, 0)

type ShareFn = (data: ShareData) => Promise<void>

function setNavigatorShare(share?: ShareFn, canShare?: (d: ShareData) => boolean) {
  const nav = navigator as unknown as Record<string, unknown>
  delete nav.share
  delete nav.canShare
  if (share) Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true })
  if (canShare) Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true, writable: true })
}

let anchorClicks = 0

async function addOneNote() {
  await addNote('2027-01-02', 'เจอเพื่อนเก่า', day(1).getTime())
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(day(0))
  await seedDb(() => FIRST_USE)
  setNavigatorShare()
  anchorClicks = 0
  URL.createObjectURL = vi.fn(() => 'blob:test')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => void anchorClicks++)
})

afterEach(() => {
  setNavigatorShare()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const NAME: Record<Lang, string> = { th: 'เตือนสำรองข้อมูล', en: 'Backup reminder' }
const banner = (lang: Lang = 'th') => screen.queryByRole('region', { name: NAME[lang] })

/** Renders and lets the live queries settle, then reports whether the banner is shown. */
async function shownAt(now: Date): Promise<boolean> {
  vi.setSystemTime(now)
  const { unmount } = renderWithProviders(<BackupReminder />)
  await act(async () => {
    await new Promise((r) => setTimeout(r, 100))
  })
  const shown = banner() !== null
  unmount()
  return shown
}

async function openBanner(lang: Lang = 'th') {
  renderWithProviders(<BackupReminder />, { initialLang: lang })
  const region = await screen.findByRole('region', { name: NAME[lang] })
  const btn = within(region).getByRole('button', { name: lang === 'th' ? 'สำรองข้อมูล' : 'Back up now' }) as HTMLButtonElement
  await waitFor(() => expect(btn.disabled).toBe(false))
  return { region, btn }
}

describe('Backup reminder banner: when it shows', () => {
  it('never backed up: hidden at 29 and 30 days after first use, shown at 31', async () => {
    await addOneNote()
    expect(await shownAt(day(29))).toBe(false)
    expect(await shownAt(day(30, 23))).toBe(false)
    expect(await shownAt(day(31, 0))).toBe(true)
  })

  it('with a prior Backup: hidden at 29 and 30 days after it, shown at 31 (firstUseAt ignored)', async () => {
    await addOneNote()
    await db.meta.update(META_ID, { lastBackupAt: day(40, 10).getTime() })
    expect(await shownAt(day(40 + 29))).toBe(false)
    expect(await shownAt(day(40 + 30, 23))).toBe(false)
    expect(await shownAt(day(40 + 31, 0))).toBe(true)
  })

  it('never shows with zero Notes, with or without a prior Backup', async () => {
    expect(await shownAt(day(200))).toBe(false)
    await db.meta.update(META_ID, { lastBackupAt: day(1).getTime() })
    expect(await shownAt(day(200))).toBe(false)
  })
})

describe('Backup reminder banner: content and button', () => {
  it('explains why, in Thai, depending on whether a Backup was ever made', async () => {
    await addOneNote()
    vi.setSystemTime(day(31))
    const first = renderWithProviders(<BackupReminder />)
    expect((await screen.findByRole('region', { name: NAME.th })).textContent).toContain('ยังไม่เคยสำรองข้อมูล')
    first.unmount()
    await db.meta.update(META_ID, { lastBackupAt: day(0).getTime() })
    renderWithProviders(<BackupReminder />)
    expect((await screen.findByRole('region', { name: NAME.th })).textContent).toContain('ไม่ได้สำรองข้อมูลเกิน 30 วันแล้ว')
  })

  it('is fully English when the UI is English', async () => {
    await addOneNote()
    await db.meta.update(META_ID, { uiLanguage: 'en' })
    vi.setSystemTime(day(31))
    const { region } = await openBanner('en')
    expect(region.textContent).toContain('Not backed up yet')
    expect(region.textContent).not.toMatch(/[฀-๿]/)
  })

  it('its button runs Backup (share synchronously in the tap) and the banner disappears once it resolves', async () => {
    await addOneNote()
    vi.setSystemTime(day(31))
    let resolveShare!: () => void
    const share = vi.fn<ShareFn>(() => new Promise<void>((r) => (resolveShare = r)))
    setNavigatorShare(share, () => true)
    const { btn } = await openBanner()

    let syncCalls = -1
    const probe = () => (syncCalls = share.mock.calls.length)
    document.addEventListener('click', probe)
    fireEvent.click(btn)
    document.removeEventListener('click', probe)
    expect(syncCalls).toBe(1)

    const file = share.mock.calls[0][0].files![0]
    expect(file.name).toBe('daily-journal-backup-2027-02-01.json')
    const text = await new Promise<string>((res) => {
      const r = new FileReader()
      r.onload = () => res(r.result as string)
      r.readAsText(file)
    })
    const parsed = parseBackup(text)
    expect(parsed.ok && parsed.backup.notes.length).toBe(1)

    expect(banner()).not.toBeNull()
    await act(async () => resolveShare())
    await waitFor(() => expect(banner()).toBeNull())
    expect((await getMeta())!.lastBackupAt).toBe(day(31).getTime())
  })

  it('stays after a cancelled share', async () => {
    await addOneNote()
    vi.setSystemTime(day(31))
    setNavigatorShare(() => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })), () => true)
    const { btn } = await openBanner()
    fireEvent.click(btn)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 100))
    })
    expect(banner()).not.toBeNull()
    expect((await getMeta())!.lastBackupAt).toBeUndefined()
  })

  it('download path: asks "saved?", and disappears only after "Yes"', async () => {
    await addOneNote()
    vi.setSystemTime(day(31))
    const { region, btn } = await openBanner()
    fireEvent.click(btn)
    expect(anchorClicks).toBe(1)
    fireEvent.click(within(await within(region).findByRole('alertdialog')).getByRole('button', { name: 'ไม่' }))
    await waitFor(() => expect(within(region).queryByRole('alertdialog')).toBeNull())
    expect(banner()).not.toBeNull()

    fireEvent.click(btn)
    fireEvent.click(within(await within(region).findByRole('alertdialog')).getByRole('button', { name: 'ใช่' }))
    await waitFor(() => expect(banner()).toBeNull())
    expect((await getMeta())!.lastBackupAt).toBe(day(31).getTime())
  })

  it('does not hand over data that fails validation; the banner stays and lastBackupAt is unchanged', async () => {
    await addOneNote()
    await db.moods.add({ date: '2027-01-02', mood: 9 as 1, updatedAt: 1 }) // outside the model, written around the repository
    vi.setSystemTime(day(31))
    const share = vi.fn<ShareFn>(() => Promise.resolve())
    setNavigatorShare(share, () => true)
    const { region, btn } = await openBanner()
    fireEvent.click(btn)
    expect((await within(region).findByRole('alert')).textContent).toBe('สำรองข้อมูลไม่สำเร็จ — ข้อมูลบางส่วนผิดรูปแบบ')
    expect(share).not.toHaveBeenCalled()
    expect(anchorClicks).toBe(0)
    expect(banner()).not.toBeNull()
    expect((await getMeta())!.lastBackupAt).toBeUndefined()
  })

  it('is mounted on the Today tab', async () => {
    await addOneNote()
    vi.setSystemTime(day(31))
    renderWithProviders(<TodayScreen day={todayLocal(day(31))} />)
    await screen.findByRole('region', { name: NAME.th })
  })
})
