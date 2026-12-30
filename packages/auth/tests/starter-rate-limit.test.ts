import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPluginData } from '@opensaas/stack-core'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import type { NormalizedAuthConfig } from '../src/config/types.js'

async function rateLimiterEnabled(env: Record<string, string>): Promise<boolean | undefined> {
  vi.resetModules()
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
  const file = new URL('../../../examples/starter-auth/opensaas.config.ts', import.meta.url)
  const loaded: { default: OpenSaasConfig | Promise<OpenSaasConfig> } = await import(file.href)
  return getPluginData<NormalizedAuthConfig>(await loaded.default, 'auth')?.rateLimit?.enabled
}

describe('DISABLE_RATE_LIMITING in the starter app', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('turns the limiter off in development', async () => {
    expect(
      await rateLimiterEnabled({ NODE_ENV: 'development', DISABLE_RATE_LIMITING: 'true' }),
    ).toBe(false)
  })

  it('is ignored in production', async () => {
    expect(
      await rateLimiterEnabled({ NODE_ENV: 'production', DISABLE_RATE_LIMITING: 'true' }),
    ).toBe(true)
  })
})
