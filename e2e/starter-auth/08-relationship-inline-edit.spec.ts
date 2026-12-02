import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

async function createPost(page: Page, { title, slug }: { title: string; slug: string }) {
  await page.goto('/admin/post')
  await page.waitForLoadState('networkidle')
  await page.click('text=/create|new/i')
  await page.waitForLoadState('networkidle')
  await page.fill('input[name="title"]', title)
  await page.fill('input[name="slug"]', slug)
  await page.fill('textarea[name="content"]', `${title} content`)
  await page.click('button[type="submit"]')
  await page.waitForURL(/admin\/post$/, { timeout: 10000 })
}

async function openCurrentUserEditPage(page: Page) {
  const res = await page.request.get('/api/auth/get-session')
  const body = (await res.json().catch(() => null)) as { user?: { id?: string } } | null
  const userId = body?.user?.id
  expect(userId, 'current user id resolved from session').toBeTruthy()
  await page.goto(`/admin/user/${userId}`)
  await page.waitForURL(/\/admin\/user\/[^/]+$/, { timeout: 10000 })
  await page.waitForLoadState('networkidle')
}

function postsTable(page: Page) {
  return page.locator('[data-slot="relationship-table"]', {
    has: page.getByRole('heading', { name: 'Posts', exact: true }),
  })
}

test.describe('Relationship-table inline cell edit', () => {
  test('commits a single-field edit through the secured context and persists it', async ({
    page,
  }) => {
    const user = generateTestUser()
    await signUp(page, user)

    const stamp = `${Date.now()}`
    await createPost(page, { title: `Inline ${stamp}`, slug: `inline-${stamp}` })

    await openCurrentUserEditPage(page)
    const posts = postsTable(page)
    await expect(posts).toBeVisible()

    await posts
      .locator('[data-slot="relationship-table-cell-edit-trigger"]', { hasText: `Inline ${stamp}` })
      .click()
    const input = posts.locator('[data-slot="relationship-table-cell-editor"] input')
    await input.fill(`Renamed ${stamp}`)
    await input.press('Enter')

    await expect(
      posts.locator('[data-slot="relationship-table-cell-edit-trigger"]', {
        hasText: `Renamed ${stamp}`,
      }),
    ).toBeVisible({ timeout: 10000 })

    await page.goto(`/admin/post?search=inline-${stamp}`)
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(`Renamed ${stamp}`)).toBeVisible()
    await expect(page.getByText(`Inline ${stamp}`, { exact: true })).toHaveCount(0)
  })

  test('reverts with a visible reason when the related list rejects the edit', async ({ page }) => {
    const user = generateTestUser()
    await signUp(page, user)

    const stamp = `${Date.now()}`
    await createPost(page, { title: `Keepme ${stamp}`, slug: `keepme-${stamp}` })

    await openCurrentUserEditPage(page)
    const posts = postsTable(page)

    await posts
      .locator('[data-slot="relationship-table-cell-edit-trigger"]', { hasText: `Keepme ${stamp}` })
      .click()
    const input = posts.locator('[data-slot="relationship-table-cell-editor"] input')
    await input.fill('spam')
    await input.press('Enter')

    await expect(posts.getByRole('alert')).toBeVisible({ timeout: 10000 })
    await expect(
      posts.locator('[data-slot="relationship-table-cell-edit-trigger"]', {
        hasText: `Keepme ${stamp}`,
      }),
    ).toBeVisible()

    await page.goto(`/admin/post?search=keepme-${stamp}`)
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(`Keepme ${stamp}`, { exact: true })).toBeVisible()
  })
})
