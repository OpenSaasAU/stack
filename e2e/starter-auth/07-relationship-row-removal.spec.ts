import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

async function createPublishedPost(page: Page, { title, slug }: { title: string; slug: string }) {
  await page.goto('/admin/post')
  await page.waitForLoadState('networkidle')
  await page.click('text=/create|new/i')
  await page.waitForLoadState('networkidle')
  await page.fill('input[name="title"]', title)
  await page.fill('input[name="slug"]', slug)
  await page.fill('textarea[name="content"]', `${title} content`)
  await page.getByLabel('Status').click()
  await page.getByRole('option', { name: 'Published' }).click()
  await page.click('button[type="submit"]')
  await page.waitForURL(/admin\/post$/, { timeout: 10000 })
}

async function createNote(page: Page, body: string) {
  await page.goto('/admin/note')
  await page.waitForLoadState('networkidle')
  await page.click('text=/create|new/i')
  await page.waitForLoadState('networkidle')
  await page.fill('textarea[name="body"]', body)
  await page.click('button[type="submit"]')
  await page.waitForURL(/admin\/note$/, { timeout: 10000 })
}

async function openCurrentUserEditPage(page: Page, email: string) {
  await page.goto(`/admin/user?search=${encodeURIComponent(email)}`)
  await page.waitForLoadState('networkidle')
  await page.locator('tr', { hasText: email }).locator('[data-slot="row-title-link"]').click()
  await page.waitForURL(/\/admin\/user\/[^/]+$/, { timeout: 10000 })
}

function tableByHeading(page: Page, name: string) {
  return page.locator('[data-slot="relationship-table"]', {
    has: page.getByRole('heading', { name, exact: true }),
  })
}

test.describe('Relationship-table row removal', () => {
  test('default ✕ disconnects a post (the post still exists)', async ({ page }) => {
    const user = generateTestUser()
    await signUp(page, user)

    const stamp = `${Date.now()}`
    await createPublishedPost(page, { title: `Keep ${stamp}`, slug: `keep-${stamp}` })
    await createPublishedPost(page, { title: `Drop ${stamp}`, slug: `drop-${stamp}` })

    await openCurrentUserEditPage(page, user.email)

    const posts = tableByHeading(page, 'Posts')
    await expect(posts).toBeVisible()
    const dropRow = posts.locator('[data-slot="relationship-table-row"]', {
      hasText: `Drop ${stamp}`,
    })
    await expect(dropRow).toBeVisible()

    await dropRow.locator('[data-slot="relationship-table-remove"]').click()

    await expect(
      posts.locator('[data-slot="relationship-table-row"]', { hasText: `Drop ${stamp}` }),
    ).toHaveCount(0, { timeout: 10000 })
    await expect(
      posts.locator('[data-slot="relationship-table-row"]', { hasText: `Keep ${stamp}` }),
    ).toBeVisible()

    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(`drop-${stamp}`, { exact: true })).toBeVisible()
  })

  test('delete opt-in ✕ confirms, then deletes the note', async ({ page }) => {
    const user = generateTestUser()
    await signUp(page, user)

    const stamp = `${Date.now()}`
    const noteBody = `Note ${stamp}`
    await createNote(page, noteBody)

    await openCurrentUserEditPage(page, user.email)

    const notes = tableByHeading(page, 'Notes')
    await expect(notes).toBeVisible()
    const noteRow = notes.locator('[data-slot="relationship-table-row"]', { hasText: noteBody })
    await expect(noteRow).toBeVisible()

    await noteRow.locator('[data-slot="relationship-table-remove"]').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Delete' }).click()

    await expect(dialog).toBeHidden({ timeout: 10000 })

    await expect(
      notes.locator('[data-slot="relationship-table-row"]', { hasText: noteBody }),
    ).toHaveCount(0, { timeout: 10000 })

    await page.goto('/admin/note')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(noteBody)).toHaveCount(0)
  })
})
