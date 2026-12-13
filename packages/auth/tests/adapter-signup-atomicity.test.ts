import { afterAll, beforeAll, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { betterAuth } from 'better-auth'
import { config as defineConfig } from '@opensaas/stack-core'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { authPlugin } from '../src/config/plugin.js'
import { getAuthListRegistry } from '../src/lists/index.js'
import { opensaasAuthAdapter } from '../src/adapter/index.js'
import type { NormalizedAuthConfig } from '../src/config/types.js'

const BOOT = 120_000

let database: TestDatabase
let auth: ReturnType<typeof buildAuth>
let opensaasConfig: OpenSaasConfig
let registry: Record<string, string>

function tableOf(model: string): { schema: string; table: string } {
  const listKey = registry[model]
  if (listKey === undefined) throw new Error(`no derived list for better-auth model "${model}"`)
  const listDb = opensaasConfig.lists[listKey]?.db
  return { schema: listDb?.schema ?? 'public', table: listDb?.map ?? listKey }
}

async function onDatabase<T>(body: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: database.url })
  await client.connect()
  try {
    return await body(client)
  } finally {
    await client.end()
  }
}

async function rowCount(model: string): Promise<number> {
  const { schema, table } = tableOf(model)
  return await onDatabase(async (client) => {
    const result = await client.query<{ n: string }>(
      `select count(*) as n from "${schema}"."${table}"`,
    )
    return Number(result.rows[0]?.n ?? '0')
  })
}

type TestContext = ReturnType<TestDatabase['context']>

function buildAuth(context: TestContext) {
  return betterAuth({
    baseURL: 'http://localhost:3000',
    secret: 'sign-up-atomicity-test-secret',
    emailAndPassword: { enabled: true },
    database: opensaasAuthAdapter({
      config: opensaasConfig,
      unsafe: context.unsafe,
      registry,
      transaction: (body) => context.transaction((tx) => body(tx.unsafe)),
    }),
  })
}

beforeAll(async () => {
  opensaasConfig = await defineConfig({
    plugins: [authPlugin({ emailAndPassword: { enabled: true } })],
    db: { provider: 'postgresql' },
    lists: {},
  })
  database = await createTestDatabase(opensaasConfig)
  const normalized = opensaasConfig._pluginData?.auth as NormalizedAuthConfig
  registry = getAuthListRegistry(normalized.models, normalized.betterAuthPlugins)

  const account = tableOf('account')
  await onDatabase(async (client) => {
    await client.query(
      `alter table "${account.schema}"."${account.table}" add constraint account_write_refused check (false)`,
    )
  })

  auth = buildAuth(database.context())
}, BOOT)

afterAll(async () => {
  await database?.close()
})

test('a failing account write during sign-up leaves no user row', async () => {
  await expect(
    auth.api.signUpEmail({
      body: {
        email: `atomicity-${randomUUID()}@example.com`,
        password: randomUUID(),
        name: 'Atomicity',
      },
    }),
  ).rejects.toThrow()

  expect(await rowCount('account')).toBe(0)
  expect(await rowCount('user')).toBe(0)
  expect(await rowCount('session')).toBe(0)
})
