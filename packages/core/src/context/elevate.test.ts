import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { AccessContext } from '../access/types.js'
import { integer, relationship, text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { elevate, ElevateContextError } from './elevate.js'
import { isSudo } from '../access/is-sudo.js'

const BOOT = 120_000

const seen: Record<string, unknown> = {}
let failAfter = false
let hookContext: AccessContext | undefined

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Project: {
      fields: {
        name: text(),
        ownerId: text(),
        tasks: relationship({ ref: 'Task.project', many: true }),
      },
      access: {
        operation: {
          query: async ({ session, context }) => {
            if (!session) return false
            const mine = await elevate(context)
              .db.Task.where({ assigneeId: { equals: String(session.userId) } })
              .all()
            return { id: { in: mine.map((task) => String(task.projectId)) } }
          },
          create: () => true,
          delete: () => true,
          update: () => true,
        },
      },
      hooks: {
        validate: async ({ context, operation, item, addValidationError }) => {
          if (operation !== 'delete') return
          const open = await elevate(context)
            .db.Task.where({ project: { some: { id: { equals: item.id } } } })
            .all()
          if (open.length > 0) addValidationError('The project still has tasks')
        },
        beforeOperation: async ({ context }) => {
          hookContext = context
          seen.locked = (await elevate(context).db.Audit.forUpdate().all()).length
        },
        afterOperation: async ({ context, operation, ...rest }) => {
          if (operation !== 'create') return
          const elevated = elevate(context)
          seen.uncommitted = (await elevated.db.Project.all()).length
          seen.callerSees = (await context.db.Project.all()).length
          seen.transaction = elevated.transactionId === context.transactionId
          seen.session = elevated.session === context.session
          seen.sudo = [isSudo(elevated), isSudo(context)]
          await elevated.db.Audit.create({ data: { note: 'made', count: 1 } })
          if (failAfter) throw new Error('undo it all')
          return void rest
        },
        afterTransaction: async ({ context, status }) => {
          if (status === 'committed') seen.settled = (await elevate(context).db.Audit.all()).length
        },
      },
    },
    Task: {
      fields: {
        assigneeId: text(),
        project: relationship({ ref: 'Project.tasks' }),
      },
      access: {
        operation: {
          query: ({ session }) =>
            session
              ? { project: { some: { ownerId: { equals: String(session.userId) } } } }
              : false,
        },
      },
    },
    Audit: {
      fields: { note: text(), count: integer() },
      access: { operation: { query: () => false, create: () => false } },
    },
  },
}

describe('elevate', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(config)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    await database.truncate()
    for (const key of Object.keys(seen)) delete seen[key]
    failAfter = false
  })

  const signedIn = () => database.context({ userId: 'u1' })
  const everything = () => signedIn().sudo().db

  test('a hook reads its own uncommitted write past the caller’s access', async () => {
    await signedIn().db.Project.create({ data: { name: 'p', ownerId: 'u2' } })

    expect(seen).toMatchObject({
      uncommitted: 1,
      callerSees: 0,
      transaction: true,
      session: true,
      sudo: [true, false],
    })
  })

  test('an elevated write in a hook commits and rolls back with the write that ran it', async () => {
    await signedIn().db.Project.create({ data: { name: 'p', ownerId: 'u2' } })
    expect(await everything().Audit.all()).toHaveLength(1)

    failAfter = true
    await expect(
      signedIn().db.Project.create({ data: { name: 'q', ownerId: 'u2' } }),
    ).rejects.toThrow('undo it all')
    expect(await everything().Audit.all()).toHaveLength(1)
  })

  test('an elevated read in a hook takes row locks', async () => {
    await everything().Audit.create({ data: { note: 'held', count: 0 } })
    await signedIn().db.Project.create({ data: { name: 'p', ownerId: 'u2' } })
    expect(seen.locked).toBe(1)
  })

  test('afterTransaction elevates after the transaction has settled', async () => {
    await signedIn().db.Project.create({ data: { name: 'p', ownerId: 'u2' } })
    expect(seen.settled).toBe(1)
  })

  test('an integrity check sees the dependants the caller may not', async () => {
    const project = await everything().Project.create({ data: { name: 'p', ownerId: 'u2' } })
    await everything().Task.create({
      data: { assigneeId: 'u1', project: { connect: { id: project?.id } } },
    })
    expect(await signedIn().db.Task.all()).toHaveLength(0)
    await expect(signedIn().db.Project.delete({ where: { id: project?.id } })).rejects.toThrow(
      'The project still has tasks',
    )
  })

  test('an access rule resolves ids through an elevated read where two lists scope each other', async () => {
    const mine = await everything().Project.create({ data: { name: 'mine', ownerId: 'u2' } })
    await everything().Project.create({ data: { name: 'other', ownerId: 'u2' } })
    await everything().Task.create({
      data: { assigneeId: 'u1', project: { connect: { id: mine?.id } } },
    })
    const rows = await signedIn().db.Project.all()
    expect(rows.map((row) => row.name)).toEqual(['mine'])
  })

  test('the StackContext an application holds is refused and pointed at sudo()', () => {
    const elevateAnything: (context: AccessContext) => unknown = elevate
    const context = database.context(null)
    expect(() => Reflect.apply(elevateAnything, undefined, [context])).toThrow(ElevateContextError)
    expect(() => Reflect.apply(elevateAnything, undefined, [context])).toThrow('context.sudo()')
  })

  test('a hook context used after its transaction settled stays refused', async () => {
    await signedIn().db.Project.create({ data: { name: 'p', ownerId: 'u2' } })
    const kept = hookContext
    if (kept === undefined) throw new Error('no hook ran')
    await expect(async () => elevate(kept).db.Audit.all()).rejects.toThrow(
      'after the transaction has ended',
    )
  })
})
