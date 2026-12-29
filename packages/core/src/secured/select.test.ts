import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { Session } from '../access/types.js'
import type { FieldConfig } from '../config/types.js'
import { integer, json, relationship, text, virtual } from '../fields/index.js'
import { withOrigin } from '../origin.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { createPlanRecorder, type RecordedPlan } from '../testing/plans.js'
import { ValidationError } from '../hooks/index.js'

const BOOT = 120_000

let ada: Session = {}
let couponCodeRuns = 0

const shopConfig: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    User: {
      fields: {
        handle: text({ validation: { isRequired: true } }),
        orders: relationship({ ref: 'Order.buyer', many: true }),
        orderCount: virtual({
          type: 'string',
          needs: ['orders'],
          hooks: {
            resolveOutput: ({ item }) => String((item.orders as unknown[] | undefined)?.length),
          },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Order: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        note: text(),
        cardLast4: text({ access: { read: () => false } }),
        buyer: relationship({ ref: 'User.orders' }),
        lines: relationship({ ref: 'Line.order', many: true }),
        receipt: relationship({
          ref: 'Receipt',
          access: { read: ({ item }) => item?.note === 'leave at the door' },
        }),
        shout: virtual({
          type: 'string',
          needs: ['title'],
          hooks: { resolveOutput: ({ item }) => `${String(item.title)}!` },
        }),
        masked: virtual({
          type: 'string',
          needs: ['cardLast4'],
          hooks: { resolveOutput: ({ item }) => `••••${String(item.cardLast4)}` },
        }),
        total: virtual({
          type: 'number',
          needs: ['lines'],
          hooks: {
            resolveOutput: ({ item }) =>
              ((item.lines ?? []) as { price: number }[]).reduce(
                (sum, line) => sum + line.price,
                0,
              ),
          },
        }),
        keys: virtual({
          type: 'string',
          needs: ['note'],
          hooks: { resolveOutput: ({ item }) => Object.keys(item).sort().join(',') },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Profile: {
      fields: {
        avatar: multiColumn(),
        badge: virtual({
          type: 'string',
          needs: ['avatar'],
          hooks: {
            resolveOutput: ({ item }) => {
              const avatar = item.avatar as { filename?: string; filesize?: number } | undefined
              return `${String(avatar?.filename)} (${String(avatar?.filesize)})`
            },
          },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Receipt: {
      fields: { number: text({ validation: { isRequired: true } }) },
      access: { operation: { query: () => true } },
    },
    Line: {
      fields: {
        price: integer(),
        order: relationship({ ref: 'Order.lines' }),
        doubled: virtual({
          type: 'number',
          needs: ['price'],
          hooks: { resolveOutput: ({ item }) => Number(item.price) * 2 },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Ticket: {
      fields: {
        subject: text({ validation: { isRequired: true } }),
        open: text(),
        detail: text({ access: { read: ({ item }) => item?.open === 'yes' } }),
      },
      access: { operation: { query: () => true } },
    },
    Coupon: {
      fields: {
        code: text({
          hooks: {
            resolveOutput: () => {
              couponCodeRuns += 1
              return 'shown code'
            },
          },
        }),
        hint: virtual({
          type: 'string',
          needs: ['code'],
          hooks: { resolveOutput: ({ item }) => String(item.code).slice(0, 2) },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Vault: {
      fields: { code: text({ validation: { isRequired: true } }) },
    },
  },
}

function multiColumn(): FieldConfig {
  const field = json()
  const columns = ['avatar_filename', 'avatar_filesize']
  field.getContractField = () => ({
    kind: 'columns',
    columns: [
      { name: columns[0], type: { pack: 'pg', type: 'text' }, nullable: true },
      { name: columns[1], type: { pack: 'pg', type: 'int' }, nullable: true },
    ],
  })
  field.getColumnNames = () => columns
  field.assembleColumns = (_fieldName, row) => ({
    filename: row[columns[0]],
    filesize: row[columns[1]],
  })
  field.splitColumns = (_fieldName, value) => {
    const metadata = (value ?? null) as { filename?: string; filesize?: number } | null
    return { [columns[0]]: metadata?.filename ?? null, [columns[1]]: metadata?.filesize ?? null }
  }
  return field
}

const recorder = createPlanRecorder()
let database: TestDatabase

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function containsExactValue(value: unknown, needle: string): boolean {
  if (value === needle) return true
  if (Array.isArray(value)) return value.some((entry) => containsExactValue(entry, needle))
  if (isRecord(value))
    return Object.values(value).some((entry) => containsExactValue(entry, needle))
  return false
}

function collection(model: string): Record<string, unknown> {
  const namespace: unknown = Reflect.get(database.client.orm, 'public')
  if (!isRecord(namespace)) throw new Error('no public namespace')
  const found: unknown = Reflect.get(namespace, model)
  if (!isRecord(found)) throw new Error(`no collection "${model}"`)
  return found
}

function seed(model: string, row: object): Promise<Record<string, unknown>> {
  const target = collection(model)
  const create: unknown = target.create
  if (typeof create !== 'function') throw new Error(`collection "${model}" has no create`)
  return withOrigin('unsafe', async () => {
    const created: unknown = await create.call(target, row)
    if (!isRecord(created)) throw new Error('create returned no row')
    return created
  })
}

function projectedColumns(plan: RecordedPlan | undefined): string[] {
  const ast: unknown = plan?.ast
  if (!isRecord(ast)) return []
  const projection: unknown = ast.projection
  if (!Array.isArray(projection)) return []
  return projection
    .map((item) => (isRecord(item) && typeof item.alias === 'string' ? item.alias : ''))
    .filter((alias) => alias !== '')
    .sort()
}

async function seedShop(): Promise<void> {
  const user = await seed('User', { handle: 'ada' })
  ada = { userId: user.id }
  const receipt = await seed('Receipt', { number: 'R-1' })
  const order = await seed('Order', {
    title: 'a crate of punchcards',
    note: 'leave at the door',
    cardLast4: '4242',
    buyerId: user.id,
    receiptId: receipt.id,
  })
  await seed('Line', { price: 3, orderId: order.id })
  await seed('Line', { price: 4, orderId: order.id })
  await seed('Profile', { avatar_filename: 'ada.png', avatar_filesize: 12 })
  await seed('Ticket', { subject: 'open one', open: 'yes', detail: 'visible' })
  await seed('Coupon', { code: 'SAVE20' })
  await seed('Ticket', { subject: 'shut one', open: 'no', detail: 'hidden' })
}

beforeAll(async () => {
  database = await createTestDatabase(shopConfig, { middleware: [recorder.middleware] })
}, BOOT)

afterAll(async () => {
  await database?.close()
})

beforeEach(async () => {
  await database.truncate()
  await seedShop()
  recorder.clear()
})

describe('Projection', () => {
  test(
    'a read selecting only a computed field returns it, and the widened columns it was computed from are not in the result',
    async () => {
      const rows = await database.context(ada).db.Order.select('shout').all()

      expect(projectedColumns(recorder.plans[0])).toEqual(['createdAt', 'id', 'title', 'updatedAt'])
      expect(rows[0].shout).toBe('a crate of punchcards!')
      expect(rows[0]).not.toHaveProperty('title')
      expect(rows[0]).not.toHaveProperty('note')
    },
    BOOT,
  )

  test(
    'the assertion is falsifiable: the same read without a projection carries the columns',
    async () => {
      const rows = await database.context(ada).db.Order.all()

      expect(projectedColumns(recorder.plans[0])).toContain('note')
      expect(rows[0].title).toBe('a crate of punchcards')
    },
    BOOT,
  )

  test(
    'the result matches the selection exactly, whatever the caller names',
    async () => {
      const rows = await database.context(ada).db.Order.select('note').all()

      expect(rows[0].note).toBe('leave at the door')
      expect(rows[0]).not.toHaveProperty('shout')
      expect(rows[0]).not.toHaveProperty('title')
    },
    BOOT,
  )

  test(
    'select() replaces rather than accumulates',
    async () => {
      const rows = await database.context(ada).db.Order.select('title').select('note').all()

      expect(rows[0].note).toBe('leave at the door')
      expect(rows[0]).not.toHaveProperty('title')
    },
    BOOT,
  )

  test(
    'an include is not narrowed by select(): the two compose',
    async () => {
      const rows = await database.context(ada).db.Order.select('shout').include('buyer').all()

      expect(rows[0].shout).toBe('a crate of punchcards!')
      expect(rows[0].buyer).toMatchObject({ handle: 'ada' })
    },
    BOOT,
  )

  test(
    'the strip is recursive: a relation the widening added under a caller-named branch does not survive',
    async () => {
      const rows = await database.context(ada).db.Order.include('buyer').all()

      const buyer = rows[0].buyer
      expect(isRecord(buyer) && buyer.orderCount).toBe('1')
      expect(isRecord(buyer) && 'orders' in buyer).toBe(false)
    },
    BOOT,
  )

  test(
    'a refinement carries its own projection, and it is honoured exactly',
    async () => {
      const rows = await database
        .context(ada)
        .db.Order.select('title')
        .include('lines', (lines) => lines.select('doubled'))
        .all()

      const lines = rows[0].lines
      expect(Array.isArray(lines)).toBe(true)
      const [line] = lines as Record<string, unknown>[]
      expect(line.doubled).toBe(6)
      expect(line).not.toHaveProperty('price')
    },
    BOOT,
  )

  test(
    'a projection naming a key the list does not declare is refused',
    async () => {
      await expect(database.context(ada).db.Order.select('nonsense').all()).rejects.toThrow(
        ValidationError,
      )
    },
    BOOT,
  )

  test(
    'a projection naming a relation is refused, and the message names include()',
    async () => {
      await expect(database.context(ada).db.Order.select('lines').all()).rejects.toThrow(
        /include\("lines"\)/,
      )
    },
    BOOT,
  )

  test(
    'a projection naming the foreign-key scalar a to-one implies returns that column',
    async () => {
      const rows = await database.context(ada).db.Order.select('buyerId').all()

      expect(projectedColumns(recorder.plans[0])).toEqual([
        'buyerId',
        'createdAt',
        'id',
        'updatedAt',
      ])
      expect(rows[0].buyerId).toBe(ada.userId)
      expect(rows[0]).not.toHaveProperty('title')
    },
    BOOT,
  )

  test(
    'a column with its own hook, fetched only for a declaration, is absent and its hook does not run',
    async () => {
      couponCodeRuns = 0
      const [row] = await database.context(ada).db.Coupon.select('hint').all()

      expect(row.hint).toBe('SA')
      expect(row).not.toHaveProperty('code')
      expect(couponCodeRuns).toBe(0)
    },
    BOOT,
  )

  test(
    'a projection naming a raw part column of a multi-column field is refused rather than dropped',
    async () => {
      await expect(
        database.context(ada).db.Profile.select('avatar_filename').all(),
      ).rejects.toThrow(ValidationError)
    },
    BOOT,
  )
})

describe('limit', () => {
  test(
    'bounds all() and composes with the rest of the read',
    async () => {
      const context = database.context(ada)
      await seed('Order', { title: 'a second crate', buyerId: ada.userId })

      expect(await context.db.Order.limit(1).all()).toHaveLength(1)
      expect(await context.db.Order.all()).toHaveLength(2)

      expect(await context.db.Order.limit(1).limit(2).all()).toHaveLength(2)
    },
    BOOT,
  )
})

describe('Field Visibility', () => {
  test(
    'a read rule that has to see a row is answered against one: the query is not narrowed, the result still is',
    async () => {
      const rows = await database.context(ada).db.Ticket.select('detail').all()

      expect(projectedColumns(recorder.plans[0])).toContain('open')
      const details = rows.map((row) => row.detail)
      expect(details.filter((detail) => detail !== undefined)).toEqual(['visible'])
      expect(details).toHaveLength(2)
      for (const row of rows) expect(row).not.toHaveProperty('open')
    },
    BOOT,
  )

  test(
    "a relation's read rule is answered the same way whatever the caller selected",
    async () => {
      const context = database.context(ada)

      const [byTitle] = await context.db.Order.select('title').include('receipt').all()
      const [byNote] = await context.db.Order.select('note').include('receipt').all()

      expect(byTitle.receipt).toMatchObject({ number: 'R-1' })
      expect(byNote.receipt).toMatchObject({ number: 'R-1' })
      expect(byTitle).not.toHaveProperty('note')
    },
    BOOT,
  )

  test(
    'a read-denied column stays denied when the caller selects it',
    async () => {
      const rows = await database.context(ada).db.Order.select('cardLast4', 'note').all()

      expect(rows[0].note).toBe('leave at the door')
      expect(rows[0]).not.toHaveProperty('cardLast4')
    },
    BOOT,
  )
})

describe('Declared dependency set', () => {
  test(
    "a resolveOutput sees its declared columns and the list's system fields, and nothing the caller selected",
    async () => {
      const rows = await database.context(ada).db.Order.select('keys', 'title').all()

      expect(rows[0].keys).toBe('createdAt,id,note,updatedAt')
    },
    BOOT,
  )

  test(
    'the same hook sees the same item when the caller selects nothing at all',
    async () => {
      const rows = await database.context(ada).db.Order.all()

      expect(rows[0].keys).toBe('createdAt,id,note,updatedAt')
    },
    BOOT,
  )

  test(
    'a column with a read denial declared in needs reaches the hook and is absent from the result',
    async () => {
      const rows = await database.context(ada).db.Order.select('masked').all()

      expect(rows[0].masked).toBe('••••4242')
      expect(rows[0]).not.toHaveProperty('cardLast4')
      expect(containsExactValue(rows[0], '4242')).toBe(false)
    },
    BOOT,
  )

  test(
    "a declared dependency on a multi-column field projects the field's columns, not its key",
    async () => {
      const rows = await database.context(ada).db.Profile.select('badge').all()

      expect(projectedColumns(recorder.plans[0])).toEqual([
        'avatar_filename',
        'avatar_filesize',
        'createdAt',
        'id',
        'updatedAt',
      ])
      expect(rows[0].badge).toBe('ada.png (12)')
      expect(rows[0]).not.toHaveProperty('avatar')
    },
    BOOT,
  )

  test(
    'a relation-valued needs is folded into the widened read on the new terminals',
    async () => {
      const rows = await database.context(ada).db.Order.select('total').all()

      expect(rows[0].total).toBe(7)
      expect(rows[0]).not.toHaveProperty('lines')
    },
    BOOT,
  )

  test(
    'the widened read reaches the same rows the caller would have got by naming the relation',
    async () => {
      const context = database.context(ada)
      const [widened] = await context.db.Order.all()
      const [named] = await context.db.Order.include('lines').all()

      const sum = (named.lines as { price: number }[]).reduce(
        (running, line) => running + line.price,
        0,
      )
      expect(widened.total).toBe(sum)
      expect(widened.total).toBe(7)
    },
    BOOT,
  )

  test(
    'a computed field on a declared-only branch does not run',
    async () => {
      const rows = await database.context(ada).db.Order.select('total').all()
      expect(rows[0].total).toBe(7)

      const named = await database
        .context(ada)
        .db.Order.include('lines', (lines) => lines.orderBy({ price: 'asc' }))
        .all()
      const lines = named[0].lines as Record<string, unknown>[]
      expect(lines.map((line) => line.doubled)).toEqual([6, 8])
    },
    BOOT,
  )
})

describe('Bare read', () => {
  test(
    'a read that projects nothing anywhere asks for no projection at all',
    async () => {
      await database.context(ada).db.Ticket.all()

      const columns = projectedColumns(recorder.plans[0])
      expect(columns).toContain('detail')
      expect(columns).toContain('subject')
    },
    BOOT,
  )
})

describe('Silent failure', () => {
  test(
    'a denied read is denied before the projection can say anything about the list',
    async () => {
      const context = database.context(ada)

      expect(await context.db.Vault.select('code').all()).toEqual([])
      expect(await context.db.Vault.select('code').first()).toBeNull()
      expect(recorder.plans).toEqual([])
    },
    BOOT,
  )
})
