import { test, expect } from '@playwright/test'
import { submitAndAwaitServerAction } from '../utils/server-action.js'

const BASE_URL = 'http://localhost:3005'

test.describe('json-demo custom field registration', () => {
  test('renders the registered JsonEditor and TaxonomyField controls', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/product/create`)
    await page.waitForLoadState('networkidle')

    await expect(page.locator('text=Unsupported field type')).toHaveCount(0)
    await expect(page.locator('textarea[name="settings"]')).toBeVisible()
    await expect(page.getByText('Preview', { exact: true }).first()).toBeVisible()

    await page.goto(`${BASE_URL}/admin/article/create`)
    await page.waitForLoadState('networkidle')

    await expect(page.locator('text=Unsupported field type')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Add Item' })).toBeVisible()
  })

  test('leaves an untouched optional JSON field absent rather than an empty object', async ({
    page,
  }) => {
    await page.goto(`${BASE_URL}/admin/product/create`)
    await page.waitForLoadState('networkidle')

    const uniqueName = `Widget ${Date.now()}`
    await page.fill('input[name="name"]', uniqueName)
    await page.fill('textarea[name="configuration"]', '{"sku": "W-1"}')

    await submitAndAwaitServerAction(page)
    await page.goto(`${BASE_URL}/admin/product`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator(`text=${uniqueName}`)).toBeVisible({ timeout: 5000 })

    const productRow = page.locator('tr', { has: page.locator(`text=${uniqueName}`) })
    await productRow.locator('[data-slot="row-title-link"]').click()
    await page.waitForLoadState('networkidle')

    await expect(page.locator('textarea[name="settings"]')).toHaveValue('')
  })
})
