import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { IdFieldStrategy, OpenSaasConfig } from '../config/types.js'
import { parseListId } from '../contract/id-boundary.js'
import { text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { withOrigin } from '../origin.js'

const strategies: Array<[string, IdFieldStrategy, RegExp]> = [
  ['Uuid', 'uuid7', /^.{14}7/],
  ['Cuid', 'cuid', /^[a-z][a-z0-9]{23}$/],
  ['Cuid2', 'cuid2', /^[a-z][a-z0-9]{23}$/],
]

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: Object.fromEntries(
    strategies.map(([listKey, idField]) => [
      listKey,
      {
        fields: { name: text() },
        access: { operation: { query: () => true, create: () => true } },
        db: { idField, idDatabaseDefault: true },
      },
    ]),
  ),
}

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase(config)
}, 120_000)

afterAll(async () => {
  await database?.close()
})

describe('db.idDatabaseDefault', () => {
  test.each(strategies)(
    'a %s row inserted without an id gets one the stack accepts',
    async (listKey) => {
      const context = database.context(null)
      const insert = `insert into "${listKey}" ("name") values ('outside one'), ('outside two')`
      const plan = database.client.raw
        .sql(Object.assign([insert], { raw: [insert] }))
        .affectedCount()
        .build()
      await withOrigin('unsafe', () => database.client.runtime().execute(plan))
      const rows = await context.db[listKey].where({ name: { contains: 'outside' } }).all()
      expect(new Set(rows.map((row) => row.id)).size).toBe(2)
      for (const row of rows) expect(parseListId(config, listKey, row.id).ok).toBe(true)
    },
  )

  test.each(strategies)('a %s row the stack creates keeps the stack id', async (listKey, _, id) => {
    const row = await database.context(null).db[listKey].create({ data: { name: 'inside' } })
    expect(row?.id).toMatch(id)
  })
})
