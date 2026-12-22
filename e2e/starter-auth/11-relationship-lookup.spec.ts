import { test, expect, type Page } from '@playwright/test'
import { signUp, generateTestUser } from '../utils/auth.js'

test.describe('Relationship lookup', () => {
  async function createPublishedPost(page: Page, { title, slug }: { title: string; slug: string }) {
    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await page.click('text=/create|new/i')
    await page.waitForLoadState('networkidle')
    await page.fill('input[name="title"]', title)
    await page.fill('input[name="slug"]', slug)
    await page.fill('textarea[name="content"]', 'Body content for the post.')
    await page.getByLabel('Status').click()
    await page.getByRole('option', { name: 'Published' }).click()
    await page.click('button[type="submit"]')
    await page.waitForURL(/\/admin\/post$/, { timeout: 10000 })
  }

  const titleCell = (page: Page, title: string) =>
    page.getByRole('cell', { name: title, exact: true })

  test('offers only the author the session can see, filters to exactly their posts, and links from a count', async ({
    page,
    browser,
  }) => {
    const tag = Math.random().toString(36).slice(2, 8)
    const ownName = `Lookup ${tag}`
    const otherName = `Lookup ${tag} Reed`
    const own = generateTestUser(ownName)

    const otherContext = await browser.newContext()
    const otherPage = await otherContext.newPage()
    await signUp(otherPage, generateTestUser(otherName))
    await createPublishedPost(otherPage, { title: `By ${otherName}`, slug: `lookup-other-${tag}` })
    await otherContext.close()

    await signUp(page, own)
    await createPublishedPost(page, { title: `By ${ownName}`, slug: `lookup-own-${tag}` })

    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await expect(titleCell(page, `By ${otherName}`)).toHaveCount(1)
    await page.getByRole('combobox', { name: 'Filter post' }).fill('author')
    await page.getByRole('option', { name: 'Author', exact: true }).click()
    await page.keyboard.type(ownName)
    const ownOption = page.getByRole('option', { name: ownName, exact: true })
    await expect(ownOption).toBeVisible()
    await expect(page.getByRole('option', { name: otherName, exact: true })).toHaveCount(0)
    await ownOption.click()

    await page.waitForURL(/search=author(%3A|:)(%23|#)/, { timeout: 10000 })
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('group', { name: `Author is ${ownName}` })).toBeVisible()
    await expect(titleCell(page, `By ${ownName}`)).toHaveCount(1)
    await expect(titleCell(page, `By ${otherName}`)).toHaveCount(0)

    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('group', { name: `Author is ${ownName}` })).toBeVisible()

    await page.goto(`/admin/user?search=${encodeURIComponent(own.email)}`)
    await page.waitForLoadState('networkidle')
    const row = page.locator('tbody tr', { hasText: own.email })
    await expect(row).toHaveCount(1)
    await row.getByRole('link', { name: '1', exact: true }).click()

    await page.waitForURL(/\/admin\/post\?search=author(%3A|:)(%23|#)/, { timeout: 10000 })
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('group', { name: `Author is ${ownName}` })).toBeVisible()
    await expect(titleCell(page, `By ${ownName}`)).toHaveCount(1)
    await expect(titleCell(page, `By ${otherName}`)).toHaveCount(0)
  })

  test('typing the field and a name together goes straight to the matching authors', async ({
    page,
  }) => {
    const tag = Math.random().toString(36).slice(2, 8)
    const name = `Typed ${tag}`
    const author = generateTestUser(name)
    await signUp(page, author)
    await createPublishedPost(page, { title: `By ${name}`, slug: `lookup-typed-${tag}` })

    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    const bar = page.getByRole('combobox', { name: 'Filter post' })
    await bar.fill(`author ${name}`)

    const options = page.getByRole('option')
    await expect(options.first()).toHaveText(name)
    await expect(page.getByRole('option', { name: `Author contains ${name}` })).toBeVisible()
    await expect(
      page.getByRole('option', { name: `Search all text for “author ${name}”` }),
    ).toBeVisible()

    await bar.press('Enter')
    await page.waitForURL(/search=author(%3A|:)(%23|#)/, { timeout: 10000 })
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('group', { name: `Author is ${name}` })).toBeVisible()
    await expect(titleCell(page, `By ${name}`)).toHaveCount(1)
  })

  test('names the relationship conditions "is" and "is not"', async ({ page }) => {
    await signUp(page, generateTestUser('Conditions'))
    await page.goto('/admin/post')
    await page.waitForLoadState('networkidle')
    await page.getByRole('combobox', { name: 'Filter post' }).fill('author')
    await page.getByRole('option', { name: 'Author', exact: true }).click()
    const conditions = page.getByRole('group', { name: 'Author condition' })
    await expect(conditions.getByRole('button', { name: 'is', exact: true })).toBeVisible()
    await expect(conditions.getByRole('button', { name: 'is not', exact: true })).toBeVisible()
    await expect(conditions.getByRole('button', { name: 'does not contain' })).toHaveCount(0)
  })
})
