import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { text, virtual } from '../fields/index.js'
import { currentOrigin } from '../origin.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000

const seen = new Map<string, string>()

function record(phase: string): void {
  seen.set(phase, currentOrigin() ?? 'unmarked')
}

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Note: {
      fields: {
        body: text({
          access: {
            read: ({ item }) => {
              record('field read rule')
              return item?.id !== undefined
            },
          },
        }),
        shout: virtual({
          type: 'string',
          needs: ['body'],
          hooks: {
            resolveOutput: () => {
              record('resolveOutput')
              return 'computed'
            },
          },
        }),
      },
      access: {
        operation: {
          query: () => {
            record('query rule')
            return true
          },
          create: () => {
            record('create rule')
            return true
          },
        },
      },
      hooks: {
        beforeTransaction: async () => record('beforeTransaction'),
        resolveInput: async ({ resolvedData }) => {
          record('resolveInput')
          return resolvedData
        },
        validate: async () => record('validate'),
        beforeOperation: async () => record('beforeOperation'),
        afterOperation: async () => record('afterOperation'),
        afterTransaction: async () => record('afterTransaction'),
      },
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

beforeEach(async () => {
  await database.truncate()
  seen.clear()
})

function unmarked(phases: readonly string[]): Record<string, string> {
  return Object.fromEntries(phases.map((phase) => [phase, 'unmarked']))
}

describe('application code never runs inside the engine origin', () => {
  test(
    'access rules and hooks of a write',
    async () => {
      await database.context({ userId: 'ada' }).db.Note.create({ data: { body: 'hello' } })

      expect(Object.fromEntries(seen)).toMatchObject(
        unmarked([
          'create rule',
          'beforeTransaction',
          'resolveInput',
          'validate',
          'beforeOperation',
          'afterOperation',
          'afterTransaction',
        ]),
      )
    },
    BOOT,
  )

  test(
    'access rules and computed fields of a read',
    async () => {
      const context = database.context({ userId: 'ada' })
      await context.db.Note.create({ data: { body: 'hello' } })
      seen.clear()

      await context.db.Note.all()

      expect(Object.fromEntries(seen)).toEqual(
        unmarked(['query rule', 'field read rule', 'resolveOutput']),
      )
    },
    BOOT,
  )
})
