import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Category: {
      fields: {
        name: text(),
        parent: relationship({ ref: 'Category.children' }),
        children: relationship({ ref: 'Category.parent', many: true }),
      },
      access: { operation: OPEN },
    },
  },
}

let harness: TestContext
let rootId: string
let childId: string

async function create(name: string): Promise<string> {
  const result = await harness.context.serverAction({
    listKey: 'Category',
    action: 'create',
    data: { name },
  })
  return String((result as { data: { id: unknown } }).data.id)
}

beforeAll(async () => {
  harness = await createTestContext(config, { userId: 'admin' })
  rootId = await create('Root')
  childId = await create('Child')
}, BOOT)

afterAll(async () => {
  await harness?.close()
}, BOOT)

describe('relationshipOptions on a self-referential field', () => {
  test('excludeId leaves the edited row out of its own parent options', async () => {
    const result = await harness.context.serverAction({
      listKey: 'Category',
      action: 'relationshipOptions',
      field: 'parent',
      excludeId: childId,
    })
    const ids = (result as { options: Array<{ id: string }> }).options.map((o) => o.id)
    expect(ids).toContain(rootId)
    expect(ids).not.toContain(childId)
  })

  test('without excludeId every row is offered', async () => {
    const result = await harness.context.serverAction({
      listKey: 'Category',
      action: 'relationshipOptions',
      field: 'parent',
    })
    const ids = (result as { options: Array<{ id: string }> }).options.map((o) => o.id)
    expect(ids).toContain(childId)
  })
})
