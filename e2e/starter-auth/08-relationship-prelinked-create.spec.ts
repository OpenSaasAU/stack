import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

async function openCurrentUserEditPage(page: Page, _email: string) {
  const res = await page.request.get('/api/auth/get-session')
  const body = (await res.json().catch(() => null)) as { user?: { id?: string } } | null
  const userId = body?.user?.id
  expect(userId, 'current user id resolved from session').toBeTruthy()
  await page.goto(`/admin/user/${userId}`)
  await page.waitForURL(/\/admin\/user\/[^/]+$/, { timeout: 10000 })
  await page.waitForLoadState('networkidle')
}

function tableByHeading(page: Page, name: string) {
  return page.locator('[data-slot="relationship-table"]', {
    has: page.getByRole('heading', { name, exact: true }),
  })
}

test.describe('Relationship-table pre-linked create drawer', () => {
  test('adds a post pre-linked to the user via the drawer, including a required non-column field', async ({
    page,
  }) => {
    const user = generateTestUser()
    await signUp(page, user)

    await openCurrentUserEditPage(page, user.email)

    const posts = tableByHeading(page, 'Posts')
    await expect(posts).toBeVisible()
    await expect(posts.locator('[data-slot="relationship-table-row"]')).toHaveCount(0)

    await posts.locator('[data-slot="relationship-table-add"]').click()
    const drawer = page.getByRole('dialog')
    await expect(drawer).toBeVisible()

    await expect(drawer.locator('input[name="title"]')).toBeVisible()
    await expect(drawer.locator('input[name="slug"]')).toBeVisible()

    const stamp = `${Date.now()}`
    await drawer.locator('input[name="title"]').fill(`Drawer Post ${stamp}`)
    await drawer.locator('input[name="slug"]').fill(`drawer-post-${stamp}`)
    await drawer.getByRole('button', { name: 'Create' }).click()

    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 10000 })
    await expect(
      posts.locator('[data-slot="relationship-table-row"]', { hasText: `Drawer Post ${stamp}` }),
    ).toBeVisible({ timeout: 10000 })

    await openCurrentUserEditPage(page, user.email)
    await expect(
      tableByHeading(page, 'Posts').locator('[data-slot="relationship-table-row"]', {
        hasText: `Drawer Post ${stamp}`,
      }),
    ).toBeVisible()

    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(`drawer-post-${stamp}`, { exact: true })).toBeVisible()
  })

  test('the add control is absent on tables the session cannot create on', async ({ page }) => {
    const user = generateTestUser()
    await signUp(page, user)
    await openCurrentUserEditPage(page, user.email)

    await expect(
      tableByHeading(page, 'Posts').locator('[data-slot="relationship-table-add"]'),
    ).toBeVisible()

    const sessions = tableByHeading(page, 'Sessions')
    if (await sessions.count()) {
      await expect(sessions.locator('[data-slot="relationship-table-add"]')).toHaveCount(0)
    }
  })
})
