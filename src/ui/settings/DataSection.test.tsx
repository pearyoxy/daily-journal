import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readSnapshot } from '../../db/backup'
import { getMeta } from '../../db/meta'
import { addNote } from '../../db/notes'
import { addPlanItem } from '../../db/plan'
import { META_ID, db } from '../../db/schema'
import { parseBackup, type BackupErrorCode } from '../../domain/backup'
import { FIXTURE_EXPORTED_AT, INVALID_CASES, fixtureData, validBackupText } from '../../domain/backup.fixtures'
import type { Lang } from '../../i18n/lang'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'
import { DataSection } from './DataSection'

/** Local noon: the Backup file name is 2026-12-09 in any zone, and the fixture's timestamps are "past". */
const NOW = new Date(2026, 11, 9, 12, 0)
const FIRST_USE = new Date(2026, 8, 1, 9, 0).getTime()

type ShareFn = (data: ShareData) => Promise<void>
type CanShareFn = (data: ShareData) => boolean

function setNavigatorShare(share?: ShareFn, canShare?: CanShareFn) {
  const nav = navigator as unknown as Record<string, unknown>
  delete nav.share
  delete nav.canShare
  if (share) Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true })
  if (canShare) Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true, writable: true })
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((res) => (resolve = res))
  return { promise, resolve }
}

const domError = (name: string) => Object.assign(new Error(name), { name })

function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsText(blob)
  })
}

const MESSAGES_TH: Record<BackupErrorCode, string> = {
  notJson: 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้ ข้อมูลเดิมไม่ถูกเปลี่ยนแปลง',
  notBackup: 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้ ข้อมูลเดิมไม่ถูกเปลี่ยนแปลง',
  unsupportedVersion: 'ไฟล์สำรองนี้มาจากแอปเวอร์ชันที่ไม่รองรับ ข้อมูลเดิมไม่ถูกเปลี่ยนแปลง',
  invalid: 'ไฟล์สำรองเสียหายหรือข้อมูลไม่ครบ ข้อมูลเดิมไม่ถูกเปลี่ยนแปลง',
  tooLarge: 'ไฟล์นี้ใหญ่เกินกว่าจะเป็นไฟล์สำรอง ข้อมูลเดิมไม่ถูกเปลี่ยนแปลง',
}

let anchorClicks: { download: string }[] = []

/** This iPad's data: the seeded Areas and meta, two Notes, one Week Task. */
async function seedThisIpad() {
  await addNote('2026-12-08', 'บันทึกในเครื่อง', NOW.getTime() - 3_600_000)
  await addNote('2026-12-09', 'อีกหนึ่ง', NOW.getTime() - 60_000)
  await addPlanItem({ level: 'week', period: '2026-12-07', text: 'งานในเครื่อง' })
}

async function dump() {
  const s = await readSnapshot(db)
  const sort = <T,>(rows: T[], key: (r: T) => string) => [...rows].sort((a, b) => (key(a) < key(b) ? -1 : 1))
  return {
    notes: sort(s.notes, (r) => r.id),
    moods: sort(s.moods, (r) => r.date),
    areas: sort(s.areas, (r) => r.id),
    planItems: sort(s.planItems, (r) => r.id),
    reviews: sort(s.reviews, (r) => r.id),
    meta: s.meta,
  }
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  await seedDb(() => FIRST_USE)
  setNavigatorShare()
  anchorClicks = []
  URL.createObjectURL = vi.fn(() => 'blob:test')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    anchorClicks.push({ download: this.download })
  })
})

