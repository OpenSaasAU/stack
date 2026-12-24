import { afterAll, beforeAll, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import {
  bigInt,
  calendarDay,
  checkbox,
  decimal,
  integer,
  relationship,
  select,
  text,
  timestamp,
} from '../fields/index.js'
import { jsonSafeClone } from '../lib/json-safe-clone.js'
import { createTestContext, type TestContext } from '../testing/context.js'

const BOOT = 120_000

const cells: Record<string, { stored: unknown; next: unknown }> = {
  label: { stored: 'é "quoted"\n', next: 'x' },
  count: { stored: 7, next: 8 },
  price: { stored: '10.50', next: '11.00' },
  big: { stored: 9007199254740993n, next: 5n },
  done: { stored: true, next: false },
  at: { stored: '2026-03-04T05:06:07.120Z', next: '2026-03-05T00:00:00.000Z' },
  wall: { stored: '2026-03-04T05:06:07.120Z', next: '2026-03-05T00:00:00.000Z' },
  day: { stored: '2026-03-04', next: '2026-03-05' },
  stage: { stored: 'a', next: 'b' },
}

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Order: {
      fields: { name: text(), lines: relationship({ ref: 'Line.order', many: true }) },
      access: { operation: OPEN },
    },
    Line: {
      fields: {
        label: text(),
        count: integer(),
        price: decimal(),
        big: bigInt(),
        done: checkbox(),
        at: timestamp(),
        wall: timestamp({ db: { nativeType: 'Timestamp' } }),
        day: calendarDay(),
        stage: select({
          options: [
            { label: 'A', value: 'a' },
            { label: 'B', value: 'b' },
          ],
        }),
        order: relationship({ ref: 'Order.lines' }),
      },
      access: { operation: OPEN },
    },
  },
}

let harness: TestContext

beforeAll(async () => {
  harness = await createTestContext(config, { userId: 'u1' })
}, BOOT)

afterAll(async () => {
  await harness?.close()
})

async function lineShownInATable(data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { db } = harness.context
  const order = await db.Order.create({ data: { name: 'Order' } })
  if (order === null) throw new Error('order not created')
  await db.Line.create({ data: { ...data, order: { connect: { id: order.id } } } })
  const shown = await db.Order.where({ id: { equals: String(order.id) } })
    .include('lines')
    .first()
  const lines = shown?.lines
  if (!Array.isArray(lines)) throw new Error('lines not read')
  return jsonSafeClone(lines)[0]
}

function editCell(row: Record<string, unknown>, field: string, value: unknown): Promise<unknown> {
  return harness.context.serverAction({
    listKey: 'Line',
    action: 'updateRelated',
    id: String(row.id),
    field,
    value,
    opened: row[field],
  })
}

test.each(Object.keys(cells))(
  'an unchanged %s cell is not taken for a changed one',
  async (name) => {
    const { stored, next } = cells[name]
    const row = await lineShownInATable({ [name]: stored })

    expect(row[name]).not.toBeNull()
    expect(await editCell(row, name, next)).toMatchObject({ updated: true })
  },
)

const clearable = Object.keys(cells).filter((name) => name !== 'done')

test.each(clearable)('an unchanged empty %s cell is not either', async (name) => {
  const row = await lineShownInATable({ [name]: null })

  expect(await editCell(row, name, cells[name].next)).toMatchObject({ updated: true })
})

test.each(Object.keys(cells))('the saved %s is what the next edit opens with', async (name) => {
  const { stored, next } = cells[name]
  const row = await lineShownInATable({ [name]: stored })
  const first = await editCell(row, name, next)
  if (typeof first !== 'object' || first === null || !('saved' in first)) {
    throw new Error(`Expected a saved value, got ${JSON.stringify(first)}`)
  }

  expect(await editCell({ ...row, ...Object(first.saved) }, name, stored)).toMatchObject({
    updated: true,
  })
})
