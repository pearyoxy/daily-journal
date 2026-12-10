import { expect, test, type Page } from '@playwright/test'

const URL_PATH = '/daily-journal/'
const SHOTS = '/Users/phraephaksai/Projects/daily-journal/docs/plans/reports/daily-journal-pwa'

const VIEWPORTS = [
  { name: 'ipad-portrait', width: 1024, height: 1366, minInput: 200 },
  { name: 'ipad-landscape', width: 1366, height: 1024, minInput: 200 },
  { name: 'iphone', width: 375, height: 812, minInput: 150 },
]

async function skipOnboarding(page: Page) {
  const onboarding = page.getByRole('dialog', { name: 'เริ่มต้นใช้งาน' })
  await expect(onboarding).toBeVisible()
  for (let step = 0; step < 3; step++) await onboarding.getByRole('button', { name: 'ข้าม' }).click()
  await expect(onboarding).toBeHidden()
}

for (const vp of VIEWPORTS) {
  test(`add rows and Area rows stay compact at ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await page.goto(URL_PATH)
    await skipOnboarding(page)

    // Settings -> Life Areas
    await page.getByRole('tab', { name: 'ตั้งค่า' }).click()
    const addInput = page.getByPlaceholder('ชื่อพื้นที่ใหม่')
    await addInput.scrollIntoViewIfNeeded()
    const box = await addInput.boundingBox()
    expect(box!.width, 'add-Area input width').toBeGreaterThanOrEqual(vp.minInput)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    const addBtn = await page.getByRole('button', { name: 'เพิ่ม', exact: true }).boundingBox()
    expect(addBtn!.width, 'add button sizes to content').toBeLessThan(box!.width)
    expect(addBtn!.height).toBeGreaterThanOrEqual(44)
    expect(await addInput.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(17)

    const rows = page.locator('.areas-row')
    await expect(rows.first()).toBeVisible()
    const count = await rows.count()
    expect(count).toBeGreaterThanOrEqual(5)
    for (let i = 0; i < count; i++) {
      const row = await rows.nth(i).boundingBox()
      expect(row!.height, `Area row ${i} height`).toBeLessThanOrEqual(120)
      for (const b of await rows.nth(i).getByRole('button').all()) {
        expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
    }
    // The input actually accepts a new Area.
    await addInput.fill('งานอดิเรก')
    await page.getByRole('button', { name: 'เพิ่ม', exact: true }).click()
    await expect(page.getByText('งานอดิเรก')).toBeVisible()
    await page.locator('section', { hasText: 'พื้นที่ชีวิต' }).first().screenshot({ path: `${SHOTS}/areasfix-settings-${vp.name}.png` })

    // Plan quick-add rows
    await page.getByRole('tab', { name: 'แผน' }).click()
    const planInputs = page.locator('.plan-add input')
    await expect(planInputs.first()).toBeVisible()
    for (const input of await planInputs.all()) {
      const b = await input.boundingBox()
      expect(b!.width, 'Plan quick-add input width').toBeGreaterThanOrEqual(vp.minInput)
    }
    await page.screenshot({ path: `${SHOTS}/areasfix-plan-${vp.name}.png` })
  })
}
