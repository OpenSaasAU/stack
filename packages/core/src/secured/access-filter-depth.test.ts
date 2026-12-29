import { afterAll, beforeAll, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { ACCESS_FILTER_MAX_DEPTH, AccessFilterRecursionError } from './vocabulary.js'

const BOOT = 120_000

const LISTS = ACCESS_FILTER_MAX_DEPTH + 1

function chainedLists(): OpenSaasConfig['lists'] {
  const lists: OpenSaasConfig['lists'] = {
    [`Link${LISTS + 1}`]: {
      fields: { label: text() },
      access: { operation: { query: () => true } },
    },
  }
  for (let index = 1; index <= LISTS; index += 1) {
    lists[`Link${index}`] = {
      fields: { label: text(), next: relationship({ ref: `Link${index + 1}` }) },
      access: { operation: { query: () => ({ next: { some: { label: { equals: 'x' } } } }) } },
    }
  }
  return lists
}

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({
    db: { provider: 'postgresql' },
    lists: chainedLists(),
  })
}, BOOT)

afterAll(async () => {
  await database?.close()
})

test('an Access Filter that expands through too many lists refuses the read', async () => {
  await expect(database.context(null).db.Link1.all()).rejects.toThrow(AccessFilterRecursionError)
})

test('one that expands exactly to the limit is read', async () => {
  expect(await database.context(null).db.Link2.all()).toEqual([])
})
