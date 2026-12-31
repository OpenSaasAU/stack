import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { config, list, type OpenSaasConfig } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { emitTypeFixture, type TypeFixture } from '../../tests/emit-type-fixture.js'

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

describe('fields a hook supplies, over the generated types', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    const app: OpenSaasConfig = await config({
      db: { provider: 'postgresql' },
      lists: {
        Account: list({ fields: { name: text() }, access: { operation: OPEN } }),
        Entry: list({
          fields: {
            note: text({ validation: { isRequired: true } }),
            code: text({ validation: { isRequired: true }, db: { suppliedByHook: true } }),
            stamp: text({ validation: { isRequired: true }, access: { write: 'hooks' } }),
            account: relationship({
              ref: 'Account',
              db: { isNullable: false, suppliedByHook: true },
            }),
            payer: relationship({ ref: 'Account', db: { isNullable: false } }),
          },
          access: { operation: OPEN },
        }),
      },
    })
    fixture = await emitTypeFixture('hook-supplied', app)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it('lets a create leave them out, and nothing else', { timeout: 300_000 }, () => {
    const output = fixture.check(`
import type { EntryCreateInput, EntryStoredRow } from './.opensaas/types.ts'

const payer = { connect: { id: 'a1' } }
export const supplied: EntryCreateInput = { note: 'x', payer }
export const named: EntryCreateInput = { note: 'x', payer, code: 'c', account: payer }
// @ts-expect-error a supplied column is still NOT NULL, so null is no value for it
export const cleared: EntryCreateInput = { note: 'x', payer, account: null }
// @ts-expect-error no hook supplies payer, so a create still names it
export const missingRelation: EntryCreateInput = { note: 'x' }
// @ts-expect-error no hook supplies note, so a create still names it
export const missingColumn: EntryCreateInput = { payer }
export const notNull = (row: EntryStoredRow): string => row.accountId + row.code
`)
    expect(output).toBe('')
  })
})
