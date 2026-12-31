import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

test.describe('Bulk delete', () => {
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

  test('select across pages, delete, and report N of M with a refreshed table', async ({
    page,
  }) => {
    const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`
    const titles = [`Bulk A ${stamp}`, `Bulk B ${stamp}`, `Bulk C ${stamp}`]
    for (let i = 0; i < titles.length; i++) {
      await createPost(page, titles[i], `bulk-${stamp}-${i}`)
    }

    await page.goto(`/admin/post?search=${stamp}&pageSize=2&sort=title:asc`)
    await expect(page.getByText(titles[0])).toBeVisible()

    const toolbar = page.getByRole('toolbar', { name: /selection/i })

    await page.getByRole('checkbox', { name: /select all rows on this page/i }).click()
    await expect(toolbar).toContainText('2 selected')

    await page.getByRole('button', { name: /next/i }).click()
    await page.waitForURL(/[?&]page=2\b/)
    await expect(page.getByText(titles[2])).toBeVisible()
    await expect(page.getByText(titles[0])).toHaveCount(0)

    await expect(toolbar).toContainText('2 selected')

    await page.getByRole('checkbox', { name: /select all rows on this page/i }).click()
    await expect(toolbar).toContainText('3 selected')

    await toolbar.getByRole('button', { name: 'Delete' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()

    await expect(page.locator('[data-slot="selection-status"]')).toContainText('3 of 3 deleted')
    for (const title of titles) {
      await expect(page.getByText(title)).toHaveCount(0)
    }
    await expect(page.locator('[data-slot="selection-status"]')).toContainText('3 of 3 deleted')
  })
})
