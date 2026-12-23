import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { checkbox, text, timestamp } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'

const BOOT = 120_000
const open = { query: () => true, create: () => true, update: () => true, delete: () => true }

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    AutoStamped: {
      fields: { name: text() },
      db: { timestamps: true },
      access: { operation: open },
    },
    Declared: {
      fields: { name: text(), placedAt: timestamp({ defaultValue: { kind: 'now' } }) },
      access: { operation: open },
    },
    Answer: {
      fields: { name: text(), agreed: checkbox({ db: { isNullable: true } }) },
      access: { operation: open },
    },
  },
}

describe('defaults the database and the write pipeline fill', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(config, { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  test.each([
    ['AutoStamped', 'createdAt'],
    ['Declared', 'placedAt'],
  ])(
    'rows of %s created in one transaction get increasing %s values',
    async (listName, column) => {
      await harness.context.transaction(async (tx) => {
        for (const name of ['first', 'second', 'third']) {
          await tx.db[listName].create({ data: { name } })
        }
      })
      const rows = await harness.context.db[listName].orderBy({ [column]: 'asc' }).all()
      expect(rows.map((row) => row.name)).toEqual(['first', 'second', 'third'])
      expect(new Set(rows.map((row) => String(row[column]))).size).toBe(3)
    },
    BOOT,
  )

  test(
    'an unanswered nullable checkbox is stored as null',
    async () => {
      const row = await harness.context.db.Answer.create({ data: { name: 'a' } })
      expect(row).toMatchObject({ agreed: null })
    },
    BOOT,
  )
})
