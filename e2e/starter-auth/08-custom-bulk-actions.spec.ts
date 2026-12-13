import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

test.describe('Custom bulk actions', () => {
  test.beforeEach(async ({ page }) => {
    await signUp(page, generateTestUser())
  })

  async function createPost(page: Page, title: string, slug: string) {
    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await page.click('text=/create|new/i')
    await page.waitForLoadState('networkidle')
    await page.fill('input[name="title"]', title)
    await page.fill('input[name="slug"]', slug)
    await page.fill('textarea[name="content"]', 'content')
    await page.click('button[type="submit"]')
    await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })
  }

  test('select rows, run Publish, and see the outcome with the table refreshed', async ({
    page,
  }) => {
    const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`
    const titles = [`Action A ${stamp}`, `Action B ${stamp}`]
    for (let i = 0; i < titles.length; i++) {
      await createPost(page, titles[i], `action-${stamp}-${i}`)
    }

    await page.goto(`/admin/post?search=${stamp}&sort=title:asc`)
    await expect(page.getByText(titles[0])).toBeVisible()

    const toolbar = page.getByRole('toolbar', { name: /selection/i })

    await page.getByRole('checkbox', { name: /select all rows on this page/i }).click()
    await expect(toolbar).toContainText('2 selected')

    const publish = toolbar.getByRole('button', { name: 'Publish' })
    await expect(publish).toBeVisible()
    await publish.click()

    await expect(page.locator('[data-slot="selection-status"]')).toContainText('Published 2 of 2')

    const table = page.getByRole('table')
    await expect(table.getByText('Published', { exact: true })).toHaveCount(2)

    await expect(page.getByRole('toolbar', { name: /selection/i })).toHaveCount(0)
  })
})
