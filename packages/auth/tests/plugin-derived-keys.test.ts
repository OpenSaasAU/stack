import { describe, it, expect, vi } from 'vitest'
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import type { AccessContext, StackContext } from '@opensaas/stack-core'
import type { BetterAuthPlugin } from 'better-auth'
import { authPlugin } from '../src/config/plugin.js'
import type { AuthRuntimeServices } from '../src/runtime/types.js'

describe('authPlugin - add-vs-extend with derived keys', () => {
  it("does NOT extend or overwrite an app's own User when keys are customised", async () => {
    const appUserHook = vi.fn()
    const result = await config({
      db: { provider: 'postgresql' },
      plugins: [
        authPlugin({
          user: { modelName: 'AuthUser' },
          session: { modelName: 'AuthSession' },
          account: { modelName: 'AuthAccount' },
          verification: { modelName: 'AuthVerification' },
        }),
      ],
      lists: {
        User: list({
          fields: {
            subjectId: text({ validation: { isRequired: true } }),
          },
          hooks: { beforeOperation: appUserHook },
        }),
      },
    })

    expect(result.lists).toHaveProperty('AuthUser')
    expect(result.lists).toHaveProperty('AuthSession')
    expect(result.lists).toHaveProperty('AuthAccount')
    expect(result.lists).toHaveProperty('AuthVerification')

    const appUser = result.lists.User
    expect(appUser.fields).toHaveProperty('subjectId')
    expect(appUser.fields).not.toHaveProperty('email')
    expect(appUser.fields).not.toHaveProperty('emailVerified')
    expect(appUser.fields).not.toHaveProperty('sessions')
    expect(appUser.hooks?.beforeOperation).toBe(appUserHook)

    expect(result.lists.AuthUser.fields).toHaveProperty('email')
    expect(result.lists.AuthUser.fields).toHaveProperty('sessions')
  })

  it('still merges auth fields into an existing list that shares the default key', async () => {
    const result = await config({
      db: { provider: 'postgresql' },
      plugins: [authPlugin({})],
      lists: {
        User: list({
          fields: {
            bio: text(),
          },
        }),
      },
    })

    const user = result.lists.User
    expect(user.fields).toHaveProperty('bio')
    expect(user.fields).toHaveProperty('email')
    expect(user.fields).toHaveProperty('sessions')
  })

  it("does not overwrite an app's admin-only access when the auth plugin extends the same default key (ADR-0013)", async () => {
    const adminOnlyUpdate = vi.fn(() => false)
    const adminOnlyQuery = vi.fn(() => false)

    const result = await config({
      db: { provider: 'postgresql' },
      plugins: [authPlugin({})],
      lists: {
        User: list({
          fields: { bio: text() },
          access: {
            operation: {
              query: adminOnlyQuery,
              update: adminOnlyUpdate,
            },
          },
        }),
      },
    })

    const user = result.lists.User
    expect(user.fields).toHaveProperty('email')
    expect(user.access?.operation?.query).toBe(adminOnlyQuery)
    expect(user.access?.operation?.update).toBe(adminOnlyUpdate)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- access control parameters are runtime values
    expect(user.access?.operation?.query?.({} as any)).toBe(false)
  })

  it('routes a better-auth plugin schema extension of `user` onto the remapped Auth list, not an unrelated host User', async () => {
    const anonymousBetterAuthPlugin = {
      id: 'anonymous',
      schema: {
        user: {
          fields: {
            isAnonymous: { type: 'boolean', required: false },
          },
        },
      },
    } as unknown as BetterAuthPlugin

    const hostUserUpdate = vi.fn(() => false)
    const result = await config({
      db: { provider: 'postgresql' },
      plugins: [
        authPlugin({
          user: { modelName: 'AuthUser' },
          session: { modelName: 'AuthSession' },
          account: { modelName: 'AuthAccount' },
          verification: { modelName: 'AuthVerification' },
          betterAuthPlugins: [anonymousBetterAuthPlugin],
        }),
      ],
      lists: {
        User: list({
          fields: {
            subjectId: text({ validation: { isRequired: true } }),
          },
          access: { operation: { update: hostUserUpdate } },
        }),
      },
    })

    expect(result.lists.AuthUser.fields).toHaveProperty('isAnonymous')
    expect(result.lists.AuthUser.fields).toHaveProperty('email')

    const appUser = result.lists.User
    expect(appUser.fields).toHaveProperty('subjectId')
    expect(appUser.fields).not.toHaveProperty('isAnonymous')
    expect(appUser.fields).not.toHaveProperty('email')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- access control parameters are runtime values
    expect(appUser.access?.operation?.update?.({} as any)).toBe(false)
    expect(appUser.access?.operation?.update).toBe(hostUserUpdate)
  })

  it('preserves the derived Auth list db (map/schema/timestamps) and access when a better-auth plugin extends a base model (#861)', async () => {
    const anonymousBetterAuthPlugin = {
      id: 'anonymous',
      schema: {
        user: {
          fields: {
            isAnonymous: { type: 'boolean', required: false },
          },
        },
      },
    } as unknown as BetterAuthPlugin

    const userQuery = vi.fn(() => true)
    const result = await config({
      db: { provider: 'postgresql' },
      plugins: [
        authPlugin({
          schema: 'auth',
          user: { modelName: 'AuthUser' },
          session: { modelName: 'AuthSession' },
          account: { modelName: 'AuthAccount' },
          verification: { modelName: 'AuthVerification' },
          betterAuthPlugins: [anonymousBetterAuthPlugin],
          access: { user: { operation: { query: userQuery } } },
        }),
      ],
      lists: {},
    })

    const authUser = result.lists.AuthUser

    expect(authUser.fields).toHaveProperty('isAnonymous')
    expect(authUser.db?.map).toBe('AuthUser')
    expect(authUser.db?.schema).toBe('auth')
    expect(authUser.db?.timestamps).toBe(true)
    expect(authUser.access?.operation?.query).toBe(userQuery)
  })

  it('keeps a plugin-table credential field read-denied even when the app redeclares that list and field (issue #1014)', async () => {
    const mcpBetterAuthPlugin = {
      id: 'test-mcp',
      schema: {
        oauthClient: {
          fields: {
            clientSecret: { type: 'string' as const, required: false },
            name: { type: 'string' as const, required: false },
          },
        },
      },
    }

    const result = await config({
      db: { provider: 'postgresql' },
      plugins: [authPlugin({ betterAuthPlugins: [mcpBetterAuthPlugin] })],
      lists: {
        OauthClient: list({
          fields: { clientSecret: text() },
          access: { operation: { query: () => true } },
        }),
      },
    })

    const oauthClient = result.lists.OauthClient
    expect(oauthClient.fields.clientSecret.access?.read).toBeTypeOf('function')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- minimal read-access call fixture
    expect(await oauthClient.fields.clientSecret.access!.read!({} as any)).toBe(false)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- access control parameters are runtime values
    expect(oauthClient.access?.operation?.query?.({} as any)).toBe(true)
  })
})

