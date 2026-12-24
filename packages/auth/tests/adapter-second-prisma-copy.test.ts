import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { config as defineConfig } from '@opensaas/stack-core'
import { createTestDatabase } from '@opensaas/stack-core/testing'
import type { TestDatabase } from '@opensaas/stack-core/testing'
import type { BetterAuthOptions } from 'better-auth'
import type { DBAdapter, Where } from 'better-auth/adapters'
import { authPlugin } from '../src/config/plugin.js'
import { getAuthListRegistry } from '../src/lists/index.js'
import type { NormalizedAuthConfig } from '../src/config/types.js'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const scratch = fs.mkdtempSync(path.join(packageRoot, 'tests', 'tmp-second-prisma-'))

type WhereOperator = Where['operator']
type AdapterModule = typeof import('../src/adapter/index.js')

async function adapterWithItsOwnPrismaCopy(): Promise<AdapterModule> {
  const outfile = path.join(scratch, 'adapter.mjs')
  await build({
    entryPoints: [path.join(packageRoot, 'src', 'adapter', 'index.ts')],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['better-auth', 'better-auth/*', '@opensaas/*'],
  })
  return await import(pathToFileURL(outfile).href)
}

let database: TestDatabase
let adapter: DBAdapter<BetterAuthOptions>

beforeAll(async () => {
  const config = await defineConfig({
    plugins: [
      authPlugin({
        emailAndPassword: { enabled: true },
        rateLimit: { enabled: true, storage: 'database' },
      }),
    ],
    db: { provider: 'postgresql' },
    lists: {},
  })
  database = await createTestDatabase(config)
  const { models, betterAuthPlugins } = config._pluginData?.auth as NormalizedAuthConfig
  const context = database.context()
  const { opensaasAuthAdapter } = await adapterWithItsOwnPrismaCopy()
  adapter = opensaasAuthAdapter({
    config,
    unsafe: context.unsafe,
    registry: getAuthListRegistry(models, betterAuthPlugins),
    transaction: (body) => context.transaction((tx) => body(tx.unsafe)),
  })({ rateLimit: { storage: 'database' } })
})

beforeEach(async () => {
  await database.truncate()
})

afterAll(async () => {
  await database?.close()
  fs.rmSync(scratch, { recursive: true, force: true })
})

describe('an adapter bundled with its own Prisma copy, over a client another copy built', () => {
  test('counts a second request against the rate limit', async () => {
    await adapter.create({ model: 'rateLimit', data: { key: 'ip:1', count: 1, lastRequest: 10 } })

    const counted = await adapter.incrementOne<{ count: number; lastRequest: number }>({
      model: 'rateLimit',
      where: [{ field: 'key', value: 'ip:1' }],
      increment: { count: 1 },
      set: { lastRequest: 1766563200000 },
    })

    expect(counted).toMatchObject({ count: 2, lastRequest: 1766563200000 })
  })

  const guards: readonly {
    operator: WhereOperator
    value: string | string[]
    mode?: 'insensitive'
  }[] = [
    { operator: 'contains', value: 'p:1' },
    { operator: 'starts_with', value: 'ip:' },
    { operator: 'ends_with', value: ':1' },
    { operator: 'ne', value: 'OTHER', mode: 'insensitive' },
    { operator: 'not_in', value: ['OTHER', 'IP:3'], mode: 'insensitive' },
  ]

  test.each(guards)('guards an increment with $operator', async (guard) => {
    for (const key of ['ip:1', 'other']) {
      await adapter.create({ model: 'rateLimit', data: { key, count: 1, lastRequest: 10 } })
    }

    const counted = await adapter.incrementOne<{ key: string; count: number }>({
      model: 'rateLimit',
      where: [
        { field: 'count', value: 1 },
        { field: 'key', ...guard },
      ],
      increment: { count: 1 },
    })

    expect(counted).toMatchObject({ key: 'ip:1', count: 2 })
  })

  test('filters rows with alternatives and negations', async () => {
    for (const name of ['Ada', 'Grace', 'Linus']) {
      await adapter.create({ model: 'user', data: { email: `${name}@example.com`, name } })
    }

    const either = await adapter.findMany<{ name: string }>({
      model: 'user',
      where: [
        { field: 'name', value: 'Ada', connector: 'OR' },
        { field: 'name', value: 'Grace', connector: 'OR' },
      ],
      sortBy: { field: 'name', direction: 'asc' },
    })
    const neither = await adapter.findMany<{ name: string }>({
      model: 'user',
      where: [{ field: 'name', operator: 'not_in', value: ['ADA', 'GRACE'], mode: 'insensitive' }],
    })

    expect(either.map(({ name }) => name)).toEqual(['Ada', 'Grace'])
    expect(neither.map(({ name }) => name)).toEqual(['Linus'])
  })

  test('updates and deletes every row when no filter is given', async () => {
    for (const key of ['ip:1', 'ip:2']) {
      await adapter.create({ model: 'rateLimit', data: { key, count: 1, lastRequest: 10 } })
    }

    expect(await adapter.updateMany({ model: 'rateLimit', where: [], update: { count: 5 } })).toBe(
      2,
    )
    expect(await adapter.deleteMany({ model: 'rateLimit', where: [] })).toBe(2)
  })
})
