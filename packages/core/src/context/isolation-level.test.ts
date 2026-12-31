import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import * as z from 'zod'
import pg from 'pg'
import postgres from '@prisma/orm-postgres/runtime'
import type { AccessControlledDB } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import type { PrismaContract } from '../contract/prisma.js'
import { text } from '../fields/index.js'
import { SerializationFailure } from '../lib/database-errors.js'
import { originTripwire } from '../origin.js'
import { createProcedureBuilder } from '../procedures/procedure.js'
import { createServerCaller } from '../procedures/server.js'
import {
  createTestContext,
  createTestDatabase,
  ormClientFor,
  type TestContext,
  type TestDatabase,
} from '../testing/context.js'
import { ESCAPE_VARIABLES, readDatabaseEscape } from '../testing/escape.js'
import type { StackBaseContext, StackContext } from '../types/context.js'
import type { UnsafeTransactionScope } from '../unsafe.js'
import { getContext, TransactionIsolationError } from './index.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

const settled = vi.fn()
const inHook = vi.fn()

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Doctor: {
      fields: { name: text(), shift: text() },
      access: { operation: OPEN },
      hooks: {
        afterOperation: async ({ context }) => {
          await inHook(context)
        },
        afterTransaction: async ({ status }) => {
          settled(status)
        },
      },
    },
  },
}

type Host = TestContext | TestDatabase

async function levelOf(host: Host, context: Pick<StackBaseContext, 'unsafe'>): Promise<unknown> {
  const plan = host.client.raw.sql`SELECT current_setting('transaction_isolation') AS "level"`
    .returnsRow({ level: 'pg/text@1' })
    .build()
  const [row] = await context.unsafe.query(plan).toArray()
  return row?.level
}

describe('context.transaction at a chosen isolation level', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(config, { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
    settled.mockReset()
    inHook.mockReset()
  })

  test('runs at Read Committed when no level is asked for', async () => {
    const level = await harness.context.transaction((tx) => levelOf(harness, tx))
    expect(level).toBe('read committed')
  })

  test.each([
    ['ReadCommitted', 'read committed'],
    ['RepeatableRead', 'repeatable read'],
    ['Serializable', 'serializable'],
  ] as const)('runs at %s when it is asked for', async (isolationLevel, reported) => {
    const level = await harness.context.transaction((tx) => levelOf(harness, tx), {
      isolationLevel,
    })
    expect(level).toBe(reported)
  })

  test('sudo(), withSession() and a joined call stay at the level of the transaction', async () => {
    const levels = await harness.context.transaction(
      async (tx) => [
        await levelOf(harness, tx.sudo()),
        await levelOf(harness, tx.withSession(null)),
        await tx.transaction((inner) => levelOf(harness, inner)),
        await tx.transaction((inner) => levelOf(harness, inner), {
          isolationLevel: 'Serializable',
        }),
        await tx.transaction((inner) => levelOf(harness, inner), {
          isolationLevel: 'RepeatableRead',
        }),
      ],
      { isolationLevel: 'Serializable' },
    )
    expect(new Set(levels)).toEqual(new Set(['serializable']))
  })

  test('a context built on an outside transaction joins at Read Committed only', async () => {
    const orm = ormClientFor(harness.data, harness.client.orm)
    await harness.client.transaction(async (scope: UnsafeTransactionScope) => {
      const context = getContext(
        config,
        orm,
        null,
        undefined,
        false,
        undefined,
        undefined,
        harness.client,
        scope,
      )
      const joined = vi.fn(async () => 'joined')
      await expect(
        context.transaction(joined, { isolationLevel: 'Serializable' }),
      ).rejects.toBeInstanceOf(TransactionIsolationError)
      expect(joined).not.toHaveBeenCalled()
      expect(await context.transaction(joined, { isolationLevel: 'ReadCommitted' })).toBe('joined')
    })
  })

  test('sudo().transaction() and withSession().transaction() take the level too', async () => {
    const options = { isolationLevel: 'Serializable' } as const
    const read = (tx: Pick<StackBaseContext, 'unsafe'>) => levelOf(harness, tx)

    expect(await harness.context.sudo().transaction(read, options)).toBe('serializable')
    expect(await harness.context.withSession(null).transaction(read, options)).toBe('serializable')
  })

  test('a joined call asking for a stronger level is refused before its callback runs', async () => {
    const callback = vi.fn(async () => 'ran')

    const refusal = await harness.context.transaction(
      async (tx) => {
        await tx.db.Doctor.create({ data: { name: 'kept', shift: 'a' } })
        return await tx
          .sudo()
          .transaction(callback, { isolationLevel: 'Serializable' })
          .catch((error: unknown) => error)
      },
      { isolationLevel: 'RepeatableRead' },
    )

    expect(refusal).toBeInstanceOf(TransactionIsolationError)
    expect(refusal).toMatchObject({ requested: 'Serializable', current: 'RepeatableRead' })
    expect(String(refusal)).toMatch(/Serializable.*RepeatableRead/)
    expect(callback).not.toHaveBeenCalled()
    expect(await harness.context.db.Doctor.all()).toHaveLength(1)
  })

  test('a transaction with no level of its own refuses a joined call that asks for more', async () => {
    await expect(
      harness.context.transaction((tx) =>
        tx.transaction(async () => 'ran', { isolationLevel: 'RepeatableRead' }),
      ),
    ).rejects.toMatchObject({ requested: 'RepeatableRead', current: 'ReadCommitted' })
  })

  test('a hook is handed no transaction() that could ask for another level', async () => {
    await harness.context.db.Doctor.create({ data: { name: 'a', shift: 'a' } })
    expect(inHook.mock.lastCall?.[0]).not.toHaveProperty('transaction')
  })

  test('a procedure can ask for a level, and its joined calls follow the same rule', async () => {
    const procedure = createProcedureBuilder<StackContext<AccessControlledDB>>()
    const joinsAtSerializable = procedure({
      description: 'Join a transaction at Serializable',
      input: z.object({ outer: z.enum(['ReadCommitted', 'Serializable']) }),
      output: z.object({ joined: z.boolean() }),
      access: () => true,
      expose: ['web'],
      run: async ({ input, context }) =>
        await context.transaction(
          async (tx) => ({
            joined: await tx
              .transaction(async () => true, { isolationLevel: 'Serializable' })
              .catch((error: unknown) => !(error instanceof TransactionIsolationError)),
          }),
          { isolationLevel: input.outer },
        ),
    })
    const caller = createServerCaller({
      procedures: { joinsAtSerializable },
      getContext: async () => harness.context,
      getSession: async () => null,
    })

    expect(await caller.call('joinsAtSerializable', { outer: 'Serializable' })).toEqual({
      success: true,
      data: { joined: true },
    })
    expect(await caller.call('joinsAtSerializable', { outer: 'ReadCommitted' })).toEqual({
      success: true,
      data: { joined: false },
    })
  })
})

