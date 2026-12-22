import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { text } from '../fields/index.js'
import { UniqueConstraintViolation } from '../lib/database-errors.js'
import { createTestContext, type TestContext } from '../testing/context.js'

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Post: {
      fields: { slug: text({ isIndexed: 'unique' }) },
      access: { operation: OPEN },
    },
    Booking: {
      fields: { room: text(), day: text() },
      access: { operation: OPEN },
      hooks: {
        beforeOperation: async () => {
          throw new UniqueConstraintViolation('That room is taken that day.', {
            fields: ['room', 'day'],
          })
        },
      },
    },
  },
}

describe('a duplicate value submitted from the admin', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(config)
  }, 120_000)

  afterAll(async () => {
    await harness.close()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('logs one line naming the constraint, without the value or a stack trace', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const create = () =>
      harness.context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { slug: 'taken-slug' },
      })

    await create()
    const response = await create()

    expect(response).toMatchObject({ fieldErrors: { slug: 'This slug is already in use' } })
    expect(logged).toHaveBeenCalledTimes(1)
    const [line, ...rest] = logged.mock.calls[0] ?? []
    expect(rest).toEqual([])
    expect(line).toMatch(/^"create" on list "Post" refused by \S+: Slug must be unique\./)
    expect(line).not.toContain('\n')
    expect(line).not.toContain('taken-slug')
  })

  test('names the fields when the error carries no constraint name', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    await harness.context.serverAction({
      listKey: 'Booking',
      action: 'create',
      data: { room: 'a' },
    })

    expect(logged.mock.calls).toEqual([
      ['"create" on list "Booking" refused by room, day: That room is taken that day.'],
    ])
  })
})
