import { expect, test } from '@playwright/test'

/**
 * Privacy check (ADR-0001): the app must make no request except to load its own files.
 * Logs every request while clicking through every tab, Week/Month, Search, a Review and
 * Settings, then asserts none left /daily-journal/ on the preview origin.
 */
test('no request leaves /daily-journal/ on the preview origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  const urls: string[] = []
  page.on('request', (req) => urls.push(req.url()))

  await page.goto('/daily-journal/')
  const onboarding = page.getByRole('dialog', { name: 'เริ่มต้นใช้งาน' })
  await expect(onboarding).toBeVisible()
  for (let step = 0; step < 3; step++) await onboarding.getByRole('button', { name: 'ข้าม' }).click()
  await expect(onboarding).toBeHidden()

  // Today, then Search (opened from the Today header) with a query.
  await page.getByRole('tab', { name: 'วันนี้' }).click()
  await expect(page.getByPlaceholder('เกิดอะไรขึ้นบ้าง…')).toBeVisible()
  await page.getByRole('link', { name: 'ค้นหา' }).click()
  const search = page.getByTestId('search-screen')
  await expect(search).toBeVisible()
  await search.getByPlaceholder('ค้นหาในบันทึก').fill('ทดสอบ')
  await expect(search.getByText('ไม่พบบันทึก')).toBeVisible()
  await page.getByRole('link', { name: 'กลับ' }).click()

  // Week, Month switch, then a Review via the Week view's review button.
  await page.getByRole('tab', { name: 'สัปดาห์' }).click()
  const period = page.getByTestId('period-screen')
  await expect(period).toBeVisible()
  await period.getByRole('button', { name: 'เดือน', exact: true }).click()
  await expect(period.getByRole('button', { name: 'เดือน', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await period.getByRole('button', { name: 'สัปดาห์', exact: true }).click()
  await period.getByRole('link', { name: 'ทบทวนสัปดาห์' }).click()
  await expect(page).toHaveURL(/#\/review\/week\//)
  await expect(page.getByText('ดีที่สุดของสัปดาห์นี้คือ…')).toBeVisible()

  // Plan and Settings.
  await page.getByRole('tab', { name: 'แผน' }).click()
  await expect(page.getByRole('heading', { name: /^🎯 ปี \d{4}$/ })).toBeVisible()
  await page.getByRole('tab', { name: 'ตั้งค่า' }).click()
  await expect(page.getByRole('heading', { name: 'ภาษา / Language' })).toBeVisible()
  await page.waitForLoadState('networkidle')

  expect(urls.length).toBeGreaterThan(0)
  const outside = urls.filter((u) => {
    if (u.startsWith('data:') || u.startsWith('blob:')) return false
    const url = new URL(u)
    return url.origin !== origin || !url.pathname.startsWith('/daily-journal/')
  })
  expect(outside).toEqual([])
})
