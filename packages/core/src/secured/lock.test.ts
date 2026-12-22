import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import pg from 'pg'
import type { SqlExecutionPlan } from '@prisma/orm-family-sql/relational-core'
import type { SqlMiddleware } from '@prisma/orm-postgres/family-runtime'
import type { OpenSaasConfig } from '../config/types.js'
import type { Session } from '../access/types.js'
import { integer, relationship, text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { ESCAPE_VARIABLES, readDatabaseEscape } from '../testing/escape.js'
import {
  createRowLockLane,
  ROW_LOCK_MAX_KEYS,
  RowLockKeyLimitExceededError,
  RowLockLaneUnavailableError,
  RowLockUnavailableError,
} from './lock.js'
import { getContext } from '../context/index.js'
import type { UnsafeCapableClient } from '../unsafe.js'
import { ormClientFor } from '../testing/context.js'

const BOOT = 120_000

const config: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    Slot: {
      fields: {
        name: text(),
        capacity: integer(),
        bookings: relationship({ ref: 'Booking.slot', many: true }),
      },
      access: { operation: { query: () => true, create: () => true, delete: () => true } },
    },
    Booking: {
      fields: { holder: text(), slot: relationship({ ref: 'Slot.bookings' }) },
      access: { operation: { query: () => true, create: () => true } },
    },
    Ticket: {
      db: { idField: 'cuid2' },
      fields: { label: text() },
      access: { operation: { query: () => true, create: () => true } },
    },
    Seat: {
      fields: { label: text() },
      access: {
        operation: {
          query: () => true,
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
    },
    Ledger: {
      fields: { note: text() },
      access: { operation: { query: () => true, create: () => true } },
      hooks: {
        beforeOperation: async ({ context }) => {
          try {
            const rows = await context.db.Slot.orderBy({ name: 'asc' }).forUpdate().all()
            lockedByHook = { keys: rows.map((row) => String(row.name)) }
          } catch (error) {
            lockedByHook = { error }
          }
        },
      },
    },
    Note: {
      fields: { owner: text(), body: text() },
      access: {
        operation: {
          query: ({ session }) => ({ owner: { equals: session?.userId ?? '' } }),
          create: () => true,
        },
      },
    },
  },
}

let lockedByHook: { keys: string[] } | { error: unknown } | null = null

interface Statement {
  readonly sql: string
  readonly params: readonly unknown[]
  readonly lane: string
}

function recordStatements(): { statements: Statement[]; middleware: SqlMiddleware } {
  const statements: Statement[] = []
  const capture = (plan: SqlExecutionPlan): void => {
    statements.push({ sql: plan.sql, params: [...plan.params], lane: plan.meta.lane })
  }
  return {
    statements,
    middleware: {
      name: 'opensaas-lock-statement-recorder',
      familyId: 'sql',
      beforeEncode: capture,
    },
  }
}

const recorder = recordStatements()

let database: TestDatabase

function rawStatements(): Statement[] {
  return recorder.statements.filter((statement) => statement.lane === 'raw')
}

const anonymous: Session | null = null

describe('forUpdate()', () => {
  beforeAll(async () => {
    database = await createTestDatabase(config, { middleware: [recorder.middleware] })
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    await database.truncate()
    recorder.statements.length = 0
  })

  describe('the statement the engine composes', () => {
    test('a uuid key renders a cast, and the clause is spelled as the ADR says', async () => {
      const context = database.context(anonymous)
      const slot = await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })
      expect(slot).not.toBeNull()
      recorder.statements.length = 0

      const locked = await context.transaction(async (tx) =>
        tx.db.Slot.where({ name: { equals: 'a' } })
          .forUpdate()
          .first(),
      )

      expect(locked?.id).toBe(slot?.id)
      expect(rawStatements()).toHaveLength(1)
      expect(rawStatements()[0].sql).toBe(
        'SELECT "id" FROM "public"."Slot" WHERE "id" IN ($1::uuid) ORDER BY "id" LIMIT $2 FOR UPDATE',
      )
      expect(rawStatements()[0].params).toEqual([slot?.id, 1])
    })

    test('a text key renders no cast', async () => {
      const context = database.context(anonymous)
      const ticket = await context.db.Ticket.create({ data: { label: 'stalls' } })
      recorder.statements.length = 0

      const locked = await context.transaction(async (tx) =>
        tx.db.Ticket.where({ label: { equals: 'stalls' } })
          .forUpdate()
          .first(),
      )

      expect(locked?.id).toBe(ticket?.id)
      expect(rawStatements()[0].sql).toBe(
        'SELECT "id" FROM "public"."Ticket" WHERE "id" IN ($1) ORDER BY "id" LIMIT $2 FOR UPDATE',
      )
      expect(rawStatements()[0].params).toEqual([ticket?.id, 1])
    })

    test('all() binds one placeholder per key and a LIMIT equal to the count', async () => {
      const context = database.context(anonymous)
      await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })
      await context.db.Slot.create({ data: { name: 'b', capacity: 1 } })
      recorder.statements.length = 0

      const locked = await context.transaction(async (tx) =>
        tx.db.Slot.orderBy({ name: 'asc' }).forUpdate().all(),
      )

      expect(locked.map((row) => row.name)).toEqual(['a', 'b'])
      expect(rawStatements()[0].sql).toBe(
        'SELECT "id" FROM "public"."Slot" WHERE "id" IN ($1::uuid, $2::uuid) ORDER BY "id" ' +
          'LIMIT $3 FOR UPDATE',
      )
      expect(rawStatements()[0].params).toEqual([locked[0].id, locked[1].id, 2])
    })

    test('a root update locks its target FOR NO KEY UPDATE', async () => {
      const context = database.context(anonymous)
      const seat = await context.db.Seat.create({ data: { label: 'a' } })
      recorder.statements.length = 0

      await context.db.Seat.update({ where: { id: String(seat?.id) }, data: { label: 'b' } })

      expect(rawStatements().map((statement) => statement.sql)).toContainEqual(
        'SELECT "id" FROM "public"."Seat" WHERE "id" IN ($1::uuid) ORDER BY "id" LIMIT $2 ' +
          'FOR NO KEY UPDATE',
      )
    })

    test('a root delete locks its target FOR UPDATE', async () => {
      const context = database.context(anonymous)
      const seat = await context.db.Seat.create({ data: { label: 'a' } })
      recorder.statements.length = 0

      await context.db.Seat.delete({ where: { id: String(seat?.id) } })

      expect(rawStatements().map((statement) => statement.sql)).toContainEqual(
        'SELECT "id" FROM "public"."Seat" WHERE "id" IN ($1::uuid) ORDER BY "id" LIMIT $2 ' +
          'FOR UPDATE',
      )
    })

    test('the statement is planned as a lock', async () => {
      const context = database.context(anonymous)
      await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })
      recorder.statements.length = 0
      await context.transaction(async (tx) => tx.db.Slot.forUpdate().first())
      const statement = rawStatements()[0]

      const client = new pg.Client({ connectionString: database.url })
      await client.connect()
      try {
        await client.query('begin')
        const explained = await client.query(`EXPLAIN ${statement.sql}`, [...statement.params])
        const plan = explained.rows.map((row) => Object.values(row).join(' ')).join('\n')
        expect(plan).toContain('LockRows')
        await client.query('rollback')
      } finally {
        await client.end()
      }
    })
  })

  describe('what it locks', () => {
    test('the lock covers the rows the Access Filter left, and no others', async () => {
      const seed = database.context(anonymous).sudo()
      const mine = await seed.db.Note.create({ data: { owner: 'u1', body: 'mine' } })
      await seed.db.Note.create({ data: { owner: 'u2', body: 'theirs' } })
      await seed.db.Note.create({ data: { owner: 'u3', body: 'also theirs' } })

      const context = database.context({ userId: 'u1' })
      recorder.statements.length = 0
      const locked = await context.transaction(async (tx) => tx.db.Note.forUpdate().all())

      expect(locked.map((row) => row.body)).toEqual(['mine'])
      expect(rawStatements()[0].params).toEqual([mine?.id, 1])

      const everything = await context.sudo().db.Note.all()
      expect(everything).toHaveLength(3)
    })

    test('an empty scoped read issues no lock statement', async () => {
      const seed = database.context(anonymous).sudo()
      await seed.db.Note.create({ data: { owner: 'u2', body: 'theirs' } })

      const context = database.context({ userId: 'u1' })
      recorder.statements.length = 0
      const locked = await context.transaction(async (tx) => tx.db.Note.forUpdate().all())

      expect(locked).toEqual([])
      expect(rawStatements()).toEqual([])
    })

    test('first() on a read that matched nothing issues no lock statement', async () => {
      const context = database.context(anonymous)
      recorder.statements.length = 0
      const locked = await context.transaction(async (tx) =>
        tx.db.Slot.where({ name: { equals: 'absent' } })
          .forUpdate()
          .first(),
      )

      expect(locked).toBeNull()
      expect(rawStatements()).toEqual([])
    })

    test('a key the lock did not come back with is absent from the result', async () => {
      const seed = database.context(anonymous)
      const a = await seed.db.Slot.create({ data: { name: 'a', capacity: 1 } })
      const b = await seed.db.Slot.create({ data: { name: 'b', capacity: 1 } })
      const gone = await seed.db.Slot.create({ data: { name: 'gone', capacity: 1 } })
      const goneId = String(gone?.id)
      await seed.db.Slot.delete({ where: { id: goneId } })

      const locked = await database.client.transaction(async (tx) => {
        const lane = createRowLockLane(database.client.raw, database.client.contract, tx)
        expect(lane).toBeDefined()
        if (lane === undefined) throw new Error('unreachable')
        const identity = lane.identity('Slot')
        return await lane.lock(
          'Slot',
          identity,
          [String(a?.id), goneId, String(b?.id)],
          'forUpdate',
        )
      })

      expect([...locked].sort()).toEqual([String(a?.id), String(b?.id)].sort())
    })
  })

  describe('the bounds it refuses', () => {
    test('a bound over the constant throws before any statement', async () => {
      const context = database.context(anonymous)
      await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })
      recorder.statements.length = 0

      await expect(
        context.transaction(async (tx) =>
          tx.db.Slot.limit(ROW_LOCK_MAX_KEYS + 1)
            .forUpdate()
            .all(),
        ),
      ).rejects.toBeInstanceOf(RowLockKeyLimitExceededError)

      expect(recorder.statements).toEqual([])
    })

    test('a key set over the constant throws before the lock statement', async () => {
      const locked = database.client.transaction(async (tx) => {
        const lane = createRowLockLane(database.client.raw, database.client.contract, tx)
        if (lane === undefined) throw new Error('unreachable')
        const identity = lane.identity('Slot')
        const keys = Array.from({ length: ROW_LOCK_MAX_KEYS + 1 }, (_, index) => `k${index}`)
        recorder.statements.length = 0
        return await lane.lock('Slot', identity, keys, 'forUpdate')
      })

      await expect(locked).rejects.toBeInstanceOf(RowLockKeyLimitExceededError)
      expect(rawStatements()).toEqual([])
    })

    test('aggregate() and nearest() refuse the modifier rather than dropping it', async () => {
      const context = database.context(anonymous)
      await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })

      await expect(
        context.transaction(async (tx) =>
          tx.db.Slot.forUpdate().aggregate((aggregate) => ({ total: aggregate.count() })),
        ),
      ).rejects.toThrow(/forUpdate/)
    })

    test('outside a transaction the engine refuses rather than locking nothing', async () => {
      const context = database.context(anonymous)
      await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })

      await expect(context.db.Slot.forUpdate().all()).rejects.toBeInstanceOf(
        RowLockUnavailableError,
      )
    })

    test('the key bound stays under the 65,535 parameters Postgres can bind', () => {
      expect(ROW_LOCK_MAX_KEYS).toBeLessThan(65_535)
    })

    test('no keys, no statement — the lane composes nothing at arity zero', async () => {
      const locked = await database.client.transaction(async (tx) => {
        const lane = createRowLockLane(database.client.raw, database.client.contract, tx)
        if (lane === undefined) throw new Error('unreachable')
        const identity = lane.identity('Slot')
        recorder.statements.length = 0
        return await lane.lock('Slot', identity, [], 'forUpdate')
      })

      expect(locked).toEqual([])
      expect(rawStatements()).toEqual([])
    })

    test('inside a transaction, a client that cannot compose the statement says so', async () => {
      const unusable: UnsafeCapableClient = {
        sql: database.client.sql,
        raw: {},
        contract: database.client.contract,
        orm: database.client.orm,
        runtime: () => database.client.runtime(),
        transaction: (run) => database.client.transaction(run),
      }
      const context = getContext(
        config,
        ormClientFor(database.data, database.client.orm),
        anonymous,
        undefined,
        false,
        undefined,
        undefined,
        unusable,
      )

      await expect(
        context.transaction(async (tx) => tx.db.Slot.forUpdate().all()),
      ).rejects.toBeInstanceOf(RowLockLaneUnavailableError)
      await expect(
        context.transaction(async (tx) => tx.advisoryLock('checkout:slot-1')),
      ).rejects.toBeInstanceOf(RowLockLaneUnavailableError)
    })
  })

  describe('the lane a rebuilt delegate carries', () => {
    test('a hook inside a transaction locks through the lane its context has', async () => {
      const context = database.context(anonymous)
      await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })
      await context.db.Slot.create({ data: { name: 'b', capacity: 1 } })
      lockedByHook = null
      recorder.statements.length = 0

      await context.transaction(async (tx) => tx.db.Ledger.create({ data: { note: 'x' } }))

      expect(lockedByHook).toEqual({ keys: ['a', 'b'] })
      expect(rawStatements()).toHaveLength(1)
      expect(rawStatements()[0].sql).toContain('FOR UPDATE')
    })

    test('the same hook under a root write locks through the lane of that write’s own transaction', async () => {
      const context = database.context(anonymous)
      await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })
      lockedByHook = null

      await context.db.Ledger.create({ data: { note: 'x' } })

      expect(lockedByHook).toEqual({ keys: ['a'] })
    })
  })

  describe('advisoryLock()', () => {
    test('runs pg_advisory_xact_lock over a hashed key, and the backend holds it', async () => {
      const context = database.context(anonymous)
      recorder.statements.length = 0

      const heldByThisBackend = database.client.raw
        .sql`SELECT count(*)::int AS held FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid()`
        .returnsRow({ held: 'pg/int4@1' })
        .build()

      const held = await context.transaction(async (tx) => {
        await tx.advisoryLock('checkout:slot-1')
        const rows = await tx.unsafe.query(heldByThisBackend).toArray()
        return rows[0]?.held
      })

      expect(held).toBe(1)
      const advisory = rawStatements().filter((statement) =>
        statement.sql.includes('pg_advisory_xact_lock'),
      )
      expect(advisory).toHaveLength(1)
      expect(advisory[0].sql).toBe('SELECT pg_advisory_xact_lock(hashtext($1))')
      expect(advisory[0].params).toEqual(['checkout:slot-1'])
    })

    test('a client with no raw lane and no contract yields no lane at all', () => {
      expect(
        createRowLockLane({}, database.client.contract, database.client.runtime()),
      ).toBeUndefined()
      expect(createRowLockLane(database.client.raw, {}, database.client.runtime())).toBeUndefined()
    })
  })
})

