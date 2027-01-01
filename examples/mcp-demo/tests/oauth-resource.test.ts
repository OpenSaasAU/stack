import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { createOAuthProtectedResourceHandler } from '@opensaas/stack-auth/mcp'
import { createAuth } from '@opensaas/stack-auth/server'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import config from '../opensaas.config.js'
import type { Context } from '../.opensaas/types.js'

let harness: TestContext<Context>

beforeAll(async () => {
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000')
  vi.stubEnv('BETTER_AUTH_SECRET', 'x'.repeat(40))
  harness = await createTestContext<Context>(await config, null)
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await harness?.close()
})

it('issues tokens for the address its MCP endpoint is served at', async () => {
  const { mcp } = await config
  const auth = createAuth(config, harness.context)
  const handler = createOAuthProtectedResourceHandler(auth)

  const response = await handler(
    new Request(`http://localhost:3000/.well-known/oauth-protected-resource${mcp?.basePath}`),
  )

  expect(response.status).toBe(200)
  const { resource } = await response.json()
  expect(new URL(resource).pathname).toBe(mcp?.basePath)
})
