import { test, expect } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'
import { chooseStatus } from '../utils/admin.js'

test.describe('Admin UI', () => {
  let testUser: ReturnType<typeof generateTestUser>

  test.beforeEach(async ({ page }) => {
    testUser = generateTestUser()
    await signUp(page, testUser)
  })

  test.describe('Navigation and Layout', () => {
    test('should display admin UI at /admin path', async ({ page }) => {
      await page.goto('/admin')

      await expect(page).toHaveURL(/\/admin/)

      await expect(page.locator('text=/post|user/i').first()).toBeVisible({ timeout: 5000 })
    })

    test('should show navigation to different lists', async ({ page }) => {
      await page.goto('/admin')
      await page.waitForLoadState('networkidle')

      const postLink = page.locator('a:has-text("Post"), a[href*="post"]').first()
      const userLink = page.locator('a:has-text("User"), a[href*="user"]').first()

      await expect(postLink).toBeVisible({ timeout: 5000 })
      await expect(userLink).toBeVisible({ timeout: 5000 })
    })

    test('should navigate between different list views', async ({ page }) => {
      await page.goto('/admin')
      await page.waitForLoadState('networkidle')

      await page.click('a:has-text("Post"), a[href*="post"]')
      await page.waitForLoadState('networkidle')
      await expect(page).toHaveURL(/\/admin\/post/)

      await page.click('a:has-text("User"), a[href*="user"]')
      await page.waitForLoadState('networkidle')
      await expect(page).toHaveURL(/\/admin\/user/)
    })
  })

  test.describe('List Table View', () => {
    test('should display empty state when the list has no visible rows', async ({ page }) => {
      await page.goto('/admin/note')
      await page.waitForLoadState('networkidle')

      const empty = page.locator('[data-slot="list-view-empty"]')
      await expect(empty).toContainText('No items yet')
      await expect(page.locator('[data-slot="row-title-link"]')).toHaveCount(0)
    })

    test('should display posts in table after creation', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.click('text=/create|new/i')
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'Test Post')
      await page.fill('input[name="slug"]', 'test-post')
      await page.fill('textarea[name="content"]', 'Test content')
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await expect(page.locator('text=Test Post')).toBeVisible({ timeout: 5000 })
    })

    test('should display multiple columns in list table', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.click('text=/create|new/i')
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'Full Post')
      await page.fill('input[name="slug"]', 'full-post')
      await page.fill('textarea[name="content"]', 'Content here')
      await chooseStatus(page, 'Published')
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      const table = page.locator('table')
      await expect(table).toBeVisible()

      await expect(page.locator('td:has-text("Full Post")')).toBeVisible()

      await expect(
        page.getByRole('row', { name: /Full Post/ }).getByRole('cell', { name: 'published' }),
      ).toBeVisible()
    })

    test('should render the select column value as a coloured status badge', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.click('text=/create|new/i')
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'Badged Post')
      await page.fill('input[name="slug"]', 'badged-post')
      await page.fill('textarea[name="content"]', 'Content here')
      await chooseStatus(page, 'Published')
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      const badge = page
        .getByRole('row', { name: /Badged Post/ })
        .locator('[data-slot="cell-select"]')
      await expect(badge).toBeVisible()
      await expect(badge).toHaveText('Published')
      await expect(badge).toHaveClass(/text-success/)
    })
  })

  test.describe('Create Form', () => {
    test('should display create form with all fields', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.click('text=/create|new/i')
      await page.waitForLoadState('networkidle')

      await expect(page.locator('input[name="title"]')).toBeVisible()
      await expect(page.locator('input[name="slug"]')).toBeVisible()
      await expect(page.locator('textarea[name="content"]')).toBeVisible()
      await expect(page.locator('textarea[name="internalNotes"]')).toBeVisible()
      await expect(page.getByRole('radiogroup', { name: 'Status' })).toBeVisible()
      await expect(page.locator('button[type="submit"]')).toBeVisible()
    })

    test('should show form field labels', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.click('text=/create|new/i')
      await page.waitForLoadState('networkidle')

      await expect(page.locator('label:has-text("Title")')).toBeVisible()
      await expect(page.locator('label:has-text("Slug")')).toBeVisible()
      await expect(page.locator('label:has-text("Content")')).toBeVisible()
      await expect(page.locator('label:has-text("Status")')).toBeVisible()
    })

    test('should have proper field types', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.click('text=/create|new/i')
      await page.waitForLoadState('networkidle')

      const titleInput = page.locator('input[name="title"]')
      await expect(titleInput).toHaveAttribute('type', 'text')

      const contentInput = page.locator('textarea[name="content"]')
      await expect(contentInput).toBeVisible()

      const statusField = page.getByRole('radiogroup', { name: 'Status' })
      await expect(statusField).toBeVisible()
    })
  })

  test.describe('Edit Form', () => {
    test('should display edit form with populated data', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.click('text=/create|new/i')
      await page.waitForLoadState('networkidle')
      await page.fill('input[name="title"]', 'Edit Test Post')
      await page.fill('input[name="slug"]', 'edit-test-post')
      await page.fill('textarea[name="content"]', 'Original content')
      await page.fill('textarea[name="internalNotes"]', 'Original notes')
      await page.click('button[type="submit"]')
      await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })

      await page
        .locator('tr:has-text("Edit Test Post")')
        .locator('[data-slot="row-title-link"]')
        .click()
      await page.waitForLoadState('networkidle')

      await expect(page.locator('input[name="title"]')).toHaveValue('Edit Test Post')
      await expect(page.locator('input[name="slug"]')).toHaveValue('edit-test-post')
      await expect(page.locator('textarea[name="content"]')).toHaveValue('Original content')
      await expect(page.locator('textarea[name="internalNotes"]')).toHaveValue('Original notes')
    })
  })

  test.describe('User List (Auto-generated by authPlugin)', () => {
    test('should display users in admin UI', async ({ page }) => {
      await page.goto('/admin/user')
      await page.waitForLoadState('networkidle')

      await expect(page.getByRole('table').getByText(testUser.email)).toBeVisible({
        timeout: 5000,
      })
    })

    test('should display user fields in table', async ({ page }) => {
      await page.goto('/admin/user')
      await page.waitForLoadState('networkidle')

      const userRow = page.locator('tr', { hasText: testUser.email })
      await expect(userRow).toContainText(testUser.name!)
      await expect(userRow).toContainText(testUser.email)
    })
  })

  test.describe('Segmented Control UI', () => {
    test('should display status field as segmented control', async ({ page }) => {
      await page.goto('/admin/post')
      await page.waitForLoadState('networkidle')

      await page.click('text=/create|new/i')
      await page.waitForLoadState('networkidle')

      const statusField = page.getByRole('radiogroup', { name: 'Status' })
      await expect(statusField.getByRole('radio')).toHaveCount(2)
      await expect(statusField.getByRole('radio', { name: 'Draft' })).toBeChecked()
    })
  })

  test.describe('Loading States', () => {
    test('should show the list skeleton while a list navigation is pending', async ({ page }) => {
      await page.goto('/admin')
      await page.waitForLoadState('networkidle')

      await page.route(
        (url) => url.pathname === '/admin/post' && url.searchParams.has('_rsc'),
        async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 2000))
          await route.continue()
        },
      )

      await page.locator('nav a[href="/admin/post"]').first().click()

      await expect(page.locator('[data-slot="list-view-skeleton"]')).toBeVisible()
      await expect(page).toHaveURL(/\/admin\/post$/)
      await expect(page.locator('[data-slot="list-view-skeleton"]')).toHaveCount(0, {
        timeout: 10000,
      })
    })
  })
})
