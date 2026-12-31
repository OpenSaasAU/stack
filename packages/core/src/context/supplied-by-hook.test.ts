import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { config, list } from '../config/index.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true }

describe('db.suppliedByHook', () => {
  let harness: TestContext
  let account: string

  beforeAll(async () => {
    harness = await createTestContext(
      await config({
        db: { provider: 'postgresql' },
        lists: {
          Account: list({
            fields: { name: text() },
            access: { operation: { query: () => false, create: () => true } },
          }),
          Entry: list({
            fields: {
              note: text(),
              code: text({ validation: { isRequired: true }, db: { suppliedByHook: true } }),
              account: relationship({
                ref: 'Account',
                db: { isNullable: false, suppliedByHook: true },
              }),
            },
            access: { operation: OPEN },
            hooks: {
              resolveInput: ({ resolvedData }) => ({
                ...resolvedData,
                ...(resolvedData.note !== 'no code' && { code: 'E-1' }),
                ...(resolvedData.note !== 'no account' && {
                  account: { connect: { id: account } },
                }),
              }),
            },
          }),
        },
      }),
      { userId: 'u1' },
    )
    const row = await harness.context.sudo().db.Account.create({ data: { name: 'billed' } })
    account = String(row?.id)
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  test('the hook fills the field the caller left out', async () => {
    await harness.context.db.Entry.create({ data: { note: 'ok' } })
    const entry = await harness.context.sudo().db.Entry.first()
    expect(entry).toMatchObject({ code: 'E-1', accountId: account })
  })

  test.each([
    ['no account', 'Entry.account is required'],
    ['no code', 'Code is required, and no hook supplied it'],
  ])('a hook that leaves it empty is refused by name (%s)', async (note, message) => {
    await expect(harness.context.db.Entry.create({ data: { note } })).rejects.toThrow(message)
  })
})
