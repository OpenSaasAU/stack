import { describe, it, expect, expectTypeOf } from 'vitest'
import type { OpenSaasConfig, AccessContext, Session } from '@opensaas/stack-core'
import { emailOTP } from 'better-auth/plugins'
import { createAuth, getSessionFromAuth } from './index.js'

type TestPlugins = [ReturnType<typeof emailOTP>]

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- referenced only via `typeof` below
function callWithNoPlugins(
  config: OpenSaasConfig | Promise<OpenSaasConfig>,
  context: AccessContext | Promise<AccessContext>,
) {
  return createAuth(config, context)
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- referenced only via `typeof` below
function callWithPlugins(
  config: OpenSaasConfig | Promise<OpenSaasConfig>,
  context: AccessContext | Promise<AccessContext>,
  plugins: TestPlugins,
) {
  return createAuth(config, context, plugins)
}

type WidenedAuth = ReturnType<typeof callWithNoPlugins>
type NarrowedAuth = ReturnType<typeof callWithPlugins>

describe('getSessionFromAuth accepts either createAuth() overload (#906)', () => {
  it('accepts the widened Auth<BetterAuthOptions> instance with no cast', () => {
    expectTypeOf<WidenedAuth>().toExtend<Parameters<typeof getSessionFromAuth>[0]>()
  })

  it('accepts the narrowed, plugin-typed Auth instance with no cast', () => {
    expectTypeOf<NarrowedAuth>().toExtend<Parameters<typeof getSessionFromAuth>[0]>()
  })

  it('return type stays Promise<Session | null>, unchanged by the widened/narrowed instance', () => {
    expectTypeOf(getSessionFromAuth).returns.toEqualTypeOf<Promise<Session | null>>()
  })
})

describe('getSessionFromAuth omits a field resolved to undefined (#1397)', () => {
  const authWith = (user: Record<string, unknown>) => ({
    api: { getSession: async () => ({ user }) },
  })

  it('drops the field rather than handing getContext a key set to undefined', async () => {
    const session = await getSessionFromAuth(
      authWith({ id: 'user-1', role: undefined }),
      ['userId', 'role'],
      new Headers(),
    )

    expect(session).not.toBeNull()
    expect(Object.prototype.hasOwnProperty.call(session, 'role')).toBe(false)
    expect(session).toStrictEqual({ userId: 'user-1' })
  })

  it('still projects the field when it resolves to a real value', async () => {
    const session = await getSessionFromAuth(
      authWith({ id: 'user-1', role: 'admin' }),
      ['userId', 'role'],
      new Headers(),
    )

    expect(session).toEqual({ userId: 'user-1', role: 'admin' })
  })
})

describe('getSessionFromAuth never projects the reserved actor key', () => {
  it('refuses a sessionFields entry named actor before resolving anything', async () => {
    let asked = false
    const auth = {
      api: {
        getSession: async () => {
          asked = true
          return {
            user: { id: 'user-1', actor: { kind: 'human', userId: 'someone-else', via: 'web' } },
            session: {},
          }
        },
      },
    }

    await expect(getSessionFromAuth(auth, ['userId', 'actor'], new Headers())).rejects.toThrow(
      /"actor" is reserved/,
    )
    expect(asked).toBe(false)
  })
})
