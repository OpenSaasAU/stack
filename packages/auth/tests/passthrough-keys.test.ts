import { describe, expect, test } from 'vitest'
import { assertNoUnsupportedPassthroughKeys } from '../src/server/index.js'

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

  test('an unrelated advanced.database key passes through', () => {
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
  ])('generateId: %s passes through', (_label, generateId) => {
    expect(() =>
      assertNoUnsupportedPassthroughKeys({ advanced: { database: { generateId } } }),
    ).not.toThrow()
  })
})