function barrier(count: number): () => Promise<void> {
  let arrived = 0
  let release = (): void => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return async () => {
    arrived += 1
    if (arrived >= count) release()
    await gate
  }
}

const escape = readDatabaseEscape()

describe.skipIf(escape.kind !== 'postgres')(
  escape.kind === 'postgres'
    ? 'two transactions that each read what the other writes'
    : `two transactions that each read what the other writes [escape-only: ${ESCAPE_VARIABLES.join('/')} names no Postgres]`,
  () => {
    let database: TestDatabase
    let racers: { context: StackContext<AccessControlledDB>; close(): Promise<void> }[]

    beforeAll(async () => {
      database = await createTestDatabase(config)
      racers = [0, 1].map(() => {
        const client = postgres<PrismaContract>({
          contract: database.contract,
          pg: new pg.Pool({ connectionString: database.url, max: 1 }),
          verifyContractSignature: false,
          middleware: [originTripwire],
        })
        const orm = ormClientFor(database.data, client.orm)
        return {
          context: getContext(config, orm, null, undefined, false, undefined, undefined, client),
          close: () => client.close(),
        }
      })
    }, BOOT)

    afterAll(async () => {
      await Promise.all((racers ?? []).map((each) => each.close()))
      await database?.close()
    })

    beforeEach(async () => {
      await database.truncate()
      settled.mockReset()
      inHook.mockReset()
    })

    async function race(options?: { isolationLevel: 'Serializable' }) {
      const haveRead = barrier(2)
      const haveWritten = barrier(2)
      return await Promise.allSettled(
        racers.map((each, index) =>
          each.context.transaction(async (tx) => {
            const onShift = await tx.db.Doctor.where({ shift: { equals: 'night' } }).all()
            await haveRead()
            if (onShift.length === 0) {
              await tx.db.Doctor.create({ data: { name: `doctor-${index}`, shift: 'night' } })
            }
            await haveWritten()
          }, options),
        ),
      )
    }

    test(
      'both commit at the default level, so the rule they each checked is broken',
      async () => {
        const outcomes = await race()

        expect(outcomes.map((each) => each.status)).toEqual(['fulfilled', 'fulfilled'])
        expect(await database.context(null).db.Doctor.all()).toHaveLength(2)
      },
      BOOT,
    )

    test(
      'at Serializable one is refused at COMMIT with a SerializationFailure',
      async () => {
        const outcomes = await race({ isolationLevel: 'Serializable' })
        const refused = outcomes.filter((each) => each.status === 'rejected')

        expect(refused).toHaveLength(1)
        expect(refused[0]?.reason).toBeInstanceOf(SerializationFailure)
        expect(await database.context(null).db.Doctor.all()).toHaveLength(1)
        expect(settled.mock.calls.flat().sort()).toEqual(['committed', 'rolled-back'])
      },
      BOOT,
    )

    test(
      'forUpdate() is refused when the row changed after the snapshot was taken',
      async () => {
        const seed = await database.context(null).db.Doctor.create({
          data: { name: 'a', shift: 'day' },
        })
        const id = String(seed?.id)

        const running = racers[0].context.transaction(
          async (tx) => {
            await tx.db.Doctor.all()
            await racers[1].context.db.Doctor.update({ where: { id }, data: { shift: 'night' } })
            return await tx.db.Doctor.where({ id: { equals: id } })
              .forUpdate()
              .first()
          },
          { isolationLevel: 'RepeatableRead' },
        )

        await expect(running).rejects.toBeInstanceOf(SerializationFailure)
      },
      BOOT,
    )
  },
)
