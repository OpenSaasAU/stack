import { jwt } from 'better-auth/plugins'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { config as defineConfig } from '@opensaas/stack-core'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import { authPlugin } from '../src/config/plugin.js'
import { createAuth } from '../src/server/index.js'

const BOOT = 120_000
const HALF_AN_HOUR_IN_SHARED_CACHES_ONLY = 'public, max-age=0, s-maxage=1800'

const open: TestDatabase[] = []

async function bootAuth(jwtPlugin: ReturnType<typeof jwt>) {
  const built = await defineConfig({
    plugins: [authPlugin({ emailAndPassword: { enabled: true }, betterAuthPlugins: [jwtPlugin] })],
    db: { provider: 'postgresql' },
    lists: {},
  })
  const database = await createTestDatabase(built)
  open.push(database)
  const auth = createAuth(built, database.context())
  return (path: string) => auth.handler(new Request(`http://localhost:3000/api/auth${path}`))
}

beforeAll(() => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'public-key-cache-test-secret-0000000000')
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000')
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await Promise.all(open.map((database) => database.close()))
})

describe('caching the public keys that verify sign-in tokens', () => {
  it(
    'lets a shared cache keep the keys for half an hour',
    async () => {
      const get = await bootAuth(jwt())
      const response = await get('/jwks')

      expect(response.status).toBe(200)
      expect((await response.json()).keys).toHaveLength(1)
      expect(response.headers.get('cache-control')).toBe(HALF_AN_HOUR_IN_SHARED_CACHES_ONLY)
      expect(response.headers.get('set-cookie')).toBeNull()
    },
    BOOT,
  )

  it(
    'never caches the keys of an app that rotates them, whose new key signs at once',
    async () => {
      const get = await bootAuth(jwt({ jwks: { rotationInterval: 60 * 60 * 24 * 30 } }))
      const response = await get('/jwks')

      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBeNull()
    },
    BOOT,
  )

  it(
    'caches the keys at the path the app serves them from',
    async () => {
      const get = await bootAuth(jwt({ jwks: { jwksPath: '/.well-known/jwks.json' } }))
      const response = await get('/.well-known/jwks.json')

      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe(HALF_AN_HOUR_IN_SHARED_CACHES_ONLY)
    },
    BOOT,
  )

  it(
    'never caches an error in place of the keys',
    async () => {
      const get = await bootAuth(
        jwt({
          jwks: {
            remoteUrl: 'https://keys.example.com/jwks',
            keyPairConfig: { alg: 'ES256' },
          },
        }),
      )
      const response = await get('/jwks')

      expect(response.status).toBe(404)
      expect(response.headers.get('cache-control') ?? '').not.toContain('s-maxage')
    },
    BOOT,
  )

  it(
    'leaves every other auth answer uncached',
    async () => {
      const get = await bootAuth(jwt())
      const response = await get('/get-session')

      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control') ?? '').not.toContain('s-maxage')
    },
    BOOT,
  )
})
