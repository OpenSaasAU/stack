import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { config as defineConfig } from '@opensaas/stack-core'
import type { AnyStackContext, OpenSaasConfig } from '@opensaas/stack-core'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import { authPlugin } from '../src/config/plugin.js'
import { createAuth } from '../src/server/index.js'
import { setAuth } from './helpers/example-auth.js'
import type {
  RequestPasswordResetAction,
  ResetPasswordAction,
  SignInAction,
  SignUpAction,
} from '../src/ui/types.js'

interface EmailActions {
  signInAction: SignInAction
  signUpAction: SignUpAction
  requestPasswordResetAction: RequestPasswordResetAction
  resetPasswordAction: ResetPasswordAction
}

const client = vi.hoisted(() => ({ ip: '' }))

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': client.ip }),
  cookies: async () => ({ set: () => undefined }),
}))

let opensaasConfig: OpenSaasConfig
let database: TestDatabase
let resetToken: string | undefined
let nextIp = 1

beforeAll(async () => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'auth-actions-test-secret-00000000000000')
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000')
  opensaasConfig = await defineConfig({
    plugins: [
      authPlugin({
        emailAndPassword: {
          enabled: true,
          sendResetPassword: async ({ token }) => {
            resetToken = token
          },
        },
        passwordReset: { enabled: true },
        rateLimit: { enabled: true, window: 60, max: 3 },
      }),
    ],
    db: { provider: 'postgresql' },
    lists: {},
  })
  database = await createTestDatabase(opensaasConfig)
  const context: AnyStackContext = database.context()
  setAuth(createAuth(opensaasConfig, context))
})

beforeEach(() => {
  client.ip = `203.0.113.${nextIp++}`
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await database?.close()
})

describe.each(['starter-auth', 'auth-demo'])('the email actions in %s', (example) => {
  let actions: EmailActions
  const email = `${example}@example.com`

  beforeAll(async () => {
    const file = new URL(`../../../examples/${example}/lib/actions/auth.ts`, import.meta.url)
    actions = await import(file.href)
  })

  it('sign up, reset the password and sign in with the new one', async () => {
    expect(
      await actions.signUpAction({ name: 'Ada', email, password: 'first-password' }),
    ).toMatchObject({ success: true })
    expect(await actions.requestPasswordResetAction({ email })).toMatchObject({ success: true })
    if (resetToken === undefined) throw new Error('no password reset email was sent')
    expect(
      await actions.resetPasswordAction({ token: resetToken, password: 'second-password' }),
    ).toMatchObject({ success: true })
    expect(await actions.signInAction({ email, password: 'second-password' })).toMatchObject({
      success: true,
    })
  })

  it.each([
    ['sign-in', () => actions.signInAction({ email, password: 'wrong-password' })],
    [
      'sign-up',
      () => actions.signUpAction({ name: 'Ada', email: 'not-an-email', password: 'a-password' }),
    ],
    ['password reset request', () => actions.requestPasswordResetAction({ email })],
    [
      'password reset',
      () => actions.resetPasswordAction({ token: 'guess', password: 'a-password' }),
    ],
  ])('rate limits %s', async (_, submit) => {
    const results = []
    for (let attempt = 0; attempt < 4; attempt++) results.push(await submit())
    expect(results[0]).not.toMatchObject({ error: expect.stringMatching(/too many/i) })
    expect(results[3]).toMatchObject({
      success: false,
      error: expect.stringMatching(/too many/i),
    })
  })
})