const escape = readDatabaseEscape()

describe.skipIf(escape.kind !== 'postgres')(
  escape.kind === 'postgres'
    ? 'forUpdate() under contention'
    : `forUpdate() under contention [escape-only: ${ESCAPE_VARIABLES.join('/')} names no Postgres]`,
  () => {
    let contended: TestDatabase

    beforeAll(async () => {
      contended = await createTestDatabase(config)
    }, BOOT)

    afterAll(async () => {
      await contended?.close()
    })

    beforeEach(async () => {
      await contended.truncate()
    })

    test('a second connection cannot take the row while the lock is held, and can after', async () => {
      const context = contended.context(anonymous)
      const slot = await context.db.Slot.create({ data: { name: 'a', capacity: 1 } })
      const id = String(slot?.id)

      const other = new pg.Client({ connectionString: contended.url })
      await other.connect()
      try {
        const contendedWhileHeld = await context.transaction(async (tx) => {
          const locked = await tx.db.Slot.where({ id: { equals: id } })
            .forUpdate()
            .first()
          expect(locked?.id).toBe(id)
          await other.query('begin')
          const outcome = await other
            .query('select id from "Slot" where id = $1 for update nowait', [id])
            .then(() => 'acquired')
            .catch((error: unknown) => (error instanceof Error ? error : new Error('unknown')))
          await other.query('rollback')
          return outcome
        })

        expect(contendedWhileHeld).not.toBe('acquired')
        expect(contendedWhileHeld).toMatchObject({ code: '55P03' })

        await other.query('begin')
        const after = await other.query('select id from "Slot" where id = $1 for update nowait', [
          id,
        ])
        expect(after.rows).toHaveLength(1)
        await other.query('rollback')
      } finally {
        await other.end()
      }
    }, 60_000)

    test('a row deleted between the read and the lock is absent from the result', async () => {
      const context = contended.context(anonymous)
      await context.db.Slot.create({ data: { name: 'kept', capacity: 1 } })
      const doomed = await context.db.Slot.create({ data: { name: 'doomed', capacity: 1 } })

      const other = new pg.Client({ connectionString: contended.url })
      await other.connect()
      try {
        await other.query('begin')
        await other.query('select id from "Slot" where id = $1 for update', [doomed?.id])

        const running = context.transaction(async (tx) =>
          tx.db.Slot.orderBy({ name: 'asc' }).forUpdate().all(),
        )
        await new Promise((resolve) => setTimeout(resolve, 750))

        await other.query('delete from "Slot" where id = $1', [doomed?.id])
        await other.query('commit')

        const locked = await running
        expect(locked.map((row) => row.name)).toEqual(['kept'])
      } finally {
        await other.end()
      }
    }, 60_000)
  },
)

