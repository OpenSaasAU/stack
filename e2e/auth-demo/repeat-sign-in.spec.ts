import { test, expect, request, type APIRequestContext, type Browser } from '@playwright/test'
import { generateTestUser, signIn } from '../utils/auth.js'
import { buildExample, startFreshApp, type FreshApp } from '../utils/fresh-app.js'

type TestUser = ReturnType<typeof generateTestUser>

async function signUpThroughRoute(api: APIRequestContext, user: TestUser) {
  const response = await api.post('/api/auth/sign-up/email', { data: user })
  expect(response.status(), await response.text()).toBe(200)
}

async function signInTwiceThroughRoute(api: APIRequestContext, { email, password }: TestUser) {
  for (const attempt of ['first', 'second']) {
    const response = await api.post('/api/auth/sign-in/email', { data: { email, password } })
    expect(response.status(), `${attempt} sign-in: ${await response.text()}`).toBe(200)
  }
}

async function signInTwiceThroughPage(browser: Browser, app: FreshApp, user: TestUser) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const context = await browser.newContext({ baseURL: app.baseURL })
    await signIn(await context.newPage(), user)
    await context.close()
  }
}

test.describe('repeat sign-in in a production build with a database-backed rate limit', () => {
  test.describe.configure({ mode: 'default', timeout: 300_000 })

  test.beforeAll(async () => {
    test.setTimeout(600_000)
    await buildExample('auth-demo')
  })

  for (const firstTouch of ['page', 'route handler'] as const) {
    test(`signs in twice when a ${firstTouch} touches the database first`, async ({ browser }) => {
      const app = await startFreshApp('production', 3103, 'auth-demo')
      const api = await request.newContext({
        baseURL: app.baseURL,
        extraHTTPHeaders: { Origin: app.baseURL, 'x-forwarded-for': '203.0.113.10' },
      })
      try {
        const user = generateTestUser()
        if (firstTouch === 'page') {
          const context = await browser.newContext({ baseURL: app.baseURL })
          await (await context.newPage()).goto('/admin')
          await context.close()
        }
        await signUpThroughRoute(api, user)
        await signInTwiceThroughRoute(api, user)
        await signInTwiceThroughPage(browser, app, user)
      } finally {
        await api.dispose()
        await app.stop()
      }
    })
  }
})
