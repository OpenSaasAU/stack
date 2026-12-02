import { test, expect } from '@playwright/test'
import { submitAndAwaitServerAction } from '../utils/server-action.js'

const BASE_URL = 'http://localhost:3002'

test.describe('tiptap-demo custom field registration', () => {
  test('renders the registered Tiptap editor, not the unsupported-field fallback', async ({
    page,
  }) => {
    await page.goto(`${BASE_URL}/admin/article/create`)
    await page.waitForLoadState('networkidle')

    await expect(page.locator('text=Unsupported field type')).toHaveCount(0)
    await expect(page.locator('.tiptap-toolbar').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Bold' }).first()).toBeVisible()
  })

  test('blocks create when the required rich text field is left untouched', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/article/create`)
    await page.waitForLoadState('networkidle')

    const unique = `Untouched ${Date.now()}`
    await page.fill('input[name="title"]', unique)
    await page.fill('input[name="slug"]', `untouched-${Date.now()}`)
    await submitAndAwaitServerAction(page)

    await expect(page).toHaveURL(/\/admin\/article\/create/)

    await page.goto(`${BASE_URL}/admin/article`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator(`text=${unique}`)).toHaveCount(0)
  })

  test('leaves an untouched optional rich text field empty after create', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/article/create`)
    await page.waitForLoadState('networkidle')

    const unique = `With content ${Date.now()}`
    await page.fill('input[name="title"]', unique)
    await page.fill('input[name="slug"]', `with-content-${Date.now()}`)

    const editors = page.locator('.tiptap.ProseMirror')
    await editors.first().click()
    await page.keyboard.type('This article has real content.')

    await submitAndAwaitServerAction(page)
    await page.goto(`${BASE_URL}/admin/article`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator(`text=${unique}`)).toBeVisible({ timeout: 5000 })

    const articleRow = page.locator('tr', { has: page.locator(`text=${unique}`) })
    await articleRow.locator('[data-slot="row-title-link"]').click()
    await page.waitForLoadState('networkidle')

    const editorsOnEditPage = page.locator('.tiptap.ProseMirror')
    await expect(editorsOnEditPage.first()).toContainText('This article has real content.')
    await expect(editorsOnEditPage.nth(1)).toHaveText('')
  })
  test('saves and reloads a heading, an ordered list, a typed link and a pasted link with a title', async ({
    page,
  }) => {
    await page.goto(`${BASE_URL}/admin/article/create`)
    await page.waitForLoadState('networkidle')

    const unique = `Rich ${Date.now()}`
    await page.fill('input[name="title"]', unique)
    await page.fill('input[name="slug"]', `rich-${Date.now()}`)

    const content = page.locator('.tiptap.ProseMirror').first()
    await content.click()
    await page.keyboard.type('# Heading')
    await page.keyboard.press('Enter')
    await page.keyboard.type('1. first item')
    await page.keyboard.press('Enter')
    await page.keyboard.type('second item')

    const excerpt = page.locator('.tiptap.ProseMirror').nth(1)
    await excerpt.click()
    await page.keyboard.type('Typed ')
    await page.getByRole('button', { name: 'Link' }).last().click()
    await page.getByLabel('Link URL').fill('https://example.com/typed')
    await page.getByRole('button', { name: 'Apply link' }).click()
    await excerpt.click()
    await excerpt.evaluate((el) => {
      const data = new DataTransfer()
      data.setData(
        'text/html',
        '<p>See <a href="https://en.wikipedia.org/wiki/Cat" title="Cat" class="external text" rel="nofollow" target="_self">cats</a></p>',
      )
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
    })
    await expect(excerpt.locator('a[href="https://en.wikipedia.org/wiki/Cat"]')).toHaveText('cats')

    await submitAndAwaitServerAction(page)
    await page.goto(`${BASE_URL}/admin/article`)
    await page.waitForLoadState('networkidle')
    const articleRow = page.locator('tr', { has: page.locator(`text=${unique}`) })
    await articleRow.locator('[data-slot="row-title-link"]').click()
    await page.waitForLoadState('networkidle')

    const reloaded = page.locator('.tiptap.ProseMirror').first()
    await expect(reloaded.locator('h1')).toHaveText('Heading')
    await expect(reloaded.locator('ol li')).toHaveCount(2)
    const reloadedExcerpt = page.locator('.tiptap.ProseMirror').nth(1)
    await expect(reloadedExcerpt.locator('a[href="https://example.com/typed"]')).toHaveCount(1)
    await expect(reloadedExcerpt.locator('a[href="https://en.wikipedia.org/wiki/Cat"]')).toHaveText(
      'cats',
    )
  })
})
