import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { SqlExecutionPlan } from '@prisma/orm-family-sql/relational-core'
import type { SqlMiddleware } from '@prisma/orm-postgres/family-runtime'
import type { OpenSaasConfig } from '../config/types.js'
import { TransactionRolledBackError } from '../context/index.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'

const BOOT = 120_000

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Writer: {
      fields: {
        name: text(),
        articles: relationship({ ref: 'Article.writer', many: true }),
      },
      access: { operation: { ...OPEN, query: () => ({ name: { equals: 'visible' } }) } },
    },
    Article: {
      fields: { title: text(), writer: relationship({ ref: 'Writer.articles' }) },
      access: { operation: OPEN },
    },
  },
}

const EXISTENCE_QUERY =
  /^SELECT "Writer"\."id" AS "id" FROM "public"\."Writer" WHERE \("Writer"\."name" = \$1 AND "Writer"\."id" IN \(/
const MAIN_READ =
  /^SELECT "Article"\."id" AS "id", "Article"\."title" AS "title", "Article"\."writerId" AS "writerId" FROM "public"\."Article"/

const isExistenceQuery = (sql: string): boolean => EXISTENCE_QUERY.test(sql)
const isMainRead = (sql: string): boolean => MAIN_READ.test(sql)

class InjectedStatementFailure extends Error {
  constructor(readonly sql: string) {
    super('injected statement failure')
    this.name = 'InjectedStatementFailure'
  }
}

const statements: string[] = []
const injected: InjectedStatementFailure[] = []
let failWhen: ((sql: string) => boolean) | undefined

const failMatchingStatement: SqlMiddleware = {
  name: 'opensaas-foreign-key-existence-failure',
  familyId: 'sql',
  beforeEncode: (plan: SqlExecutionPlan) => {
    statements.push(plan.sql)
    if (failWhen?.(plan.sql) !== true) return
    failWhen = undefined
    const failure = new InjectedStatementFailure(plan.sql)
    injected.push(failure)
    throw failure
  },
}

describe('the existence query that narrows an un-included foreign key', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(
      config,
      { userId: 'u1' },
      { middleware: [failMatchingStatement] },
    )
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    failWhen = undefined
    injected.length = 0
    await harness.truncate()
    const admin = harness.context.sudo()
    const visible = await admin.db.Writer.create({ data: { name: 'visible' } })
    const hidden = await admin.db.Writer.create({ data: { name: 'hidden' } })
    for (const [title, writer] of [
      ['a', visible],
      ['b', hidden],
    ] as const) {
      await admin.db.Article.create({ data: { title, writer: { connect: { id: writer!.id } } } })
    }
    statements.length = 0
  })

  test(
    'is the second statement of the read, and nulls a foreign key the session cannot reach',
    async () => {
      const rows = await harness.context.db.Article.orderBy({ title: 'asc' }).all()
      expect(statements.map(isMainRead)).toEqual([true, false])
      expect(statements.map(isExistenceQuery)).toEqual([false, true])
      expect(rows.map((row) => [row.title, row.writerId === null])).toEqual([
        ['a', false],
        ['b', true],
      ])
    },
    BOOT,
  )

  test(
    'poisons the transaction owner when it fails, so a caught failure still rolls back',
    async () => {
      const caught: unknown[] = []
      const rejection = await harness.context
        .transaction(async (tx) => {
          await tx.db.Writer.create({ data: { name: 'inside' } })
          statements.length = 0
          failWhen = isExistenceQuery
          await tx.db.Article.all().catch((error: unknown) => caught.push(error))
          failWhen = undefined
        })
        .catch((error: unknown) => error)

      expect(injected).toHaveLength(1)
      expect(isExistenceQuery(injected[0].sql)).toBe(true)
      expect(statements.at(-1)).toBe(injected[0].sql)
      expect(caught).toEqual([injected[0]])
      expect(rejection).toBeInstanceOf(TransactionRolledBackError)
      if (rejection instanceof TransactionRolledBackError) expect(rejection.cause).toBe(caught[0])
      const names = (await harness.context.sudo().db.Writer.orderBy({ name: 'asc' }).all()).map(
        (row) => row.name,
      )
      expect(names).toEqual(['hidden', 'visible'])
    },
    BOOT,
  )
})
