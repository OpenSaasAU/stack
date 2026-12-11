import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { text } from '../fields/index.js'
import { SingletonRowUnavailableError } from '../access/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Open: {
      isSingleton: true,
      fields: { name: text() },
      access: { operation: { query: () => true, create: () => true } },
    },
    Denied: {
      isSingleton: true,
      fields: { name: text() },
      access: { operation: { query: () => false, create: () => true } },
    },
    Manual: {
      isSingleton: { autoCreate: false },
      fields: { name: text() },
      access: { operation: { query: () => true, create: () => true } },
    },
  },
}

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase(config)
}, BOOT)

afterAll(async () => {
  await database?.close()
})

describe('singleton getOrThrow()', () => {
  test('returns the row where get() does', async () => {
    const context = database.context(null)
    expect(typeof context.db.Open.getOrThrow).toBe('function')
    const row = await context.db.Open.getOrThrow?.()
    expect(row?.id).toBeDefined()
  })

  test('throws the named error on a denied read while get() answers null', async () => {
    const context = database.context(null)
    expect(await context.db.Denied.get?.()).toBeNull()
    await expect(context.db.Denied.getOrThrow?.()).rejects.toBeInstanceOf(
      SingletonRowUnavailableError,
    )
  })

  test('throws with autoCreate: false and no row while get() answers null', async () => {
    const context = database.context(null)
    expect(await context.db.Manual.get?.()).toBeNull()
    await expect(context.db.Manual.getOrThrow?.()).rejects.toBeInstanceOf(
      SingletonRowUnavailableError,
    )
  })
})
