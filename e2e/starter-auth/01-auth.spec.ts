import { test, expect } from '@playwright/test'
import { signUp, signIn, signOut, generateTestUser } from '../utils/auth.js'

test.describe('Authentication', () => {
  test.describe('Sign Up', () => {
    test('should successfully sign up a new user', async ({ page }) => {
      const user = generateTestUser()

      await page.goto('/sign-up', { waitUntil: 'networkidle' })

      await page.waitForSelector('input#name:not([disabled])', { state: 'visible' })

      await page.getByRole('textbox', { name: 'Name' }).fill(user.name)
      await page.getByRole('textbox', { name: 'Email' }).fill(user.email)
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(user.password)
      await page.getByRole('textbox', { name: 'Confirm Password' }).fill(user.password)

      await page.getByRole('button', { name: 'Sign Up' }).click()

      await page.waitForURL('/admin', { timeout: 10000 })

      await expect(page.locator('text=/sign out/i')).toBeVisible()
    })

    test('should show validation error for invalid email', async ({ page }) => {
      await page.goto('/sign-up', { waitUntil: 'networkidle' })
      await page.waitForSelector('input#name:not([disabled])', { state: 'visible' })

      await page.evaluate(() => {
        const forms = document.querySelectorAll('form')
        forms.forEach((form) => form.setAttribute('novalidate', 'novalidate'))
      })

      await page.getByRole('textbox', { name: 'Name' }).fill('Test User')
      await page.getByRole('textbox', { name: 'Email' }).fill('invalid-email')
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill('password123')
      await page.getByRole('textbox', { name: 'Confirm Password' }).fill('password123')

      await page.getByRole('button', { name: 'Sign Up' }).click()

      await expect(page.locator('text="Invalid email address"').first()).toBeVisible({
        timeout: 5000,
      })
    })

    test('should show validation error for short password', async ({ page }) => {
      await page.goto('/sign-up', { waitUntil: 'networkidle' })
      await page.waitForSelector('input#name:not([disabled])', { state: 'visible' })

      await page.evaluate(() => {
        const forms = document.querySelectorAll('form')
        forms.forEach((form) => form.setAttribute('novalidate', 'novalidate'))
      })

      await page.getByRole('textbox', { name: 'Name' }).fill('Test User')
      await page.getByRole('textbox', { name: 'Email' }).fill('test@example.com')
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill('short')
      await page.getByRole('textbox', { name: 'Confirm Password' }).fill('short')

      await page.getByRole('button', { name: 'Sign Up' }).click()

      await expect(page.locator('text="Password too short"').first()).toBeVisible({
        timeout: 5000,
      })
    })

    test('should prevent duplicate email registration', async ({ page }) => {
      const user = generateTestUser()

      await signUp(page, user)

      await page.goto('/sign-up', { waitUntil: 'networkidle' })
      await page.waitForSelector('input#name:not([disabled])', { state: 'visible' })

      await page.getByRole('textbox', { name: 'Name' }).fill('Another User')
      await page.getByRole('textbox', { name: 'Email' }).fill(user.email)
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill('anotherpassword123')
      await page.getByRole('textbox', { name: 'Confirm Password' }).fill('anotherpassword123')

      await page.getByRole('button', { name: 'Sign Up' }).click()

      await expect(page.locator('text=/already|exists/i')).toBeVisible({
        timeout: 5000,
      })
    })
  })

  test.describe('Sign In', () => {
    let testUser: ReturnType<typeof generateTestUser>

    test.beforeEach(async ({ page }) => {
      testUser = generateTestUser()
      await signUp(page, testUser)
      await page.goto('/sign-in')
    })

    test('should successfully sign in with correct credentials', async ({ page }) => {
      await page.goto('/sign-in', { waitUntil: 'networkidle' })
      await page.waitForSelector('input#email:not([disabled])', { state: 'visible' })

      await page.getByRole('textbox', { name: 'Email' }).fill(testUser.email)
      await page.getByRole('textbox', { name: 'Password' }).fill(testUser.password)

      await page.getByRole('button', { name: 'Sign In' }).click()

      await page.waitForURL('/admin', { timeout: 10000 })

      await expect(page.locator('text=/sign out/i')).toBeVisible()
    })

    test('should show error for incorrect password', async ({ page }) => {
      await page.goto('/sign-in', { waitUntil: 'networkidle' })
      await page.waitForSelector('input#email:not([disabled])', { state: 'visible' })

      await page.getByRole('textbox', { name: 'Email' }).fill(testUser.email)
      await page.getByRole('textbox', { name: 'Password' }).fill('wrongpassword')

      await page.getByRole('button', { name: 'Sign In' }).click()

      await expect(page.locator('text=/invalid|incorrect|error/i')).toBeVisible({ timeout: 5000 })
    })

    test('should show error for non-existent user', async ({ page }) => {
      await page.goto('/sign-in', { waitUntil: 'networkidle' })
      await page.waitForSelector('input#email:not([disabled])', { state: 'visible' })

      await page.getByRole('textbox', { name: 'Email' }).fill('nonexistent@example.com')
      await page.getByRole('textbox', { name: 'Password' }).fill('password123')

      await page.getByRole('button', { name: 'Sign In' }).click()

      await expect(page.locator('text=/invalid|not found|error/i')).toBeVisible({ timeout: 5000 })
    })
  })

  test.describe('Password Reset', () => {
    test('should display password reset page', async ({ page }) => {
      await page.goto('/forgot-password', { waitUntil: 'networkidle' })

      await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible()

      await expect(page.getByRole('button', { name: /reset|submit/i })).toBeVisible()
    })

    test('should accept email submission for password reset', async ({ page }) => {
      const user = generateTestUser()

      await page.goto('/forgot-password', { waitUntil: 'networkidle' })
      await page.waitForSelector('input#email:not([disabled])', { state: 'visible' })

      await page.evaluate(() => {
        const forms = document.querySelectorAll('form')
        forms.forEach((form) => form.setAttribute('novalidate', 'novalidate'))
      })

      await page.getByRole('textbox', { name: 'Email' }).fill(user.email)
      await page.getByRole('button', { name: /reset|submit/i }).click()

      await expect(
        page.locator('text=/email sent|check your email|reset link|password reset/i').first(),
      ).toBeVisible({ timeout: 5000 })
    })
  })

  test.describe('Sign Out', () => {
    test('ends the session, so neither Back nor a reload gets the admin back', async ({ page }) => {
      await signUp(page, generateTestUser())
      await page.goto('/admin/post')
      await expect(page.getByRole('button', { name: 'Sign Out' })).toBeVisible()

      await signOut(page)

      await page.goBack()
      await expect(page).toHaveURL(/\/sign-in/, { timeout: 5000 })
      await expect(page.getByRole('button', { name: 'Sign Out' })).toBeHidden()

      await page.reload()
      await expect(page).toHaveURL(/\/sign-in/, { timeout: 5000 })

      await page.goto('/admin')
      await expect(page).toHaveURL(/\/sign-in/, { timeout: 5000 })
    })

    test('leaves the user able to sign back in', async ({ page }) => {
      const user = generateTestUser()
      await signUp(page, user)

      await signOut(page)
      await signIn(page, user)

      await expect(page.getByRole('button', { name: 'Sign Out' })).toBeVisible()
    })
  })

  test.describe('Session Persistence', () => {
    test('should maintain session across page reloads', async ({ page }) => {
      const user = generateTestUser()

      await signUp(page, user)
      await expect(page.locator('text=/sign out/i')).toBeVisible()

      await page.reload()

      await expect(page.locator('text=/sign out/i')).toBeVisible()
    })

    test('should maintain session across navigation', async ({ page }) => {
      const user = generateTestUser()
      await signUp(page, user)

      await page.goto('/admin')
      await expect(page.locator('text=/sign out/i')).toBeVisible()

      await page.goto('/')
      await page.goto('/admin')
      await expect(page.locator('text=/sign out/i')).toBeVisible()
    })
  })
})
