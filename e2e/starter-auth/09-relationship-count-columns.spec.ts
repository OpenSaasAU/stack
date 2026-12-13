import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

test.describe('To-many relationship count columns', () => {
  let user: ReturnType<typeof generateTestUser>

  test.beforeEach(async ({ page }) => {
    user = generateTestUser()
    await signUp(page, user)
  })

  async function createPost(page: Page, { title, slug }: { title: string; slug: string }) {
    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await page.click('text=/create|new/i')
    await page.waitForLoadState('networkidle')
    await page.fill('input[name="title"]', title)
    await page.fill('input[name="slug"]', slug)
    await page.fill('textarea[name="content"]', 'Body content for the post.')
    await page.click('button[type="submit"]')
    await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })
  }

  async function createPosts(page: Page, count: number, prefix: string) {
    const uniquePrefix = `${prefix}-${user.email.split('@')[0]}`
    for (let i = 0; i < count; i++) {
      await createPost(page, { title: `${prefix} ${i}`, slug: `${uniquePrefix}-${i}` })
    }
  }

  async function columnIndex(page: Page, name: string): Promise<number> {
    const headers = page.locator('table thead th')
    const total = await headers.count()
    for (let i = 0; i < total; i++) {
      const text = (await headers.nth(i).innerText()).trim()
      if (text === name) return i
    }
    throw new Error(`Column "${name}" not found in the table header`)
  }

  test('shows the access-visible related count in the Posts column', async ({ page }) => {
    await createPosts(page, 3, 'count-display')

    await page.goto(`/admin/user?search=${encodeURIComponent(user.email)}`)
    await page.waitForLoadState('networkidle')

    const postsIdx = await columnIndex(page, 'Posts')
    const row = page.locator('tbody tr', { hasText: user.email })
    await expect(row).toHaveCount(1)

    const postsCell = row.locator('td').nth(postsIdx)
    await expect(postsCell.locator('[data-slot="cell-relationship-count"]')).toHaveText('3')
  })

  test('the Posts header is not a sort control', async ({ page }) => {
    await createPosts(page, 2, 'count-sort')

    await page.goto(`/admin/user?search=${encodeURIComponent(user.email)}`)
    await page.waitForLoadState('networkidle')

    const postsIdx = await columnIndex(page, 'Posts')
    const header = page.locator('table thead th').nth(postsIdx)
    await expect(header).not.toHaveClass(/cursor-pointer/)

    await header.click()
    await page.waitForLoadState('networkidle')
    expect(page.url()).not.toMatch(/sort=posts/)
    await expect(page.locator('tbody tr', { hasText: user.email })).toHaveCount(1)
  })

  test('filters by presence via a shared URL (posts:>0 and posts:0)', async ({ page }) => {
    await createPosts(page, 2, 'count-url')

    await page.goto('/admin/user?search=posts:%3E0')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('tbody tr', { hasText: user.email })).toHaveCount(1)

    await page.goto('/admin/user?search=posts:0')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('tbody tr', { hasText: user.email })).toHaveCount(0)
  })

  test('filters by presence built in the Filter builder', async ({ page }) => {
    await createPosts(page, 2, 'count-builder')

    await page.goto('/admin/user')
    await page.waitForLoadState('networkidle')

    await page.getByRole('combobox', { name: 'Filter user' }).fill('posts')
    await page.getByRole('option', { name: 'Posts', exact: true }).click()
    await page.getByRole('button', { name: 'greater than' }).click()
    await page.keyboard.type('0')
    await page.keyboard.press('Enter')

    await page.waitForURL(/search=posts(%3A|:)(%3E|>)0/, { timeout: 10000 })
    await page.waitForLoadState('networkidle')

    await expect(page.locator('tbody tr', { hasText: user.email })).toHaveCount(1)
  })
})
