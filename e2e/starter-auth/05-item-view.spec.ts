import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

async function createPost(
  page: Page,
  { title, slug, viewCount }: { title: string; slug: string; viewCount: number },
) {
  await page.goto('/admin/post')
  await page.waitForLoadState('networkidle')
  await page.click('text=/create|new/i')
  await page.waitForLoadState('networkidle')
  await page.fill('input[name="title"]', title)
  await page.fill('input[name="slug"]', slug)
  await page.fill('textarea[name="content"]', `${title} content`)
  await page.fill('input[name="viewCount"]', String(viewCount))
  await page.click('button[type="submit"]')
  await page.waitForURL(/admin\/post$/, { timeout: 10000 })
}

test.describe('Item view layout', () => {
  test('renders a Relationship table with a totals footer on the User edit page', async ({
    page,
  }) => {
    const testUser = generateTestUser()
    await signUp(page, testUser)

    await createPost(page, { title: 'View Post A', slug: 'view-post-a', viewCount: 5 })
    await createPost(page, { title: 'View Post B', slug: 'view-post-b', viewCount: 10 })

    await page.goto('/admin/user')
    await page.waitForLoadState('networkidle')
    await page
      .locator('tr', { hasText: testUser.email })
      .locator('[data-slot="row-title-link"]')
      .click()
    await page.waitForURL(/\/admin\/user\/[^/]+$/, { timeout: 10000 })

    await expect(page.locator('[data-slot="item-view-layout"]')).toBeVisible()
    await expect(page.locator('[data-slot="relationship-table"]').first()).toBeVisible()

    await expect(page.locator('[data-slot="item-view-details"]')).toBeVisible()
    await expect(
      page.locator('[data-slot="item-view-details"] button[type="submit"]'),
    ).toBeVisible()

    const table = page.locator('[data-slot="relationship-table"]', {
      has: page.getByRole('heading', { name: 'Posts', exact: true }),
    })
    await expect(table).toBeVisible()

    await expect(table.getByRole('columnheader', { name: 'Title' })).toBeVisible()
    await expect(table.getByRole('columnheader', { name: 'Status' })).toBeVisible()
    await expect(table.getByRole('columnheader', { name: 'View Count' })).toBeVisible()

    await expect(table.getByText('View Post A')).toBeVisible()
    await expect(table.getByText('View Post B')).toBeVisible()

    const footer = table.locator('[data-slot="relationship-table-footer"]')
    await expect(footer).toContainText('Showing 2 of 2 rows')
    await expect(footer).toContainText('15')

    for (const heading of ['Sessions', 'Accounts']) {
      const closed = page.locator('[data-slot="relationship-table"]', {
        has: page.getByRole('heading', { name: heading, exact: true }),
      })
      await expect(closed.locator('[data-slot="relationship-table-empty"]')).toContainText(
        "can't be shown here",
      )
      await expect(closed.getByRole('columnheader')).toHaveCount(0)
      await expect(closed.locator('[data-slot="relationship-table-footer"]')).not.toContainText(
        'Showing',
      )
    }
  })

  test('clicking an editable relationship-table cell edits in place instead of navigating', async ({
    page,
  }) => {
    const testUser = generateTestUser()
    await signUp(page, testUser)
    await createPost(page, { title: 'Nav Post', slug: 'nav-post', viewCount: 1 })

    await page.goto('/admin/user')
    await page.waitForLoadState('networkidle')
    await page
      .locator('tr', { hasText: testUser.email })
      .locator('[data-slot="row-title-link"]')
      .click()
    await page.waitForURL(/\/admin\/user\/[^/]+$/, { timeout: 10000 })

    const posts = page.locator('[data-slot="relationship-table"]', {
      has: page.getByRole('heading', { name: 'Posts', exact: true }),
    })
    await posts
      .locator('[data-slot="relationship-table-cell-edit-trigger"]', { hasText: 'Nav Post' })
      .click()

    await expect(posts.locator('[data-slot="relationship-table-cell-editor"] input')).toBeVisible()
    await expect(page).toHaveURL(/\/admin\/user\/[^/]+$/)
  })

  test('a list with no to-many relationship renders a single details card', async ({ page }) => {
    const testUser = generateTestUser()
    await signUp(page, testUser)
    await createPost(page, { title: 'Single Card Post', slug: 'single-card-post', viewCount: 2 })

    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await page
      .locator('tr', { hasText: 'Single Card Post' })
      .locator('[data-slot="row-title-link"]')
      .click()
    await page.waitForURL(/\/admin\/post\/[^/]+$/, { timeout: 10000 })

    await expect(page.locator('[data-slot="relationship-table"]')).toHaveCount(0)
    await expect(page.locator('[data-slot="item-view-layout"]')).toHaveCount(0)
    await expect(page.locator('input[name="title"]')).toHaveValue('Single Card Post')
  })
})
