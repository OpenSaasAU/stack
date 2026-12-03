import { describe, expect, test } from 'vitest'
import { config as defineConfig } from '@opensaas/stack-core'
import { createTestDatabase } from '@opensaas/stack-core/testing'
import { authPlugin } from '../src/config/plugin.js'
import { assertNoUnsupportedPassthroughKeys, buildBetterAuthOptions } from '../src/server/index.js'

describe('refused passthrough keys', () => {
  test('advanced.database.generateId as a custom function throws at config time', () => {
    expect(() =>
      assertNoUnsupportedPassthroughKeys({ advanced: { database: { generateId: () => 'nope' } } }),
    ).toThrow(/advanced\.database\.generateId` does not support/)
  })

  test("advanced.database.generateId: 'serial' throws at config time", () => {
    expect(() =>
      assertNoUnsupportedPassthroughKeys({ advanced: { database: { generateId: 'serial' } } }),
    ).toThrow(/advanced\.database\.generateId` does not support/)
  })

  test('advanced.database.joins throws at config time', () => {
    expect(() =>
      assertNoUnsupportedPassthroughKeys({ advanced: { database: { joins: true } } }),
    ).toThrow(/advanced\.database\.joins` is not supported/)
  })

  test('database stays refused', () => {
    expect(() => assertNoUnsupportedPassthroughKeys({ database: { dialect: 'unused' } })).toThrow(
      /`betterAuthOptions\.database` is not supported/,
    )
  })

  test('an unrelated advanced.database key is not refused', () => {
    expect(() =>
      assertNoUnsupportedPassthroughKeys({ advanced: { database: { defaultFindManyLimit: 25 } } }),
    ).not.toThrow()
  })
})

describe('accepted advanced.database.generateId values', () => {
  test.each([
    ['false', false as const],
    ["'uuid'", 'uuid' as const],
    ['undefined', undefined],
  ])('generateId: %s is not refused', (_label, generateId) => {
    expect(() =>
      assertNoUnsupportedPassthroughKeys({ advanced: { database: { generateId } } }),
    ).not.toThrow()
  })
})

describe('buildBetterAuthOptions', () => {
  test('applies the passthrough guard before building', async () => {
    const resolved = await defineConfig({
      plugins: [
        authPlugin({
          emailAndPassword: { enabled: true },
          betterAuthOptions: { database: { dialect: 'unused' } },
        }),
      ],
      db: { provider: 'postgresql' },
      lists: {},
    })
    const database = await createTestDatabase(resolved)
    try {
      await expect(buildBetterAuthOptions(resolved, database.context())).rejects.toThrow(
        /`betterAuthOptions\.database` is not supported/,
      )
    } finally {
      await database.close()
    }
  }, 120_000)
})
