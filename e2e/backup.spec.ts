import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

/**
 * Backup -> change data -> Restore in a real browser (real IndexedDB
 * transaction, FileReader and <a download>). Web Share is removed so the
 * download fallback with its "saved?" question is used deterministically.
 */
const URL_PATH = '/daily-journal/'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const proto = Navigator.prototype as unknown as Record<string, unknown>
    delete proto.share
    delete proto.canShare
  })
})

/** First launch shows onboarding over the app (Task 6); skip all three steps. */
async function skipOnboarding(page: Page) {
  const onboarding = page.getByRole('dialog', { name: 'เริ่มต้นใช้งาน' })
  await expect(onboarding).toBeVisible()
  for (let step = 0; step < 3; step++) await onboarding.getByRole('button', { name: 'ข้าม' }).click()
  await expect(onboarding).toBeHidden()
}

async function writeNote(page: Page, text: string) {
  await page.getByRole('tab', { name: 'วันนี้' }).click()
  const input = page.getByPlaceholder('เกิดอะไรขึ้นบ้าง…')
  await input.fill(text)
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click()
  await expect(page.getByText(text, { exact: true })).toBeVisible()
}

function dataSection(page: Page) {
  return page.getByRole('region', { name: 'ข้อมูล' })
}

test('Backup to a file, change data, Restore it: the data is back exactly', async ({ page }) => {
  await page.goto(URL_PATH)
  await skipOnboarding(page)
  await writeNote(page, 'บันทึกก่อนสำรอง')

  await page.getByRole('tab', { name: 'ตั้งค่า' }).click()
  const data = dataSection(page)
  await expect(data.getByTestId('last-backup')).toHaveText('ยังไม่เคยสำรอง')

  const downloadPromise = page.waitForEvent('download')
  await data.getByRole('button', { name: 'สำรองข้อมูล' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^daily-journal-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const file = await download.path()
  const backup = JSON.parse(await readFile(file, 'utf8'))
  expect(backup.app).toBe('daily-journal')
  expect(backup.notes.map((n: { text: string }) => n.text)).toEqual(['บันทึกก่อนสำรอง'])
  expect(Object.keys(backup.meta).sort()).toEqual(['firstUseAt', 'onboardingDone', 'uiLanguage'])

  await data.getByRole('alertdialog').getByRole('button', { name: 'ใช่' }).click()
  await expect(data.getByTestId('last-backup')).toHaveText(/^สำรองล่าสุด: \d+ .+ \d{4}$/)

  // diverge after the Backup
  await writeNote(page, 'เขียนหลังสำรอง')

  await page.getByRole('tab', { name: 'ตั้งค่า' }).click()
  await data.getByLabel('กู้คืนข้อมูล').setInputFiles(file)
  const dialog = data.getByRole('alertdialog')
  await expect(dialog).toContainText('ในไฟล์มี บันทึก 1 รายการ · รายการแผน 0 รายการ')
  await expect(dialog).toContainText('(บันทึก 2 รายการ · รายการแผน 0 รายการ)')
  await dialog.getByRole('button', { name: 'กู้คืน', exact: true }).click()
  await expect(data.getByRole('status')).toHaveText('กู้คืนข้อมูลแล้ว')

  await page.getByRole('tab', { name: 'วันนี้' }).click()
  await expect(page.getByText('บันทึกก่อนสำรอง', { exact: true })).toBeVisible()
  await expect(page.getByText('เขียนหลังสำรอง', { exact: true })).toHaveCount(0)
})

test('a foreign file is rejected with a message and the data is untouched', async ({ page }) => {
  await page.goto(URL_PATH)
  await skipOnboarding(page)
  await writeNote(page, 'ต้องอยู่ต่อ')
  await page.getByRole('tab', { name: 'ตั้งค่า' }).click()
  const data = dataSection(page)
  await data.getByLabel('กู้คืนข้อมูล').setInputFiles({
    name: 'monthly-ledger-backup-2026-12-09.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'monthly-ledger', schemaVersion: 1, entries: [] })),
  })
  await expect(data.getByRole('alert')).toHaveText('ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้ ข้อมูลเดิมไม่ถูกเปลี่ยนแปลง')
  await expect(data.getByRole('alertdialog')).toHaveCount(0)
  await page.getByRole('tab', { name: 'วันนี้' }).click()
  await expect(page.getByText('ต้องอยู่ต่อ', { exact: true })).toBeVisible()
})
