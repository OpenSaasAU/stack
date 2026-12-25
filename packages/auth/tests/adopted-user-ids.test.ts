import { betterAuth, type Auth, type BetterAuthOptions } from 'better-auth'
import { hashPassword } from 'better-auth/crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { config as defineConfig } from '@opensaas/stack-core'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import { authCollection } from '../src/adapter/surface.js'
import { authPlugin } from '../src/config/plugin.js'
import { buildBetterAuthOptions, getSessionFromAuth } from '../src/server/index.js'

const BOOT = 120_000
const ADOPTED_USER_ID = 'Kq7ZbW2xN9mTfR4vLs8HcY1pJd6GaE3u'
const EMAIL = 'adopted@example.com'
const PASSWORD = 'correct-horse-battery'
const GOOGLE_ACCOUNT_ID = '100000000000000000001'
const EXISTING_SESSION_TOKEN = 'a-session-token-from-before-the-upgrade'

let database: TestDatabase
let auth: Auth<BetterAuthOptions>

beforeAll(async () => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'adopted-user-ids-test-secret-0000000000')
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000')
  const built = await defineConfig({
    plugins: [authPlugin({ emailAndPassword: { enabled: true } })],
    db: { provider: 'postgresql', idField: 'cuid' },
    lists: {},
  })
  database = await createTestDatabase(built)
  const context = database.context()
  auth = betterAuth(await buildBetterAuthOptions(built, context))

  const now = new Date().toISOString()
  const times = { createdAt: now, updatedAt: now }
  const insert = (list: string, row: Record<string, unknown>) =>
    authCollection(context.unsafe, 'public', list).create({ ...row, ...times })

  await insert('User', { id: ADOPTED_USER_ID, name: 'Adopted', email: EMAIL, emailVerified: true })
  await insert('Account', {
    id: 'Zt4mXc8QpLw2VnB6yRf0KsJd9HgT3aEu',
    accountId: ADOPTED_USER_ID,
    providerId: 'credential',
    userId: ADOPTED_USER_ID,
    password: await hashPassword(PASSWORD),
  })
  await insert('Account', {
    id: 'Bn5vMk1ZxQw7RtY3uPoI8sDf6GhJ0lCe',
    accountId: GOOGLE_ACCOUNT_ID,
    providerId: 'google',
    userId: ADOPTED_USER_ID,
  })
  await insert('Session', {
    id: 'Wy2eRt9UiOp4AsDf7GhJk1LzXc5VbN8m',
    token: EXISTING_SESSION_TOKEN,
    userId: ADOPTED_USER_ID,
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  })
}, BOOT)

afterAll(async () => {
  vi.unstubAllEnvs()
  await database?.close()
})

describe('users adopted with the ids better-auth gave them, on a cuid text column', () => {
  it('signs an adopted user in by password and reads the session back', async () => {
    const response = await auth.api.signInEmail({
      body: { email: EMAIL, password: PASSWORD },
      returnHeaders: true,
    })
    const cookie = response.headers
      .getSetCookie()
      .map((entry) => entry.split(';')[0])
      .join('; ')

    const session = await getSessionFromAuth(auth, ['userId', 'email'], new Headers({ cookie }))
    expect(session).toMatchObject({ userId: ADOPTED_USER_ID, email: EMAIL })
  })

  it('finds the owner of a linked social account', async () => {
    const { internalAdapter } = await auth.$context
    const owner = await internalAdapter.findAccountOwnerByKey({
      providerId: 'google',
      accountId: GOOGLE_ACCOUNT_ID,
    })
    expect(owner).toMatchObject({ kind: 'owned', user: { id: ADOPTED_USER_ID } })
  })

  it('keeps a session that was open before the upgrade', async () => {
    const { internalAdapter } = await auth.$context
    const found = await internalAdapter.findSession(EXISTING_SESSION_TOKEN)
    expect(found?.user.id).toBe(ADOPTED_USER_ID)
  })

  it('updates and deletes an adopted user by id', async () => {
    const { internalAdapter } = await auth.$context
    const updated = await internalAdapter.updateUser(ADOPTED_USER_ID, { name: 'Renamed' })
    expect(updated).toMatchObject({ id: ADOPTED_USER_ID, name: 'Renamed' })

    await internalAdapter.deleteUser(ADOPTED_USER_ID)
    expect(await internalAdapter.findUserById(ADOPTED_USER_ID)).toBeNull()
  })
})
