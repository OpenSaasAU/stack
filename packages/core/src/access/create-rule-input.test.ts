import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig, OperationAccess } from '../config/types.js'
import { integer, relationship, text } from '../fields/index.js'
import { InvalidCreateAccessResultError } from './errors.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000

const open = { query: () => true, create: () => true, update: () => true, delete: () => true }

let rule: NonNullable<OperationAccess['create']> = () => true

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Account: { fields: { name: text() }, access: { operation: open } },
    Invoice: {
      fields: {
        reference: text(),
        total: integer({ defaultValue: 5 }),
        account: relationship({ ref: 'Account' }),
      },
      access: { operation: { ...open, create: (args) => rule(args) } },
      hooks: {
        resolveInput: async ({ resolvedData }) => ({ ...resolvedData, reference: 'from hook' }),
      },
    },
  },
}

describe('what a list create rule sees of the new row', () => {
  let database: TestDatabase
  let ownId = ''
  let otherId = ''

  beforeAll(async () => {
    database = await createTestDatabase(config)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    await database.truncate()
    const db = database.context().sudo().db
    ownId = String((await db.Account.create({ data: { name: 'Mine' } }))?.id)
    otherId = String((await db.Account.create({ data: { name: 'Theirs' } }))?.id)
    rule = ({ session, inputData }) =>
      session?.accountId != null && inputData.accountId === session.accountId
  })

  const createAs = (data: Record<string, unknown>) =>
    database.context({ accountId: ownId }).db.Invoice.create({ data })

  test('admits a row whose foreign key names the session account', async () => {
    expect(await createAs({ accountId: ownId })).not.toBeNull()
  })

  test('admits a connect to the session account, under the same foreign key', async () => {
    expect(await createAs({ account: { connect: { id: ownId } } })).not.toBeNull()
  })

  test('refuses another account in either spelling', async () => {
    expect(await createAs({ accountId: otherId })).toBeNull()
    expect(await createAs({ account: { connect: { id: otherId } } })).toBeNull()
  })

  test('refuses a row that names no account', async () => {
    expect(await createAs({ reference: 'x' })).toBeNull()
    expect(await createAs({ account: null })).toBeNull()
  })

  test('reads the connected id beside an undefined foreign key', async () => {
    expect(
      await createAs({ accountId: undefined, account: { connect: { id: ownId } } }),
    ).not.toBeNull()
    expect(await createAs({ accountId: ownId, account: undefined })).not.toBeNull()
  })

  test('reads a cleared relationship as null', async () => {
    rule = ({ inputData }) => inputData.accountId === null
    expect(await createAs({ account: null })).not.toBeNull()
  })

  test('sees what the caller sent, without defaults or hook output', async () => {
    let seen: unknown
    rule = ({ inputData }) => {
      seen = { ...inputData }
      return true
    }
    await createAs({ reference: 'from caller', accountId: ownId })
    expect(seen).toEqual({ reference: 'from caller', accountId: ownId })
  })

  test('cannot change what is written', async () => {
    rule = ({ inputData }) => {
      const { account } = inputData
      if (typeof account === 'object' && account !== null && 'connect' in account) {
        account.connect = { id: otherId }
      }
      return !Reflect.set(inputData, 'total', 9)
    }
    const row = await createAs({ account: { connect: { id: ownId } } })
    expect(row).toMatchObject({ accountId: ownId, total: 5 })
  })

  test('is not asked under sudo', async () => {
    rule = () => false
    const { db } = database.context().sudo()
    expect(await db.Invoice.create({ data: {} })).not.toBeNull()
  })

  test('still throws for a rule that returns a filter', async () => {
    rule = ({ inputData }) => ({ accountId: { equals: inputData.accountId } })
    await expect(createAs({ accountId: ownId })).rejects.toThrow(InvalidCreateAccessResultError)
  })

  test('does not admit a malformed relationship as an omitted one', async () => {
    rule = () => true
    await expect(createAs({ account: { connect: {} } })).rejects.toThrow('account')
  })
})
