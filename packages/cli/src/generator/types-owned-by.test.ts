import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { config, list, type OpenSaasConfig } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { emitTypeFixture, type TypeFixture } from '../../tests/emit-type-fixture.js'

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

describe('ownedBy over the generated types', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    const app: OpenSaasConfig = await config({
      db: { provider: 'postgresql' },
      lists: {
        User: list({ fields: { name: text() }, access: { operation: OPEN } }),
        Note: list({
          ownedBy: 'owner',
          fields: {
            body: text({ validation: { isRequired: true } }),
            owner: relationship({ ref: 'User', db: { isNullable: false } }),
            reviewer: relationship({ ref: 'User', db: { isNullable: false } }),
          },
        }),
      },
    })
    fixture = await emitTypeFixture('owned-by', app)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it('lets a create leave out a required owner, and nothing else', { timeout: 300_000 }, () => {
    const output = fixture.check(`
import type { NoteCreateInput } from './.opensaas/types.ts'

const reviewer = { connect: { id: 'u1' } }
export const stamped: NoteCreateInput = { body: 'x', reviewer }
export const named: NoteCreateInput = { body: 'x', reviewer, owner: { connect: { id: 'u1' } } }
// @ts-expect-error reviewer is not the owner, so a create still names it
export const missing: NoteCreateInput = { body: 'x' }
`)
    expect(output).toBe('')
  })

  it('checks the name against the list', { timeout: 300_000 }, () => {
    const output = fixture.check(`
import { list } from '@opensaas/stack-core'
import type { Lists } from './.opensaas/lists.ts'

list<Lists.Note.TypeInfo>({ ownedBy: 'owner', fields: {} })
// @ts-expect-error ownedBy names a field of the list
list<Lists.Note.TypeInfo>({ ownedBy: 'author', fields: {} })
`)
    expect(output).toBe('')
  })
})
