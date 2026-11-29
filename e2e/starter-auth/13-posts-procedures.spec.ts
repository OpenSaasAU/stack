import { test, expect, type Page } from '@playwright/test'
import { signUp, signOut, generateTestUser } from '../utils/auth.js'

async function createDraft(page: Page, title: string, slug: string) {
  await page.goto('/posts')
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Slug').fill(slug)
  await page.getByRole('button', { name: 'Create draft' }).click()
  await expect(page.locator(`[data-post-slug="${slug}"]`)).toBeVisible({ timeout: 10000 })
}

test.describe('/posts procedures', () => {
  test('author creates, retitles, publishes and deletes a post', async ({ page }) => {
    await signUp(page, generateTestUser('Author'))
    const slug = `proc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    await createDraft(page, 'Procedure Post', slug)

    const row = page.locator(`[data-post-slug="${slug}"]`)
    await expect(row.locator('[data-status="draft"]')).toBeVisible()

    await expect(async () => {
      await row.getByLabel('Post title').fill('Renamed Post')
      await row.getByRole('button', { name: 'Save title' }).click()
      await page.waitForLoadState('networkidle')
      await page.reload()
      await expect(row.getByLabel('Post title')).toHaveValue('Renamed Post', { timeout: 2000 })
    }).toPass({ timeout: 20000 })

    await row.getByRole('button', { name: 'Publish' }).click()
    await expect(row.locator('[data-status="published"]')).toBeVisible({ timeout: 10000 })

    await row.getByRole('button', { name: 'Delete' }).click()
    await expect(row).toHaveCount(0, { timeout: 10000 })
  })

  test('another user cannot change a published post', async ({ page }) => {
    await signUp(page, generateTestUser('Author'))
    const slug = `other-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    await createDraft(page, 'Owned Post', slug)
    await page
      .locator(`[data-post-slug="${slug}"]`)
      .getByRole('button', { name: 'Publish' })
      .click()
    await expect(page.locator(`[data-post-slug="${slug}"] [data-status="published"]`)).toBeVisible({
      timeout: 10000,
    })
    await page.goto('/admin')
    await signOut(page)

    await signUp(page, generateTestUser('Intruder'))
    await page.goto('/posts')
    const row = page.locator(`[data-post-slug="${slug}"]`)
    await row.getByLabel('Post title').fill('Hijacked')
    await row.getByRole('button', { name: 'Save title' }).click()
    await expect(row.getByRole('alert')).toContainText('cannot change it', { timeout: 10000 })

    await row.getByRole('button', { name: 'Delete' }).click()
    await expect(row.getByRole('alert')).toContainText('cannot change it', { timeout: 10000 })
  })

  test('anonymous visitor sees published posts only and no create form', async ({
    page,
    browser,
  }) => {
    await signUp(page, generateTestUser('Author'))
    const published = `anon-pub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const draft = `anon-draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    await createDraft(page, 'Public One', published)
    await page
      .locator(`[data-post-slug="${published}"]`)
      .getByRole('button', { name: 'Publish' })
      .click()
    await expect(
      page.locator(`[data-post-slug="${published}"] [data-status="published"]`),
    ).toBeVisible({ timeout: 10000 })
    await createDraft(page, 'Private One', draft)

    const anon = await browser.newContext()
    const anonPage = await anon.newPage()
    const baseURL = new URL(page.url()).origin
    await anonPage.goto(`${baseURL}/posts`)
    await expect(anonPage.locator(`[data-post-slug="${published}"]`)).toBeVisible()
    await expect(anonPage.locator(`[data-post-slug="${draft}"]`)).toHaveCount(0)
    await expect(anonPage.getByRole('button', { name: 'Create draft' })).toHaveCount(0)
    await anon.close()
  })
})
