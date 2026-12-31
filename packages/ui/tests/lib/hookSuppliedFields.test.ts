import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AccessContext, OpenSaasConfig } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { prepareItemForm } from '../../src/lib/prepareItemForm.js'

const BOOT = 120_000

const app: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Entry: {
      fields: {
        note: text({ validation: { isRequired: true } }),
        code: text({ validation: { isRequired: true }, db: { suppliedByHook: true } }),
      },
      access: { operation: { query: () => true, create: () => true, update: () => true } },
    },
  },
}

describe('a field a hook supplies, on an item form', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(app, { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  it('may be left blank when creating, and is required when editing', async () => {
    const formFor = async (operation: 'create' | 'update') => {
      const { serializableFields } = await prepareItemForm(
        harness.context as unknown as AccessContext,
        app,
        'Entry',
        app.lists.Entry,
        {},
        operation,
      )
      return serializableFields
    }

    const create = await formFor('create')
    expect(create.note.validation?.isRequired).toBe(true)
    expect(create.code.validation?.isRequired).toBe(false)
    expect(create.code.emptyTakesDefaultOnCreate).toBe(true)
    expect((await formFor('update')).code.validation?.isRequired).toBe(true)
  })
})
