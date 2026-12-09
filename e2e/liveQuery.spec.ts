import { expect, test } from '@playwright/test'

/**
 * Regression for the Dexie live-query cache: after `update()` inside a transaction, a range-query
 * subscription must show the new value (Today: tap the star on an existing Note).
 * Real Chromium IndexedDB; fake-indexeddb is covered by src/db/liveQueryStale.test.tsx.
 */
test('starring an existing Note on Today updates the list', async ({ page }) => {
  await page.goto('/daily-journal/')
  const onboarding = page.getByRole('dialog', { name: 'เริ่มต้นใช้งาน' })
  await expect(onboarding).toBeVisible()
  for (let step = 0; step < 3; step++) await onboarding.getByRole('button', { name: 'ข้าม' }).click()
  await expect(onboarding).toBeHidden()

  // Today subscribes to today's (empty) Notes, then leave it so the subscription is closed.
  await expect(page.getByPlaceholder('เกิดอะไรขึ้นบ้าง…')).toBeVisible()
  await page.getByRole('tab', { name: 'ตั้งค่า' }).click()
  await expect(page.getByRole('heading', { name: 'ภาษา / Language' })).toBeVisible()

  // A Note appears while no Today subscription is attached (written straight to IndexedDB).
  await page.evaluate(async () => {
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    const idb = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('daily-journal')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction('notes', 'readwrite')
      const now = Date.now()
      tx.objectStore('notes').add({ id: 'e2e-note', date, text: 'existing note', starred: false, createdAt: now, updatedAt: now })
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    idb.close()
  })

  await page.getByRole('tab', { name: 'วันนี้' }).click()
  const list = page.getByRole('list', { name: 'บันทึกของวัน' })
  await expect(list.getByText('existing note')).toBeVisible()
  await list.getByRole('button', { name: 'ติดดาว' }).click()
  await expect(list.getByRole('button', { name: 'เอาดาวออก' })).toHaveAttribute('aria-pressed', 'true')

  // And it is really persisted starred.
  await page.reload()
  await expect(page.getByRole('list', { name: 'บันทึกของวัน' }).getByRole('button', { name: 'เอาดาวออก' })).toBeVisible()
})
