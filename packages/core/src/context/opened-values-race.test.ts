import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import pg from 'pg'
import postgres from '@prisma/orm-postgres/runtime'
import type { AccessControlledDB } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import type { PrismaContract } from '../contract/prisma.js'
import { text } from '../fields/index.js'
import { originTripwire } from '../origin.js'
import { createTestDatabase, ormClientFor, type TestDatabase } from '../testing/context.js'
import { ESCAPE_VARIABLES, readDatabaseEscape } from '../testing/escape.js'
import type { StackContext } from '../types/context.js'
import { getContext } from './index.js'

const BOOT = 120_000
const RACERS = 2

let arrive: (() => Promise<void>) | null = null

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Invoice: {
      fields: { number: text(), note: text() },
      access: {
        operation: {
          query: async () => {
            if (arrive) await arrive()
            return true
          },
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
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
    ? 'two people saving one record at the same moment'
    : `two people saving one record at the same moment [escape-only: ${ESCAPE_VARIABLES.join('/')} names no Postgres]`,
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
      arrive = null
      await database.truncate()
    })

    test(
      'one save lands and the other is told what it would have overwritten',
      async () => {
        const invoice = await database
          .context(null)
          .db.Invoice.create({ data: { number: 'opened', note: '' } })
        if (invoice === null) throw new Error('invoice not created')

        arrive = barrier(RACERS)
        const outcomes = await Promise.all(
          racers.map((each, index) =>
            each.context.serverAction({
              listKey: 'Invoice',
              action: 'update',
              id: String(invoice.id),
              data: { number: `racer ${index}` },
              opened: { number: 'opened' },
            }),
          ),
        )
        arrive = null

        const [stored] = await database.context(null).db.Invoice.all()
        expect(outcomes).toEqual(
          expect.arrayContaining([
            { success: true, data: { id: invoice.id, saved: { number: stored.number } } },
            expect.objectContaining({ success: false, changed: { number: stored.number } }),
          ]),
        )
      },
      BOOT,
    )

    test(
      'one cell edit lands and the other is told what it would have overwritten',
      async () => {
        const invoice = await database
          .context(null)
          .db.Invoice.create({ data: { number: 'opened', note: '' } })
        if (invoice === null) throw new Error('invoice not created')

        arrive = barrier(RACERS)
        const outcomes = await Promise.all(
          racers.map((each, index) =>
            each.context.serverAction({
              listKey: 'Invoice',
              action: 'updateRelated',
              id: String(invoice.id),
              field: 'number',
              value: `racer ${index}`,
              opened: 'opened',
            }),
          ),
        )
        arrive = null

        const [stored] = await database.context(null).db.Invoice.all()
        expect(outcomes).toEqual(
          expect.arrayContaining([
            { updated: true, saved: { number: stored.number } },
            expect.objectContaining({ updated: false, changed: { number: stored.number } }),
          ]),
        )
      },
      BOOT,
    )
  },
)
