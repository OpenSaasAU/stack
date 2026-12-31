import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { config, list, type OpenSaasConfig } from '@opensaas/stack-core'
import { text, timestamp } from '@opensaas/stack-core/fields'
import { emitTypeFixture, type TypeFixture } from '../../tests/emit-type-fixture.js'

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

describe('automatic timestamps on a list whose table has its own name', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    const app: OpenSaasConfig = await config({
      db: { provider: 'postgresql' },
      lists: {
        Member: list({
          fields: { name: text({ validation: { isRequired: true } }) },
          access: { operation: OPEN },
          db: { map: 'people', timestamps: true },
        }),
        ImportedPerson: list({
          fields: {
            name: text({ validation: { isRequired: true } }),
            updatedAt: timestamp({ db: { isNullable: false } }),
          },
          access: { operation: OPEN },
          db: { map: 'people', schema: 'imported' },
        }),
      },
    })
    fixture = await emitTypeFixture('mapped-timestamps', app)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it('leaves them out of create and update', { timeout: 300_000 }, () => {
    const output = fixture.check(`
import type { MemberCreateInput, MemberUpdateInput } from './.opensaas/types.ts'

export const created: MemberCreateInput = { name: 'x' }
// @ts-expect-error updatedAt is system-managed
export const setsUpdatedAt: MemberCreateInput = { name: 'x', updatedAt: '2026-01-01T00:00:00Z' }
// @ts-expect-error createdAt is system-managed
export const setsCreatedAt: MemberCreateInput = { name: 'x', createdAt: '2026-01-01T00:00:00Z' }
// @ts-expect-error updatedAt is system-managed
export const movesUpdatedAt: MemberUpdateInput = { updatedAt: '2026-01-01T00:00:00Z' }
// @ts-expect-error createdAt is system-managed
export const movesCreatedAt: MemberUpdateInput = { createdAt: '2026-01-01T00:00:00Z' }
`)
    expect(output).toBe('')
  })

  it(
    'keeps a declared updatedAt writable on a table of the same name in another schema',
    {
      timeout: 300_000,
    },
    () => {
      const output = fixture.check(`
import type { ImportedPersonCreateInput } from './.opensaas/types.ts'

export const created: ImportedPersonCreateInput = { name: 'x', updatedAt: '2026-01-01T00:00:00Z' }
// @ts-expect-error a declared required column is still required
export const missing: ImportedPersonCreateInput = { name: 'x' }
`)
      expect(output).toBe('')
    },
  )
})
