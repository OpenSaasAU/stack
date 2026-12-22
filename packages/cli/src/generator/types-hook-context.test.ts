import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { config, deriveDependencyTable, list, type OpenSaasConfig } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { emitTypeFixture, type TypeFixture } from '../../tests/emit-type-fixture.js'
import { generateTypes } from './types.js'

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

describe('hookContext over the generated types', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    const app: OpenSaasConfig = await config({
      db: { provider: 'postgresql' },
      lists: {
        Enrolment: list({
          hookContext: { dispatchedByCaller: 'boolean', reason: 'string', attempt: 'number' },
          fields: { status: text() },
          access: { operation: OPEN },
        }),
        Plain: list({ fields: { label: text() }, access: { operation: OPEN } }),
      },
    })
    fixture = await emitTypeFixture('hook-context', app)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it('types what a write sends and what a hook reads', { timeout: 300_000 }, () => {
    const output = fixture.check(`
import { elevate, list } from '@opensaas/stack-core'
import type { AccessContext } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import type { Lists } from './.opensaas/lists.ts'
import type { Context, DB } from './.opensaas/types.ts'

declare const context: Context
const where = { id: 'e1' }

export async function writes() {
  await context.db.Enrolment.create({ data: { status: 'new' }, hookContext: { attempt: 1 } })
  await context.db.Enrolment.update({ where, data: {}, hookContext: { dispatchedByCaller: true } })
  await context.db.Enrolment.delete({ where, hookContext: { reason: 'left' } })
  await context.db.Plain.create({ data: { label: 'x' } })
  // @ts-expect-error a key the list does not declare
  await context.db.Enrolment.delete({ where, hookContext: { dispatched: true } })
  // @ts-expect-error a value of another type
  await context.db.Enrolment.delete({ where, hookContext: { attempt: 'one' } })
  // @ts-expect-error a list that declares none takes none
  await context.db.Plain.create({ data: { label: 'x' }, hookContext: { attempt: 1 } })
}

export const enrolment = list<Lists.Enrolment.TypeInfo>({
  hookContext: { dispatchedByCaller: 'boolean' },
  fields: {
    status: text({
      hooks: {
        validate: async ({ hookContext }) => {
          const attempt: number | undefined = hookContext.attempt
          void attempt
        },
      },
    }),
  },
  hooks: {
    afterTransaction: async ({ hookContext, context }) => {
      const dispatched: boolean | undefined = hookContext.dispatchedByCaller
      void dispatched
      // @ts-expect-error a key the list does not declare
      void hookContext.dispatched
      // @ts-expect-error a hook cannot change it
      hookContext.reason = 'later'
      const elevated: AccessContext<DB> = elevate(context)
      const row = await elevated.db.Enrolment.first()
      const status: string | null | undefined = row?.status
      void status
    },
  },
})
// @ts-expect-error the application's own context has sudo()
elevate(context)
`)
    expect(output).toBe('')
  })
})

describe('a hookContext declaration', () => {
  it('names one of the three kinds', () => {
    const declared = { attempt: 'integer' }
    const app: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      lists: { Plain: { fields: { label: text() } } },
    }
    Reflect.set(app.lists.Plain, 'hookContext', declared)
    expect(() => generateTypes(app, deriveDependencyTable(app))).toThrow(
      /Plain.*hookContext\.attempt.*boolean.*string.*number/,
    )
  })
})
