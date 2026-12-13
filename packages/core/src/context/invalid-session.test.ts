import { describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { OrmClient } from '../access/types.js'
import { text } from '../fields/index.js'
import { createTestContext } from '../testing/context.js'
import { getContext, InvalidSessionError } from './index.js'

function schemaConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    lists: {
      Post: {
        fields: { title: text() },
        access: {
          operation: {
            query: ({ session }) => session !== null,
            create: () => true,
            update: () => true,
            delete: () => true,
          },
        },
      },
    },
  }
}

describe('a session holding an undefined-valued key', () => {
  test('the low-level getContext refuses it rather than treating it as signed in', () => {
    const ormHandle: OrmClient = {}

    expect(() => getContext(schemaConfig(), ormHandle, { userId: undefined })).toThrow(
      InvalidSessionError,
    )
  })

  test('the error names the offending key', () => {
    const ormHandle: OrmClient = {}

    try {
      getContext(schemaConfig(), ormHandle, { userId: undefined, role: undefined })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidSessionError)
      expect((error as InvalidSessionError).keys).toEqual(['userId', 'role'])
    }
  })

  test('withSession refuses the same shape', () => {
    const ormHandle: OrmClient = {}
    const context = getContext(schemaConfig(), ormHandle, { userId: 'ada' })

    expect(() => context.withSession({ userId: undefined })).toThrow(InvalidSessionError)
  })

  test('createTestContext refuses the same shape', async () => {
    await expect(createTestContext(schemaConfig(), { userId: undefined })).rejects.toThrow(
      InvalidSessionError,
    )
  }, 120_000)

  test('null, and a session with no undefined keys, are unaffected', () => {
    const ormHandle: OrmClient = {}

    expect(getContext(schemaConfig(), ormHandle, null).session).toBeNull()
    expect(getContext(schemaConfig(), ormHandle, { userId: 'ada' }).session).toEqual({
      userId: 'ada',
    })
  })
})
