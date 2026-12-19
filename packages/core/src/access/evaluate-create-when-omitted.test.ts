import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { FieldAccess } from './types.js'
import { relationship, text } from '../fields/index.js'
import { ValidationError } from '../hooks/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000

const open = { query: () => true, create: () => true, update: () => true, delete: () => true }

function configWith(userAccess: FieldAccess): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    lists: {
      User: { fields: { name: text() }, access: { operation: open } },
      PushSubscription: {
        fields: {
          endpoint: text(),
          user: relationship({ ref: 'User', access: userAccess }),
        },
        access: { operation: open },
      },
    },
  }
}

const connectsOwnUser: FieldAccess = {
  create: ({ session, inputData }) => {
    const user = inputData.user
    return (
      typeof user === 'object' &&
      user !== null &&
      'connect' in user &&
      typeof user.connect === 'object' &&
      user.connect !== null &&
      'id' in user.connect &&
      user.connect.id === session?.userId
    )
  },
}

describe('a field create rule that runs when the field is omitted', () => {
  let database: TestDatabase
  let ownId = ''
  let otherId = ''

  beforeAll(async () => {
    database = await createTestDatabase(
      configWith({ ...connectsOwnUser, evaluateCreateWhenOmitted: true }),
    )
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    await database.truncate()
    const db = database.context().sudo().db
    ownId = String((await db.User.create({ data: { name: 'Me' } }))?.id)
    otherId = String((await db.User.create({ data: { name: 'Them' } }))?.id)
  })

  test(
    'refuses a create that leaves the field out',
    async () => {
      const { db } = database.context({ userId: ownId })
      await expect(db.PushSubscription.create({ data: { endpoint: 'e' } })).rejects.toThrow(
        ValidationError,
      )
      await expect(db.PushSubscription.create({ data: { endpoint: 'e' } })).rejects.toThrow(
        'Cannot create without "user"',
      )
    },
    BOOT,
  )

  test(
    'allows a create that connects the session user',
    async () => {
      const { db } = database.context({ userId: ownId })
      const row = await db.PushSubscription.create({
        data: { endpoint: 'e', user: { connect: { id: ownId } } },
      })
      expect(row).not.toBeNull()
    },
    BOOT,
  )

  test(
    'refuses a create that connects another user',
    async () => {
      const { db } = database.context({ userId: ownId })
      await expect(
        db.PushSubscription.create({ data: { endpoint: 'e', user: { connect: { id: otherId } } } }),
      ).rejects.toThrow(ValidationError)
    },
    BOOT,
  )

  test(
    'lets sudo create without the field',
    async () => {
      const { db } = database.context({ userId: ownId }).sudo()
      const row = await db.PushSubscription.create({ data: { endpoint: 'e' } })
      expect(row).not.toBeNull()
    },
    BOOT,
  )

  test(
    'leaves update alone when the field is not in the payload',
    async () => {
      const { db } = database.context({ userId: ownId })
      const row = await db.PushSubscription.create({
        data: { endpoint: 'e', user: { connect: { id: ownId } } },
      })
      const updated = await db.PushSubscription.update({
        where: { id: String(row?.id) },
        data: { endpoint: 'f' },
      })
      expect(updated).not.toBeNull()
    },
    BOOT,
  )
})

describe('without the opt-in', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(configWith(connectsOwnUser))
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  test(
    'a create that leaves the field out never runs its rule',
    async () => {
      const { db } = database.context({ userId: 'anyone' })
      const row = await db.PushSubscription.create({ data: { endpoint: 'e' } })
      expect(row).not.toBeNull()
    },
    BOOT,
  )
})
