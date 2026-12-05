import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import pg from 'pg'
import postgres from '@prisma/orm-postgres/runtime'
import type { OpenSaasConfig } from '../config/types.js'
import type { PrismaContract } from '../contract/prisma.js'
import { integer, text } from '../fields/index.js'
import { getContext } from '../context/index.js'
import { originTripwire } from '../origin.js'
import type { StackContext } from '../types/context.js'
import type { AccessControlledDB } from '../access/types.js'
import { createTestDatabase, ormClientFor, type TestDatabase } from '../testing/context.js'
import { ESCAPE_VARIABLES, readDatabaseEscape } from '../testing/escape.js'

const BOOT = 120_000
const CAPACITY = 2
const RACERS = 5

const config: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    Slot: {
      fields: { name: text(), capacity: integer() },
      access: { operation: { query: () => true, create: () => true } },
    },
    Booking: {
      fields: { slotId: text(), holder: text() },
      access: { operation: { query: () => true, create: () => true } },
    },
  },
}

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

interface Racer {
  readonly context: StackContext<AccessControlledDB>
  close(): Promise<void>
}

function racer(database: TestDatabase): Racer {
  const pool = new pg.Pool({
    connectionString: database.url,
    max: 1,
    connectionTimeoutMillis: 20_000,
  })
  const client = postgres<PrismaContract>({
    contract: database.contract,
    pg: pool,
    verifyContractSignature: false,
    middleware: [originTripwire],
  })
  const orm = ormClientFor(database.data, client.orm)
  return {
    context: getContext(config, orm, null, undefined, false, undefined, undefined, client),
    close: () => client.close(),
  }
}

const escape = readDatabaseEscape()

describe.skipIf(escape.kind !== 'postgres')(
  escape.kind === 'postgres'
    ? 'the #614 capacity gate under contention'
    : `the #614 capacity gate under contention [escape-only: ${ESCAPE_VARIABLES.join('/')} names no Postgres]`,
  () => {
    let database: TestDatabase
    let racers: Racer[]

    beforeAll(async () => {
      database = await createTestDatabase(config)
      racers = Array.from({ length: RACERS }, () => racer(database))
    }, BOOT)

    afterAll(async () => {
      await Promise.all((racers ?? []).map((each) => each.close()))
      await database?.close()
    })

    beforeEach(async () => {
      await database.truncate()
    })

    async function slot(): Promise<string> {
      const created = await database.context(null).db.Slot.create({
        data: { name: 'matinee', capacity: CAPACITY },
      })
      return String(created?.id)
    }

    async function booked(slotId: string): Promise<number> {
      const { taken } = await database
        .context(null)
        .db.Booking.where({ slotId: { equals: slotId } })
        .aggregate((aggregate) => ({ taken: aggregate.count() }))
      return taken
    }

    test(
      'five racers against a capacity-two slot admit exactly two',
      async () => {
        const slotId = await slot()
        const arrive = barrier(RACERS)

        const outcomes = await Promise.all(
          racers.map((each, index) =>
            each.context.transaction(async (tx) => {
              await arrive()

              const held = await tx.db.Slot.where({ id: { equals: slotId } })
                .forUpdate()
                .first()
              if (held === null) return false

              const parent = await tx.db.Slot.where({ id: { equals: slotId } }).first()
              const { taken } = await tx.db.Booking.where({
                slotId: { equals: slotId },
              }).aggregate((aggregate) => ({ taken: aggregate.count() }))
              if (parent === null || taken >= Number(parent.capacity)) return false

              await tx.db.Booking.create({ data: { slotId, holder: `racer-${index}` } })
              return true
            }),
          ),
        )

        expect(outcomes.filter(Boolean)).toHaveLength(CAPACITY)
        expect(await booked(slotId)).toBe(CAPACITY)
      },
      BOOT,
    )

    test(
      'the same gate without the lock over-admits, which is what the lock is for',
      async () => {
        const slotId = await slot()
        const arrive = barrier(RACERS)

        const outcomes = await Promise.all(
          racers.map((each, index) =>
            each.context.transaction(async (tx) => {
              const { taken } = await tx.db.Booking.where({
                slotId: { equals: slotId },
              }).aggregate((aggregate) => ({ taken: aggregate.count() }))
              await arrive()
              if (taken >= CAPACITY) return false
              await tx.db.Booking.create({ data: { slotId, holder: `racer-${index}` } })
              return true
            }),
          ),
        )

        expect(outcomes.filter(Boolean)).toHaveLength(RACERS)
        expect(await booked(slotId)).toBe(RACERS)
      },
      BOOT,
    )

    test(
      'the locked row carries the values committed while the lock waited',
      async () => {
        const slotId = await slot()

        const blocker = new pg.Client({ connectionString: database.url })
        await blocker.connect()
        try {
          await blocker.query('begin')
          await blocker.query('select id from "Slot" where id = $1 for update', [slotId])

          const running = racers[0].context.transaction(
            async (tx): Promise<{ admitted: boolean; onLockedRow: number; afterLock: number }> => {
              const held = await tx.db.Slot.where({ id: { equals: slotId } })
                .forUpdate()
                .first()
              if (held === null) throw new Error('the slot was readable, so the lock has a gate')

              const parent = await tx.db.Slot.where({ id: { equals: slotId } }).first()
              if (parent === null) throw new Error('the lock is held, so the row cannot be gone')

              const { taken } = await tx.db.Booking.where({
                slotId: { equals: slotId },
              }).aggregate((aggregate) => ({ taken: aggregate.count() }))

              const onLockedRow = Number(held.capacity)
              const afterLock = Number(parent.capacity)
              if (taken >= afterLock) return { admitted: false, onLockedRow, afterLock }

              await tx.db.Booking.create({ data: { slotId, holder: 'late' } })
              return { admitted: true, onLockedRow, afterLock }
            },
          )
          await new Promise((resolve) => setTimeout(resolve, 750))

          await blocker.query('update "Slot" set capacity = 0 where id = $1', [slotId])
          await blocker.query('commit')

          const outcome = await running

          expect(outcome.onLockedRow).toBe(0)
          expect(outcome.afterLock).toBe(0)
          expect(outcome.admitted).toBe(false)
          expect(await booked(slotId)).toBe(0)
        } finally {
          await blocker.end()
        }
      },
      BOOT,
    )
  },
)
