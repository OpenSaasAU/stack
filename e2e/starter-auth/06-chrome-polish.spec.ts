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

test.describe('Chrome polish', () => {
  test('shows an access-scoped nav count on the opted-in list only', async ({ page }) => {
    const testUser = generateTestUser()
    await signUp(page, testUser)

    const slug = `count-${Date.now()}`
    await createPost(page, { title: 'Count Post', slug })

    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')

    const postNav = page.locator('[data-slot="nav-link"]', { hasText: 'Post' })
    const navBadge = postNav.locator('[data-slot="nav-count"]')
    await expect(navBadge).toBeVisible()

    const navCount = Number((await navBadge.textContent())?.trim())
    expect(Number.isNaN(navCount)).toBe(false)
    expect(navCount).toBeGreaterThanOrEqual(1)

    const headerText = await page.locator('[data-slot="page-header"]').innerText()
    const headerTotal = Number(headerText.match(/(\d+)\s+items?/)?.[1])
    expect(navCount).toBe(headerTotal)

    const userNav = page.locator('[data-slot="nav-link"]', { hasText: 'User' })
    await expect(userNav.locator('[data-slot="nav-count"]')).toHaveCount(0)
  })

  test('renders an avatar label cell on the opted-in list, and text-only on the default list', async ({
    page,
  }) => {
    const testUser = generateTestUser()
    await signUp(page, testUser)

    await createPost(page, { title: 'Avatar Post', slug: `avatar-${Date.now()}` })

    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')

    const postRow = page.getByRole('row', { name: /Avatar Post/ })
    const avatarCell = postRow.locator('[data-slot="cell-avatar-label"]')
    await expect(avatarCell).toBeVisible()

    const avatar = avatarCell.locator('[data-slot="avatar"]')
    await expect(avatar).toBeVisible()
    await expect(avatar).toHaveText('AP')
    await expect(avatar).toHaveAttribute('aria-hidden', 'true')
    await expect(postRow.getByRole('cell', { name: 'Avatar Post', exact: true })).toBeVisible()

    await page.goto('/admin/user')
    await page.waitForLoadState('networkidle')
    const userRow = page.locator('tr', { hasText: testUser.email })
    await expect(userRow).toBeVisible()
    await expect(userRow.locator('[data-slot="cell-avatar-label"]')).toHaveCount(0)
  })
})
