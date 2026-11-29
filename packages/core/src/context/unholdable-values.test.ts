import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { decimal, integer, json, relationship, text, timestamp } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'
import type { OpenSaasConfig } from '../config/types.js'

const BOOT = 120_000
const open = { query: () => true, create: () => true, update: () => true, delete: () => true }

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Owner: { fields: { name: text() }, access: { operation: open } },
    Item: {
      fields: {
        strict: text({ db: { isNullable: false } }),
        owner: relationship({ ref: 'Owner', db: { isNullable: false } }),
        data: json(),
        price: decimal({ precision: 38, scale: 10 }),
        small: decimal({ precision: 6, scale: 2 }),
        at: timestamp(),
      },
      access: { operation: open },
    },
    Counter: {
      fields: { n: integer() },
      db: { idField: 'int autoincrement' },
      access: { operation: open },
    },
  },
}

describe('values a column cannot hold (#2367)', () => {
  let harness: TestContext
  beforeAll(async () => {
    harness = await createTestContext(config, null)
  }, BOOT)
  afterAll(async () => {
    await harness?.close()
  })

  const owner = async (): Promise<string> => {
    const row = await harness.context.db.Owner.create({ data: { name: 'o' } })
    if (row === null) throw new Error('setup')
    return String(row.id)
  }

  test('required foreign key omitted or null on create is a ValidationError', async () => {
    const { db } = harness.context
    await expect(db.Item.create({ data: { strict: 'a' } })).rejects.toThrow(/owner/)
    await expect(db.Item.create({ data: { strict: 'a', owner: null } })).rejects.toThrow(/owner/)
  })

  test('required foreign key set to null on update is a ValidationError', async () => {
    const { db } = harness.context
    const row = await db.Item.create({
      data: { strict: 'a', owner: { connect: { id: await owner() } } },
    })
    if (row === null) throw new Error('setup')
    await expect(db.Item.update({ where: { id: row.id }, data: { owner: null } })).rejects.toThrow(
      /owner/,
    )
  })

  test('non-null text omitted on create is a ValidationError', async () => {
    const { db } = harness.context
    await expect(
      db.Item.create({ data: { owner: { connect: { id: await owner() } } } }),
    ).rejects.toThrow(/strict/i)
  })

  test.each(['1abc', 1.5, 2 ** 31, NaN])('int id %s matches nothing', async (bad) => {
    const { db } = harness.context
    const row = await db.Counter.create({ data: { n: 1 } })
    if (row === null) throw new Error('setup')
    expect(await db.Counter.where({ id: { equals: bad as never } }).all()).toEqual([])
    expect(await db.Counter.update({ where: { id: bad as never }, data: { n: 2 } })).toBeNull()
    expect(await db.Counter.delete({ where: { id: bad as never } })).toBeNull()
  })

  test('a uuid list gives the same for a malformed id, including connect', async () => {
    const { db } = harness.context
    expect(await db.Owner.where({ id: { equals: 'not-a-uuid' } }).all()).toEqual([])
    expect(await db.Owner.update({ where: { id: 'not-a-uuid' }, data: { name: 'x' } })).toBeNull()
    expect(
      await db.Item.create({ data: { strict: 'a', owner: { connect: { id: 'not-a-uuid' } } } }),
    ).toBeNull()
  })

  test('deep json, lone surrogates, rounding decimals are refused', async () => {
    const { db } = harness.context
    const base = { strict: 'a', owner: { connect: { id: await owner() } } }
    let deep: unknown = 1
    for (let i = 0; i < 5000; i++) deep = [deep]
    await expect(db.Item.create({ data: { ...base, data: deep as never } })).rejects.toThrow(
      /data/i,
    )
    await expect(db.Item.create({ data: { ...base, data: { k: '\ud800' } } })).rejects.toThrow(
      /data/i,
    )
    await expect(db.Item.create({ data: { ...base, strict: 'a\ud800' } })).rejects.toThrow(
      /strict/i,
    )
    await expect(db.Item.create({ data: { ...base, small: '1.005' } })).rejects.toThrow(/small/i)
  })

  test('1e21 round-trips in a wide decimal; offset timestamps are stored as that instant', async () => {
    const { db } = harness.context
    const row = await db.Item.create({
      data: {
        strict: 'a',
        owner: { connect: { id: await owner() } },
        price: 1e21,
        at: '2024-01-01T10:00:00+10:00',
      },
    })
    if (row === null) throw new Error('setup')
    expect(String(row.price)).toMatch(/^1000000000000000000000(\.0+)?$/)
    expect(new Date(row.at as never).toISOString()).toBe('2024-01-01T00:00:00.000Z')
  })
})
