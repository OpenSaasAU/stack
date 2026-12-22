import { test, expect } from '@playwright/test'
import { signUp, signIn, signOut, generateTestUser } from '../utils/auth.js'

test.describe('Posts CRUD and Access Control', () => {
  test.describe('Unauthenticated Access', () => {
    test('should not allow post creation without authentication', async ({ page }) => {
      await page.goto('/admin')

      await expect(page).toHaveURL(/\/sign-in/, { timeout: 5000 })
    })

    test('should only show published posts to unauthenticated users', async ({
      page: _page,
      context,
      browser,
      baseURL,
    }) => {
      const unique = Date.now()
      const publishedSlug = `published-post-${unique}`
      const draftSlug = `draft-post-${unique}`
      const testUser = generateTestUser()
      const setupPage = await context.newPage()
      await signUp(setupPage, testUser)
      await setupPage.goto('/admin/post')
      await setupPage.waitForLoadState('networkidle')

      await setupPage.getByRole('link', { name: /create.*post/i }).click()
      await setupPage.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await setupPage.waitForLoadState('networkidle')
      await setupPage.fill('input[name="title"]', 'Published Post')
      await setupPage.fill('input[name="slug"]', publishedSlug)
      await setupPage.fill('textarea[name="content"]', 'This is published')
      await setupPage.getByLabel('Status').click()
      await setupPage.getByRole('option', { name: 'Published' }).click()
      await setupPage.click('button[type="submit"]')
      await setupPage.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await setupPage.getByRole('link', { name: /create.*post/i }).click()
      await setupPage.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await setupPage.waitForLoadState('networkidle')
      await setupPage.fill('input[name="title"]', 'Draft Post')
      await setupPage.fill('input[name="slug"]', draftSlug)
      await setupPage.fill('textarea[name="content"]', 'This is a draft')
      await setupPage.click('button[type="submit"]')
      await setupPage.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await setupPage.close()

      const anonymousContext = await browser.newContext({ baseURL })
      const anonymousPage = await anonymousContext.newPage()
      await anonymousPage.goto('/posts')
      await anonymousPage.waitForLoadState('networkidle')
      await expect(anonymousPage.locator(`[data-post-slug="${publishedSlug}"]`)).toBeVisible()
      await expect(anonymousPage.locator(`[data-post-slug="${draftSlug}"]`)).toHaveCount(0)
      await anonymousContext.close()
    })
  })

  test.describe('Post Creation', () => {
    let testUser: ReturnType<typeof generateTestUser>

    test.beforeEach(async ({ page }) => {
      testUser = generateTestUser()
      await signUp(page, testUser)
    })

    test('should allow authenticated user to create a post', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      await page.fill('input[name="title"]', 'My First Post')
      await page.fill('input[name="slug"]', 'my-first-post')
      await page.fill('textarea[name="content"]', 'This is the content')

      await page.click('button[type="submit"]')

      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await expect(page.locator('text=My First Post')).toBeVisible({
        timeout: 5000,
      })
    })

    test('should validate required fields', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      await page.click('button[type="submit"]')

      const titleInput = page.locator('input[name="title"]')
      await expect(titleInput).toHaveAttribute('required', '')

      await expect(page).toHaveURL(/admin\/post\/create/, { timeout: 2000 })
    })

    test('should validate title does not contain "spam"', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      await page.fill('input[name="title"]', 'This is spam content')
      await page.fill('input[name="slug"]', 'spam-content')
      await page.fill('textarea[name="content"]', 'Content here')

      await page.click('button[type="submit"]')

      await expect(page.locator('text="Title cannot contain the word \\"spam\\""')).toBeVisible({
        timeout: 5000,
      })
    })

    test('should enforce unique slug constraint', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'First Post')
      await page.fill('input[name="slug"]', 'unique-slug')
      await page.fill('textarea[name="content"]', 'Content')
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'Second Post')
      await page.fill('input[name="slug"]', 'unique-slug')
      await page.fill('textarea[name="content"]', 'Content')
      await page.click('button[type="submit"]')

      await expect(
        page.locator('text="Slug must be unique. The value you entered is already in use."'),
      ).toBeVisible({
        timeout: 5000,
      })
    })

    test('should auto-set publishedAt when status changes to published', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      const uniqueTitle = `Published Post ${Date.now()}`
      await page.fill('input[name="title"]', uniqueTitle)
      await page.fill('input[name="slug"]', `published-post-${Date.now()}`)
      await page.fill('textarea[name="content"]', 'Content')
      await page.getByLabel('Status').click()
      await page.getByRole('option', { name: 'Published' }).click()

      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      await expect(page.locator(`text=${uniqueTitle}`)).toBeVisible({ timeout: 5000 })

      const postRow = page.locator('tr', { has: page.locator(`text=${uniqueTitle}`) })
      await postRow.locator('[data-slot="row-title-link"]').click()
      await page.waitForLoadState('networkidle')

      const publishedAtButton = page.getByRole('button', { name: /\d{2}\/\d{2}\/\d{4}/ })
      await expect(publishedAtButton).toBeVisible({ timeout: 5000 })
      const buttonText = await publishedAtButton.textContent()
      expect(buttonText).toMatch(/\d{2}\/\d{2}\/\d{4}/)
    })
  })

  test.describe('Post Update - Author Access Control', () => {
    test('should allow author to update their own post', async ({ page, context: _context }) => {
      const testUser = generateTestUser()
      await signUp(page, testUser)
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      const uniqueTitle = `Post ${Date.now()}`
      await page.fill('input[name="title"]', uniqueTitle)
      await page.fill('input[name="slug"]', `post-${Date.now()}`)
      await page.fill('textarea[name="content"]', 'Original content')
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      await expect(page.locator(`text=${uniqueTitle}`)).toBeVisible({ timeout: 5000 })

      const postRow = page.locator('tr', { has: page.locator(`text=${uniqueTitle}`) })
      await postRow.locator('[data-slot="row-title-link"]').click()
      await page.waitForLoadState('networkidle')

      const updatedTitle = `Updated ${Date.now()}`
      await page.fill('input[name="title"]', updatedTitle)
      await page.getByRole('button', { name: 'Save and close' }).click()

      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      await expect(page.locator('text=/access denied|operation failed/i')).not.toBeVisible()

      await expect(page.locator(`text=${updatedTitle}`)).toBeVisible({ timeout: 5000 })
    })

    test('should not allow non-author to update post', async ({ page, context }) => {
      const testUser = generateTestUser()
      const secondUser = generateTestUser()
      await signUp(page, testUser)
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'User 1 Post')
      await page.fill('input[name="slug"]', `user-1-post-${Date.now()}`)
      await page.fill('textarea[name="content"]', 'Content by user 1')
      await page.getByLabel('Status').click()
      await page.getByRole('option', { name: 'Published' }).click()
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await page.locator('[data-slot="row-title-link"]', { hasText: 'User 1 Post' }).first().click()
      await page.waitForURL(/\/admin\/post\/[^/]+$/, { timeout: 10000 })
      const postUrl = page.url()

      const setupPage = await context.newPage()
      await signUp(setupPage, secondUser)
      await setupPage.close()

      await page.goto('/admin')
      await signOut(page)

      await signIn(page, secondUser)

      await page.goto(postUrl)

      await expect(page.locator('[data-field-name="title"] [data-slot="field-value"]')).toHaveText(
        'User 1 Post',
      )
      await expect(page.locator('input[name="title"]')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /^save/i })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0)

      await page.goto('/admin')
      await signOut(page)
      await signIn(page, testUser)
      await page.goto(postUrl)
      await expect(page.locator('input[name="title"]')).toHaveValue('User 1 Post')
    })
  })

  test.describe('Post Deletion - Author Access Control', () => {
    test('should allow author to delete their own post', async ({ page }) => {
      const testUser = generateTestUser()
      await signUp(page, testUser)
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'Post to Delete')
      await page.fill('input[name="slug"]', 'post-to-delete')
      await page.fill('textarea[name="content"]', 'This will be deleted')
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await page
        .locator('tr', { has: page.locator('text=Post to Delete') })
        .locator('[data-slot="row-title-link"]')
        .click()
      await page.waitForURL(/\/admin\/post\/[^/]+$/, { timeout: 10000 })
      await page.getByRole('button', { name: 'Delete' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await expect(page.locator('text=Post to Delete')).toHaveCount(0)
    })
  })

  test.describe('Field-level Access Control', () => {
    test('should only allow author to read internalNotes', async ({ page, context }) => {
      const testUser = generateTestUser()
      const secondUser = generateTestUser()
      await signUp(page, testUser)
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.getByRole('link', { name: /create.*post/i }).click()
      await page.waitForURL(/admin\/post\/create/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'Post with Notes')
      await page.fill('input[name="slug"]', 'post-with-notes')
      await page.fill('textarea[name="content"]', 'Public content')
      await page.fill('textarea[name="internalNotes"]', 'Secret notes')
      await page.getByLabel('Status').click()
      await page.getByRole('option', { name: 'Published' }).click()
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await page
        .locator('[data-slot="row-title-link"]', { hasText: 'Post with Notes' })
        .first()
        .click()
      await page.waitForURL(/\/admin\/post\/[^/]+$/, { timeout: 10000 })
      await page.waitForLoadState('networkidle')

      await expect(page.locator('textarea[name="internalNotes"]')).toHaveValue('Secret notes')

      const postUrl = page.url()

      const setupPage = await context.newPage()
      await signUp(setupPage, secondUser)
      await setupPage.close()

      await page.goto('/admin')
      await signOut(page)

      await signIn(page, secondUser)

      await page.goto(postUrl)
      await page.waitForLoadState('networkidle')

      await expect(page.locator('[data-field-name="title"]')).toContainText('Post with Notes')
      await expect(page.locator('textarea[name="internalNotes"]')).toHaveCount(0)
      await expect(
        page.locator('[data-field-name="internalNotes"] [data-slot="field-value"]'),
      ).toHaveText("You can't view this value")
      await expect(page.getByText('Secret notes')).toHaveCount(0)
    })
  })
})
