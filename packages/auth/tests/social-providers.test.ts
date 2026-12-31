import { betterAuth } from 'better-auth'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { config as defineConfig } from '@opensaas/stack-core'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import { authPlugin } from '../src/config/plugin.js'
import type { SocialProvidersConfig } from '../src/config/types.js'
import { buildBetterAuthOptions } from '../src/server/index.js'

const BOOT = 120_000
const credentials = { clientId: 'id', clientSecret: 'secret' }

const configWith = (socialProviders: SocialProvidersConfig) =>
  defineConfig({
    plugins: [
      authPlugin({
        socialProviders,
        betterAuthOptions: {
          baseURL: 'http://localhost:3000',
          secret: 'social-providers-test-secret-0000000000',
        },
      }),
    ],
    db: { provider: 'postgresql' },
    lists: {},
  })

describe('socialProviders', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(await configWith({}))
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  async function optionsFor(socialProviders: SocialProvidersConfig) {
    return await buildBetterAuthOptions(configWith(socialProviders), database.context())
  }

  it("hands each provider's own options to better-auth", async () => {
    const getAccountFields = vi.fn(async () => ({}))
    const auth = betterAuth(
      await optionsFor({
        google: {
          ...credentials,
          enabled: true,
          prompt: 'select_account',
          scope: ['openid', 'calendar.readonly'],
          getAccountFields,
        },
      }),
    )
    const [google] = (await auth.$context).socialProviders

    expect(google.options).toEqual({
      ...credentials,
      prompt: 'select_account',
      scope: ['openid', 'calendar.readonly'],
      getAccountFields,
    })
  })

  it('takes a provider given as a function', async () => {
    const auth = betterAuth(await optionsFor({ github: async () => credentials }))

    const [github] = (await auth.$context).socialProviders
    expect(github.id).toBe('github')
    expect(github.options).toEqual(credentials)
  })

  it('leaves a provider that is not enabled out of the options altogether', async () => {
    const { socialProviders } = await optionsFor({
      google: { ...credentials, enabled: false },
      github: credentials,
    })

    expect(socialProviders).toEqual({ github: credentials })
  })

  it('leaves out a provider set to undefined because its credentials are missing', async () => {
    const { socialProviders } = await optionsFor({ google: undefined, github: credentials })

    expect(socialProviders).toEqual({ github: credentials })
  })

  it('refuses an option or a provider better-auth does not have', () => {
    const misspeltOption: SocialProvidersConfig = {
      // @ts-expect-error better-auth would ignore a misspelt option in silence
      google: { ...credentials, promt: 'consent' },
    }
    const misspeltProvider: SocialProvidersConfig = {
      // @ts-expect-error better-auth has no provider of this name
      gogle: credentials,
    }
    expect([misspeltOption, misspeltProvider]).toHaveLength(2)
  })
})