afterEach(() => {
  setNavigatorShare()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const UI: Record<Lang, { title: string; backup: string; restore: string }> = {
  th: { title: 'ข้อมูล', backup: 'สำรองข้อมูล', restore: 'กู้คืนข้อมูล' },
  en: { title: 'Data', backup: 'Back up now', restore: 'Restore from a file' },
}

async function renderSection(lang: Lang = 'th') {
  if (lang === 'en') await db.meta.update(META_ID, { uiLanguage: 'en' })
  renderWithProviders(<DataSection />, { initialLang: lang })
  const section = await screen.findByRole('region', { name: UI[lang].title })
  const backupBtn = within(section).getByRole('button', { name: UI[lang].backup }) as HTMLButtonElement
  await waitFor(() => expect(backupBtn.disabled).toBe(false))
  const picker = within(section).getByLabelText(UI[lang].restore) as HTMLInputElement
  return { section, backupBtn, picker }
}

/**
 * Clicks and reports how many times share() had been called by the time the
 * click event finished dispatching (a document listener runs after React's
 * handler, before any microtask). 1 proves share() ran synchronously inside the
 * tap handler, i.e. while iOS still counts the tap as user activation.
 */
function clickAndCountSyncShares(el: HTMLElement, share: { mock: { calls: unknown[] } }): number {
  let seen = -1
  const probe = () => (seen = share.mock.calls.length)
  document.addEventListener('click', probe)
  fireEvent.click(el)
  document.removeEventListener('click', probe)
  return seen
}

function pick(picker: HTMLInputElement, file: File) {
  fireEvent.change(picker, { target: { files: [file] } })
}

describe('Settings > ข้อมูล / Data: last Backup line', () => {
  it('TH: "ยังไม่เคยสำรอง" before any Backup, then "สำรองล่าสุด: {date}" in ค.ศ.', async () => {
    const { section } = await renderSection('th')
    expect(within(section).getByTestId('last-backup').textContent).toBe('ยังไม่เคยสำรอง')
    await act(async () => {
      await db.meta.update(META_ID, { lastBackupAt: new Date(2026, 11, 8, 0, 30).getTime() })
    })
    await waitFor(() => expect(within(section).getByTestId('last-backup').textContent).toBe('สำรองล่าสุด: 8 ธ.ค. 2026'))
  })

  it('EN: "Never backed up", then "Last backup: {date}"', async () => {
    const { section } = await renderSection('en')
    expect(within(section).getByTestId('last-backup').textContent).toBe('Never backed up')
    await act(async () => {
      await db.meta.update(META_ID, { lastBackupAt: new Date(2026, 11, 8, 23, 30).getTime() })
    })
    await waitFor(() => expect(within(section).getByTestId('last-backup').textContent).toBe('Last backup: 8 Dec 2026'))
  })
})

describe('Backup (สำรองข้อมูล)', () => {
  it('shares a valid Backup file synchronously in the tap, and sets lastBackupAt only when share resolves', async () => {
    await seedThisIpad()
    const pending = deferred()
    const share = vi.fn<ShareFn>(() => pending.promise)
    setNavigatorShare(share, () => true)
    const { section, backupBtn } = await renderSection()

    expect(clickAndCountSyncShares(backupBtn, share)).toBe(1)
    const data = share.mock.calls[0][0]
    expect(Object.keys(data)).toEqual(['files'])
    const file = data.files![0]
    expect(file.name).toBe('daily-journal-backup-2026-12-09.json')
    expect(file.type).toBe('application/json')
    const parsed = parseBackup(await readText(file))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    const before = await dump()
    expect(parsed.backup.notes).toHaveLength(2)
    expect([...parsed.backup.notes].sort((a, b) => (a.id < b.id ? -1 : 1))).toEqual(before.notes)
    expect(parsed.backup.exportedAt).toBe(NOW.getTime())
    expect(parsed.backup.meta).toEqual({ uiLanguage: 'th', firstUseAt: FIRST_USE, onboardingDone: false })

    // not yet: the share sheet is still open
    expect((await getMeta())!.lastBackupAt).toBeUndefined()

    await act(async () => pending.resolve())
    await waitFor(async () => expect((await getMeta())!.lastBackupAt).toBe(NOW.getTime()))
    await waitFor(() => expect(within(section).getByTestId('last-backup').textContent).toBe('สำรองล่าสุด: 9 ธ.ค. 2026'))
    expect(within(section).getByRole('status').textContent).toBe('สำรองข้อมูลแล้ว')
  })

  it('AbortError (cancelled) is silent and does not set lastBackupAt', async () => {
    const share = vi.fn<ShareFn>(() => Promise.reject(domError('AbortError')))
    setNavigatorShare(share, () => true)
    const { section, backupBtn } = await renderSection()
    fireEvent.click(backupBtn)
    await act(async () => {})
    expect(share).toHaveBeenCalledTimes(1)
    expect((await getMeta())!.lastBackupAt).toBeUndefined()
    expect(within(section).queryByRole('alert')).toBeNull()
    expect(within(section).queryByRole('status')).toBeNull()
  })

  it('a non-abort share failure falls back to a text/plain share; if that resolves, lastBackupAt is set', async () => {
    const share = vi
      .fn<ShareFn>()
      .mockRejectedValueOnce(domError('NotAllowedError'))
      .mockResolvedValueOnce(undefined)
    setNavigatorShare(share, () => true)
    const { section, backupBtn } = await renderSection()
    fireEvent.click(backupBtn)
    await waitFor(async () => expect((await getMeta())!.lastBackupAt).toBe(NOW.getTime()))
    expect(share.mock.calls.map((c) => c[0].files![0].type)).toEqual(['application/json', 'text/plain'])
    expect(anchorClicks).toEqual([])
    expect(within(section).queryByRole('alert')).toBeNull()
  })

  it('every share failing falls back to <a download> and the "saved?" question; no error, lastBackupAt only after "Yes"', async () => {
    const share = vi.fn<ShareFn>(() => Promise.reject(domError('NotAllowedError')))
    setNavigatorShare(share, () => true)
    const { section, backupBtn } = await renderSection()
    fireEvent.click(backupBtn)
    const ask = await within(section).findByRole('alertdialog')
    expect(share).toHaveBeenCalledTimes(2)
    expect(anchorClicks).toEqual([{ download: 'daily-journal-backup-2026-12-09.json' }])
    expect(within(section).queryByRole('alert')).toBeNull()
    expect((await getMeta())!.lastBackupAt).toBeUndefined()
    fireEvent.click(within(ask).getByRole('button', { name: 'ใช่' }))
    await waitFor(async () => expect((await getMeta())!.lastBackupAt).toBe(NOW.getTime()))
  })

  it('AbortError after a first failure (cancelling the text/plain sheet) is silent: no download, no lastBackupAt', async () => {
    const share = vi
      .fn<ShareFn>()
      .mockRejectedValueOnce(domError('NotAllowedError'))
      .mockRejectedValueOnce(domError('AbortError'))
    setNavigatorShare(share, () => true)
    const { section, backupBtn } = await renderSection()
    fireEvent.click(backupBtn)
    await act(async () => {})
    expect(share).toHaveBeenCalledTimes(2)
    expect(anchorClicks).toEqual([])
    expect((await getMeta())!.lastBackupAt).toBeUndefined()
    expect(within(section).queryByRole('alert')).toBeNull()
    expect(within(section).queryByRole('alertdialog')).toBeNull()
  })

  it('shows the error only when even the download cannot start', async () => {
    setNavigatorShare(() => Promise.reject(domError('NotAllowedError')), () => true)
    vi.mocked(URL.createObjectURL).mockImplementation(() => {
      throw new Error('no blob URLs')
    })
    const { section, backupBtn } = await renderSection()
    fireEvent.click(backupBtn)
    expect((await within(section).findByRole('alert')).textContent).toBe('สำรองข้อมูลไม่สำเร็จ ลองอีกครั้ง')
    expect((await getMeta())!.lastBackupAt).toBeUndefined()
  })

  it('application/json refused -> shares as text/plain with the .json name, sets lastBackupAt on resolve', async () => {
    const share = vi.fn<ShareFn>(() => Promise.resolve())
    setNavigatorShare(share, (d) => d.files![0].type === 'text/plain')
    const { backupBtn } = await renderSection()
    expect(clickAndCountSyncShares(backupBtn, share)).toBe(1)
    const file = share.mock.calls[0][0].files![0]
    expect(file.type).toBe('text/plain')
    expect(file.name).toBe('daily-journal-backup-2026-12-09.json')
    expect(parseBackup(await readText(file)).ok).toBe(true)
    await waitFor(async () => expect((await getMeta())!.lastBackupAt).toBe(NOW.getTime()))
  })

  it('no file sharing -> <a download>, then asks "saved?"; "No" leaves lastBackupAt unset, "Yes" sets it', async () => {
    await seedThisIpad()
    const { section, backupBtn } = await renderSection()

    fireEvent.click(backupBtn)
    expect(anchorClicks).toEqual([{ download: 'daily-journal-backup-2026-12-09.json' }])
    let ask = await within(section).findByRole('alertdialog')
    expect(within(ask).getByText('บันทึกไฟล์สำเร็จหรือไม่?')).toBeTruthy()
    fireEvent.click(within(ask).getByRole('button', { name: 'ไม่' }))
    await waitFor(() => expect(within(section).queryByRole('alertdialog')).toBeNull())
    expect((await getMeta())!.lastBackupAt).toBeUndefined()

    const later = new Date(2026, 11, 9, 12, 5)
    vi.setSystemTime(later)
    fireEvent.click(backupBtn)
    ask = await within(section).findByRole('alertdialog')
    fireEvent.click(within(ask).getByRole('button', { name: 'ใช่' }))
    await waitFor(async () => expect((await getMeta())!.lastBackupAt).toBe(later.getTime()))
    await waitFor(() => expect(within(section).getByTestId('last-backup').textContent).toBe('สำรองล่าสุด: 9 ธ.ค. 2026'))
    expect(within(section).queryByRole('alertdialog')).toBeNull()
  })

  it('data that fails validation is never handed over: no share, no download, lastBackupAt unchanged, an error shown', async () => {
    await seedThisIpad()
    // A row outside the data model (written around the repositories): a Week Task pointing at a missing Area.
    await db.planItems.add({ id: 'bad', level: 'week', period: '2026-12-07', text: 'x', areaId: 'gone', status: 'open', order: 9, createdAt: 1, updatedAt: 1 })
    const previous = new Date(2026, 10, 1).getTime()
    await db.meta.update(META_ID, { lastBackupAt: previous })
    const share = vi.fn<ShareFn>(() => Promise.resolve())
    setNavigatorShare(share, () => true)
    const { section, backupBtn } = await renderSection()

    fireEvent.click(backupBtn)
    expect((await within(section).findByRole('alert')).textContent).toBe('สำรองข้อมูลไม่สำเร็จ — ข้อมูลบางส่วนผิดรูปแบบ')
    expect(share).not.toHaveBeenCalled()
    expect(anchorClicks).toEqual([])
    await act(async () => {})
    expect((await getMeta())!.lastBackupAt).toBe(previous)

    // the <a download> fallback is guarded the same way (no "saved?" question either)
    setNavigatorShare()
    fireEvent.click(backupBtn)
    await act(async () => {})
    expect(anchorClicks).toEqual([])
    expect(within(section).queryByRole('alertdialog')).toBeNull()
    expect((await getMeta())!.lastBackupAt).toBe(previous)
  })

  it('the malformed-data error is in English when the UI is English', async () => {
    await db.notes.add({ id: 'blank', date: '2026-12-09', text: '   ', starred: false, createdAt: 1, updatedAt: 1 })
    const { section, backupBtn } = await renderSection('en')
    fireEvent.click(backupBtn)
    expect((await within(section).findByRole('alert')).textContent).toBe('Backup failed — some data is malformed')
    expect(anchorClicks).toEqual([])
  })

  it('the download question is in English when the UI is English', async () => {
    const { section, backupBtn } = await renderSection('en')
    fireEvent.click(backupBtn)
    const ask = await within(section).findByRole('alertdialog')
    expect(within(ask).getByText('Did the file save?')).toBeTruthy()
    expect(within(ask).getByRole('button', { name: 'Yes' })).toBeTruthy()
    expect(within(ask).getByRole('button', { name: 'No' })).toBeTruthy()
  })
})

describe('Restore (กู้คืนข้อมูล)', () => {
  const fixtureFile = () => new File([validBackupText()], 'daily-journal-backup-2026-12-09.json', { type: 'application/json' })

  it('validates, asks with the counts of Notes and PlanItems in the file, and replaces all data on confirm (meta per rule)', async () => {
    await seedThisIpad()
    await db.meta.update(META_ID, { persisted: true, persistRequested: true, onboardingDone: false })
    const before = await dump()
    const { section, picker } = await renderSection()

    pick(picker, fixtureFile())
    const dialog = await within(section).findByRole('alertdialog')
    expect(within(dialog).getByText('กู้คืนข้อมูลจากไฟล์นี้?')).toBeTruthy()
    const exportedDay = new Date(FIXTURE_EXPORTED_AT)
    const dayLabel = `${exportedDay.getDate()} ธ.ค. 2026`
    expect(dialog.textContent).toContain(`ในไฟล์มี บันทึก 3 รายการ · รายการแผน 6 รายการ · สำรองเมื่อ ${dayLabel}`)
    expect(dialog.textContent).toContain('ข้อมูลทั้งหมดในเครื่องนี้ตอนนี้ (บันทึก 2 รายการ · รายการแผน 1 รายการ)')
    // nothing changes before confirming
    expect(await dump()).toEqual(before)

    fireEvent.click(within(dialog).getByRole('button', { name: 'กู้คืน' }))
    // the file's uiLanguage is English, so the UI switches with the data
    await within(section).findByText('Data restored')
    const after = await dump()
    const d = fixtureData()
    const sort = <T,>(rows: T[], key: (r: T) => string) => [...rows].sort((a, b) => (key(a) < key(b) ? -1 : 1))
    expect(after.notes).toEqual(sort(d.notes, (r) => r.id))
    expect(after.moods).toEqual(sort(d.moods, (r) => r.date))
    expect(after.areas).toEqual(sort(d.areas, (r) => r.id))
    expect(after.planItems).toEqual(sort(d.planItems, (r) => r.id))
    expect(after.reviews).toEqual(sort(d.reviews, (r) => r.id))
    expect(after.meta).toEqual({
      id: META_ID,
      uiLanguage: 'en',
      firstUseAt: d.meta.firstUseAt,
      onboardingDone: true,
      lastBackupAt: FIXTURE_EXPORTED_AT,
      persisted: true,
      persistRequested: true,
    })
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Data' })).getByTestId('last-backup').textContent).toMatch(/^Last backup: \d+ Dec 2026$/))
  })

  it('Cancel leaves data untouched', async () => {
    await seedThisIpad()
    const before = await dump()
    const { section, picker } = await renderSection()
    pick(picker, fixtureFile())
    const dialog = await within(section).findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'ยกเลิก' }))
    await waitFor(() => expect(within(section).queryByRole('alertdialog')).toBeNull())
    expect(await dump()).toEqual(before)
  })

  // One test per invalid case of the plan's validation list, plus invalid JSON, through the real file input.
  const cases = INVALID_CASES.filter((c) => c.code !== 'tooLarge').map((c) => [`${c.label} [${c.rule}]`, c] as const)
  it.each(cases)('rejects %s with a message; no confirmation; data unchanged', async (_name, c) => {
    await seedThisIpad()
    const before = await dump()
    const { section, picker } = await renderSection()
    pick(picker, new File([c.text()], 'x.json', { type: 'application/json' }))
    const alert = await within(section).findByRole('alert')
    expect(alert.textContent).toBe(MESSAGES_TH[c.code])
    expect(within(section).queryByRole('alertdialog')).toBeNull()
    expect(await dump()).toEqual(before)
  })

  it('refuses a file over the size limit without reading it; data unchanged', async () => {
    await seedThisIpad()
    const before = await dump()
    const readAsText = vi.spyOn(FileReader.prototype, 'readAsText')
    const { section, picker } = await renderSection()
    const big = new File(['{}'], 'video.mov')
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 + 1 })
    pick(picker, big)
    expect((await within(section).findByRole('alert')).textContent).toBe(MESSAGES_TH.tooLarge)
    expect(readAsText).not.toHaveBeenCalled()
    expect(within(section).queryByRole('alertdialog')).toBeNull()
    expect(await dump()).toEqual(before)
  })

  it('a file that cannot be read shows an error; data unchanged', async () => {
    await seedThisIpad()
    const before = await dump()
    vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(function (this: FileReader) {
      setTimeout(() => this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>), 0)
    })
    const { section, picker } = await renderSection()
    pick(picker, fixtureFile())
    expect((await within(section).findByRole('alert')).textContent).toBe('อ่านไฟล์ไม่สำเร็จ ข้อมูลเดิมไม่ถูกเปลี่ยนแปลง')
    expect(await dump()).toEqual(before)
  })

  it('a failure inside the Restore transaction shows an error and keeps the old data', async () => {
    await seedThisIpad()
    const before = await dump()
    const { section, picker } = await renderSection()
    pick(picker, fixtureFile())
    const dialog = await within(section).findByRole('alertdialog')
    const hook = function () {
      throw new Error('disk full')
    }
    db.planItems.hook('creating', hook)
    try {
      fireEvent.click(within(dialog).getByRole('button', { name: 'กู้คืน' }))
      expect((await within(section).findByRole('alert')).textContent).toBe('กู้คืนไม่สำเร็จ ข้อมูลเดิมไม่ถูกเปลี่ยนแปลง')
    } finally {
      db.planItems.hook('creating').unsubscribe(hook)
    }
    expect(await dump()).toEqual(before)
  })

  it('error messages are in English when the UI is English', async () => {
    const { section, picker } = await renderSection('en')
    pick(picker, new File(['{"app":"monthly-ledger","schemaVersion":1}'], 'x.json'))
    expect((await within(section).findByRole('alert')).textContent).toBe('This is not a backup file from this app. Your data was not changed.')
  })

  it('the picker is a file input with no accept filter, and the same file can be picked twice', async () => {
    const { section, picker } = await renderSection()
    expect(picker.type).toBe('file')
    expect(picker.hasAttribute('accept')).toBe(false)
    pick(picker, fixtureFile())
    await within(section).findByRole('alertdialog')
    expect(picker.value).toBe('')
  })
})
