import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { createTestContext, type TestContext } from '../testing/context.js'
import { calendarDay } from './index.js'

const BOOT = 120_000

function schemaConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    lists: {
      Event: {
        fields: { startsOn: calendarDay({ validation: { isRequired: true } }) },
        access: { operation: { query: () => true, create: () => true, update: () => true } },
      },
    },
  }
}

describe('calendarDay across the field/column boundary (#1437)', () => {
  let harness: TestContext
  const originalTz = process.env.TZ

  beforeAll(async () => {
    harness = await createTestContext(schemaConfig(), null)
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ
    else process.env.TZ = originalTz
  })

  for (const tz of ['UTC', 'America/Los_Angeles']) {
    test(`create+read round-trips '2025-01-15' with no drift under TZ=${tz}`, async () => {
      process.env.TZ = tz

      const created = await harness.context.db.Event.create({
        data: { startsOn: '2025-01-15' },
      })
      expect(created?.startsOn).toBe('2025-01-15')

      const read = await harness.context.db.Event.where({
        id: { equals: String(created!.id) },
      }).first()
      expect(read?.startsOn).toBe('2025-01-15')
    })
  }

  test('filters on the exact stored day', async () => {
    const created = await harness.context.db.Event.create({ data: { startsOn: '2025-06-01' } })
    expect(created).not.toBeNull()

    const match = await harness.context.db.Event.where({
      startsOn: { equals: '2025-06-01' },
    }).first()
    expect(match?.id).toBe(created!.id)

    const miss = await harness.context.db.Event.where({
      startsOn: { equals: '2025-06-02' },
    }).first()
    expect(miss).toBeNull()
  })
})