describe('authPlugin - runtime user-key resolution', () => {
  function makeFakeContext(session: { userId?: string } | null) {
    const accessedKeys: string[] = []
    const sudoAccessedKeys: string[] = []

    const db = new Proxy(
      {},
      {
        get(_target, key: string) {
          accessedKeys.push(key)
          return { where: () => ({ first: async () => null }) }
        },
      },
    )
    const sudoDb = new Proxy(
      {},
      {
        get(_target, key: string) {
          sudoAccessedKeys.push(key)
          return {
            where: ({ id }: { id: string }) => ({
              first: async () => ({ id, __model: key }),
            }),
          }
        },
      },
    )
    const sudoContext = { session, db: sudoDb, _isSudo: true } as unknown as StackContext
    const context = { session, db } as unknown as AccessContext
    const sudo = () => sudoContext
    return { context, sudo, accessedKeys, sudoAccessedKeys }
  }

  it('getUser resolves through sudo(), not the plain (closed-by-default) context.db', async () => {
    const plugin = authPlugin({})
    const { context, sudo, accessedKeys, sudoAccessedKeys } = makeFakeContext({ userId: 'u1' })
    const services = plugin.runtime?.(context, sudo) as AuthRuntimeServices

    const user = (await services.getUser('u1')) as { __model: string }
    expect(sudoAccessedKeys).toContain('User')
    expect(accessedKeys).not.toContain('User')
    expect(user.__model).toBe('User')
  })

  it('getUser uses the configured user model list key (AuthUser)', async () => {
    const plugin = authPlugin({ user: { modelName: 'AuthUser' } })
    const { context, sudo, sudoAccessedKeys } = makeFakeContext({ userId: 'u1' })
    const services = plugin.runtime?.(context, sudo) as AuthRuntimeServices

    const user = (await services.getUser('u1')) as { __model: string }
    expect(sudoAccessedKeys).toContain('AuthUser')
    expect(sudoAccessedKeys).not.toContain('User')
    expect(user.__model).toBe('AuthUser')
  })

  it('getCurrentUser uses the configured user model list key via sudo()', async () => {
    const plugin = authPlugin({ user: { modelName: 'AuthUser' } })
    const { context, sudo, accessedKeys, sudoAccessedKeys } = makeFakeContext({ userId: 'u1' })
    const services = plugin.runtime?.(context, sudo) as AuthRuntimeServices

    const user = (await services.getCurrentUser()) as { __model: string }
    expect(sudoAccessedKeys).toContain('AuthUser')
    expect(accessedKeys).not.toContain('AuthUser')
    expect(user.__model).toBe('AuthUser')
  })

  it('getCurrentUser returns null when there is no session', async () => {
    const plugin = authPlugin({ user: { modelName: 'AuthUser' } })
    const { context, sudo } = makeFakeContext(null)
    const services = plugin.runtime?.(context, sudo) as AuthRuntimeServices

    expect(await services.getCurrentUser()).toBeNull()
  })
})
