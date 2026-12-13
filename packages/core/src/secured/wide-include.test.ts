import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000

function wideConfig(columns: number): OpenSaasConfig {
  const fields: Record<string, ReturnType<typeof text>> = {}
  for (let index = 0; index < columns; index++) fields[`f${index}`] = text()
  return {
    db: { provider: 'postgresql' },
    lists: {
      O: {
        fields: { name: text(), ws: relationship({ ref: 'W.o', many: true }) },
        access: { operation: { query: () => true, create: () => true } },
      },
      W: {
        fields: { ...fields, o: relationship({ ref: 'O.ws' }) },
        access: { operation: { query: () => true, create: () => true } },
      },
    },
  }
}

describe.each([48, 49, 120])('include of a list with %i declared columns', (columns) => {
  let database: TestDatabase
  beforeAll(async () => {
    database = await createTestDatabase(wideConfig(columns))
  }, BOOT)
  afterAll(async () => {
    await database?.close()
  })

  test(
    'returns the related rows',
    async () => {
      const context = database.context({})
      const owner = await context.db.O.create({ data: { name: 'o' } })
      if (owner === null) throw new Error('denied')
      await context.db.W.create({ data: { f0: 'x', o: { connect: { id: owner.id } } } })
      const rows = await context.db.O.include('ws').all()
      expect(rows).toMatchObject([{ ws: [{ f0: 'x' }] }])
    },
    BOOT,
  )
})
