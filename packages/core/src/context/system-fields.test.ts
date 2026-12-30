import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { text, timestamp } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

function config(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    lists: {
      Declared: {
        fields: {
          name: text(),
          createdAt: text(),
          updatedAt: timestamp(),
          stamped: timestamp({ defaultValue: { kind: 'now' } }),
        },
        access: { operation: OPEN },
      },
      Hidden: {
        fields: { name: text(), createdAt: text({ access: { read: () => false } }) },
        access: { operation: OPEN },
      },
      Single: {
        isSingleton: true,
        fields: { name: text(), createdAt: timestamp({ defaultValue: { kind: 'now' } }) },
        access: { operation: OPEN },
      },
      Auto: {
        fields: { name: text() },
        db: { timestamps: true },
        access: { operation: OPEN },
      },
    },
  }
}

describe('system fields follow the contract, not the name', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(config(), { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  test('a declared createdAt/updatedAt stores what the caller writes', async () => {
    const date = new Date('2000-01-01T00:00:00Z')
    const row = await harness.context.db.Declared.create({
      data: { name: 'n', createdAt: 'hello', updatedAt: date },
    })
    expect(row?.createdAt).toBe('hello')
    expect(new Date(String(row?.updatedAt)).getTime()).toBe(date.getTime())
  })

  test('an update moves an automatic updatedAt, and an empty one does not', async () => {
    const created = await harness.context.db.Auto.create({ data: { name: 'before' } })
    const where = { id: String(created?.id) }
    const updatedAtOf = async () =>
      new Date(String((await harness.context.db.Auto.where(where).first())?.updatedAt)).getTime()
    const start = await updatedAtOf()
    await new Promise((resolve) => setTimeout(resolve, 5))

    await harness.context.db.Auto.update({ where, data: {} })
    expect(await updatedAtOf()).toBe(start)

    await harness.context.db.Auto.update({ where, data: { name: 'after' } })
    expect(await updatedAtOf()).toBeGreaterThan(start)
  })

  test('a Date is accepted in a timestamp write and a where filter', async () => {
    const date = new Date('2001-02-03T04:05:06.789Z')
    const row = await harness.context.db.Declared.create({
      data: { name: 'dated', updatedAt: date },
    })
    expect(new Date(String(row?.updatedAt)).getTime()).toBe(date.getTime())
    const found = await harness.context.db.Declared.where({
      updatedAt: { equals: date },
      name: { equals: 'dated' },
    }).all()
    expect(found).toHaveLength(1)
    const updated = await harness.context.db.Declared.update({
      where: { id: String(row?.id) },
      data: { updatedAt: new Date(0) },
    })
    expect(new Date(String(updated?.updatedAt)).getTime()).toBe(0)
  })

  test('a declared createdAt with read denied is stripped and not queryable', async () => {
    await harness.context.sudo().db.Hidden.create({ data: { name: 'n', createdAt: 'SSN-1' } })
    const rows = await harness.context.db.Hidden.all()
    expect(rows[0]).not.toHaveProperty('createdAt')
    await expect(
      harness.context.db.Hidden.where({ createdAt: { contains: 'SSN' } }).all(),
    ).rejects.toThrow()
  })

  test.each(['id', 'createdAt', 'updatedAt'])(
    'an auto list refuses %s in a payload',
    async (key) => {
      const data = { name: 'n', [key]: key === 'id' ? 'x' : new Date() }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const create = (ctx: typeof harness.context) => ctx.db.Auto.create({ data: data as any })
      await expect(create(harness.context)).rejects.toThrow(/system-managed/)
      await expect(create(harness.context.sudo())).rejects.toThrow(/system-managed/)
    },
  )

  test('an auto list still maintains and returns its timestamps', async () => {
    const row = await harness.context.db.Auto.create({ data: { name: 'n' } })
    expect(Number.isNaN(new Date(String(row?.createdAt)).getTime())).toBe(false)
  })

  test('a singleton declaring a now-default createdAt auto-creates', async () => {
    const row = await harness.context.db.Single.get?.()
    expect(row).not.toBeNull()
  })
})