describe('lock statement across bundle module instances', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(config)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  test('binds keys as plain values and casts in the statement text', async () => {
    const seed = database.context(anonymous)
    const slot = await seed.db.Slot.create({ data: { name: 'a', capacity: 1 } })
    const bound: unknown[] = []
    let text = ''
    const recordingRaw = {
      sql: (strings: TemplateStringsArray, ...values: (string | number)[]) => {
        text = strings.join('?')
        bound.push(...values)
        return database.client.raw.sql(strings, ...values)
      },
    }
    const locked = await database.client.transaction(async (tx) => {
      const lane = createRowLockLane(recordingRaw, database.client.contract, tx)
      if (lane === undefined) throw new Error('lane unavailable')
      return await lane.lock('Slot', lane.identity('Slot'), [String(slot?.id)], 'forUpdate')
    })
    expect(locked).toEqual([String(slot?.id)])
    expect(bound).toEqual([String(slot?.id), 1])
    expect(text).toMatch(/IN \(\?(::\w+)?\) ORDER BY/)
  })

  test('doubles a quote inside an identifier', async () => {
    let text = ''
    const capturingRaw = {
      sql: (strings: TemplateStringsArray): never => {
        text = strings.join('?')
        throw new Error('captured')
      },
    }
    await database.client.transaction(async (tx) => {
      const lane = createRowLockLane(capturingRaw, database.client.contract, tx)
      if (lane === undefined) throw new Error('lane unavailable')
      const identity = { ...lane.identity('Slot'), table: 'we"ird' }
      await expect(lane.lock('Slot', identity, ['a'], 'forUpdate')).rejects.toThrow('captured')
    })
    expect(text).toContain('"we""ird"')
  })
})
