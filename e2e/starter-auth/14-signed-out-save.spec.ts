import { test, expect } from '@playwright/test'
import { signUp, signIn, generateTestUser } from '../utils/auth.js'

test.describe('Saving after the session ends', () => {
  test('keeps the edit, links to sign in, and saves once signed in again', async ({
    page,
    context,
  }) => {
    const user = generateTestUser()
    const slug = `signed-out-${Date.now()}`
    await signUp(page, user)
    await page.goto('/admin/post/create')
    await page.waitForLoadState('networkidle')
    await page.fill('input[name="title"]', 'Before')
    await page.fill('input[name="slug"]', slug)
    await page.fill('textarea[name="content"]', 'Body')
    await page.click('button[type="submit"]')
    await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

    await page.getByRole('link', { name: 'Before' }).first().click()
    await page.waitForURL(/\/admin\/post\/(?!create)[^/]+$/, { timeout: 10000 })
    await page.waitForLoadState('networkidle')
    const editUrl = page.url()
    await page.fill('input[name="title"]', 'After')

    await context.clearCookies()
    await page.locator('button[type="submit"]').click()

    await expect(page.getByText(/You've been signed out\./)).toBeVisible({ timeout: 10000 })
    await expect(page).toHaveURL(editUrl)
    await expect(page.locator('input[name="title"]')).toHaveValue('After')

    const [signInTab] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: /Sign in again/ }).click(),
    ])
    await expect(signInTab).toHaveURL(/\/sign-in/, { timeout: 10000 })
    await signIn(signInTab, user)

    await page.locator('button[type="submit"]').click()
    await expect(page.getByText(/You've been signed out\./)).toHaveCount(0, { timeout: 10000 })
    await page.goto(editUrl)
    await expect(page.locator('input[name="title"]')).toHaveValue('After')
  })
})
