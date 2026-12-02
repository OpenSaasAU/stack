import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

test.describe('List filtering (URL-driven, server-side)', () => {
  let testUser: ReturnType<typeof generateTestUser>

  test.beforeEach(async ({ page }) => {
    testUser = generateTestUser()
    await signUp(page, testUser)
  })

  async function createPost(
    page: Page,
    { title, slug, status }: { title: string; slug: string; status: 'draft' | 'published' },
  ) {
    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await page.click('text=/create|new/i')
    await page.waitForLoadState('networkidle')
    await page.fill('input[name="title"]', title)
    await page.fill('input[name="slug"]', slug)
    await page.fill('textarea[name="content"]', 'Body content for the post.')
    if (status === 'published') {
      await page.getByLabel('Status').click()
      await page.getByRole('option', { name: 'published' }).click()
    }
    await page.click('button[type="submit"]')
    await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })
  }

  function titleCell(page: Page, title: string) {
    return page.getByRole('cell', { name: title, exact: true })
  }

  test('bare-word free text narrows the table to matching rows', async ({ page }) => {
    await createPost(page, { title: 'Apples are red', slug: 'apples', status: 'published' })
    await createPost(page, { title: 'Bananas are yellow', slug: 'bananas', status: 'published' })

    await page.goto('/admin/post?search=Apples')
    await page.waitForLoadState('networkidle')

    await expect(titleCell(page, 'Apples are red')).toBeVisible()
    await expect(titleCell(page, 'Bananas are yellow')).toHaveCount(0)
  })

  test('a field-scoped select token filters by status', async ({ page }) => {
    await createPost(page, { title: 'Draft One', slug: 'draft-one', status: 'draft' })
    await createPost(page, { title: 'Published One', slug: 'published-one', status: 'published' })

    await page.goto('/admin/post?search=status%3APublished')
    await page.waitForLoadState('networkidle')

    await expect(titleCell(page, 'Published One')).toBeVisible()
    await expect(titleCell(page, 'Draft One')).toHaveCount(0)
  })

  test('unknown syntax degrades to free text and never errors', async ({ page }) => {
    await createPost(page, { title: 'Findable Title', slug: 'findable', status: 'published' })

    await page.goto('/admin/post?search=nosuchfield%3AFindable')
    await page.waitForLoadState('networkidle')

    await expect(titleCell(page, 'Findable Title')).toBeVisible()
  })
})
