import { expect, test } from '@playwright/test'

const URL_PATH = '/daily-journal/'

test('loads, installs the service worker, and still renders offline', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const foreign: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith('http') && new URL(r.url()).origin !== origin) foreign.push(r.url())
  })

  await page.goto(URL_PATH)
  const tabs = page.getByRole('tablist', { name: 'เมนูหลัก' })
  await expect(tabs).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(4)
  await expect(page.getByRole('tab', { name: 'วันนี้' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'สัปดาห์' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'แผน' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'ตั้งค่า' })).toBeVisible()

  // First launch shows onboarding over the app; skip all three steps (Thai UI by default).
  const onboarding = page.getByRole('dialog', { name: 'เริ่มต้นใช้งาน' })
  await expect(onboarding).toBeVisible()
  for (let step = 0; step < 3; step++) await onboarding.getByRole('button', { name: 'ข้าม' }).click()
  await expect(onboarding).toBeHidden()

  // Wait until the service worker is active, has the right scope, and controls the page.
  const scope = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    return reg.scope
  })
  expect(scope).toBe(new URL(URL_PATH, origin).href)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)

  // Manifest sanity (scope / start_url / Thai name).
  const manifest = await page.evaluate(async () => (await (await fetch('/daily-journal/manifest.webmanifest')).json()) as Record<string, string>)
  expect(manifest.name).toBe('บันทึก')
  expect(manifest.short_name).toBe('บันทึก')
  expect(manifest.start_url).toBe('/daily-journal/')
  expect(manifest.scope).toBe('/daily-journal/')
  expect(manifest.display).toBe('standalone')

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('tablist', { name: 'เมนูหลัก' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'ตั้งค่า' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0) // onboarding never shows again

  // Offline, the Settings screen (storage-backed) still works: DB seeded, language switch persists.
  await page.getByRole('tab', { name: 'ตั้งค่า' }).click()
  await expect(page.getByRole('heading', { name: 'ภาษา / Language' })).toBeVisible()
  const dbs = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))
  expect(dbs).toContain('daily-journal')

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('tab', { name: 'Settings' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('tab', { name: 'Settings' })).toBeVisible()

  expect(foreign, 'no request leaves the app origin').toEqual([])
})
