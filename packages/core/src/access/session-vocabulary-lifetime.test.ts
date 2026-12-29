import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { AccessContext, Session } from './types.js'
import type { AccessAnswer } from './session-vocabulary.js'
import { engineContextOf, type AnyStackContext } from '../context/engine-context.js'
import { processLifetimeContext } from '../context/process-lifetime.js'
import { checkbox, text, virtual } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000
const HANG = 5_000

let gateAsks = 0
let promotionAsks = 0

const openOperations = {
  query: () => true,
  create: () => true,
  update: () => true,
  delete: () => true,
}

async function signupOpen(context: AccessContext): Promise<boolean> {
  gateAsks += 1
  const open = await context.db.Toggle.where({ open: { equals: true } }).all()
  return open.length > 0
}

async function isPromoted(session: Session | null, context: AccessContext): Promise<boolean> {
  promotionAsks += 1
  const memberId = session?.memberId
  if (typeof memberId !== 'string') return false
  const member = await context.db.Member.where({ id: { equals: memberId } }).first()
  return member?.role === 'admin'
}

let watching = false
let watched: AccessContext | undefined
let seen: AccessAnswer[] = []
let compensateMember: string | undefined

async function askPromoted(context: AccessContext | undefined): Promise<void> {
  if (!watching || context === undefined) return
  const answer = await context._sessionVocabularyQuestions?.('Promoted')?.operation('create')
  seen.push(answer ?? 'deny')
}

async function peekLooped(context: AccessContext): Promise<string> {
  const answer = await context._sessionVocabularyQuestions?.('Looped')?.operation('query')
  return answer ?? 'none'
}

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Toggle: {
      fields: { open: checkbox() },
      access: { operation: openOperations },
    },
    Gated: {
      fields: { title: text() },
      access: {
        operation: { query: () => true, create: async ({ context }) => await signupOpen(context) },
      },
    },
    Member: {
      fields: { name: text({ validation: { isRequired: true } }), role: text() },
      access: { operation: openOperations },
      hooks: {
        beforeOperation: async ({ context }) => await askPromoted(context),
        afterOperation: async ({ context }) => await askPromoted(context),
        afterTransaction: async () => await askPromoted(watched),
      },
    },
    Compensating: {
      fields: { title: text() },
      access: { operation: openOperations },
      hooks: {
        afterTransaction: async ({ status, context }) => {
          if (status !== 'rolled-back' || compensateMember === undefined) return
          await context.db.Member.update({
            where: { id: compensateMember },
            data: { role: 'admin' },
          })
        },
      },
    },
    Vanishing: {
      fields: { title: text() },
      access: { operation: openOperations },
      hooks: {
        beforeOperation: async (args) => {
          if (args.operation !== 'update') return
          await args.context.db.Vanishing.delete({ where: { id: args.item.id } })
        },
      },
    },
    Promoted: {
      fields: { title: text() },
      access: {
        operation: {
          query: () => true,
          create: async ({ session, context }) => await isPromoted(session, context),
        },
      },
    },
    Locked: {
      fields: { title: text() },
      access: { operation: { query: () => true, create: () => true, update: () => false } },
    },
    Reader: {
      fields: {
        title: text(),
        peek: virtual({
          type: 'string',
          hooks: { resolveOutput: async ({ context }) => await peekLooped(context) },
        }),
      },
      access: { operation: openOperations },
    },
    Promoter: {
      fields: {
        title: text(),
        promoted: virtual({
          type: 'string',
          hooks: {
            resolveOutput: async ({ context }) => {
              const memberId = context.session?.memberId
              if (typeof memberId !== 'string') return 'nobody'
              await context.db.Member.update({ where: { id: memberId }, data: { role: 'admin' } })
              return memberId
            },
          },
        }),
      },
      access: { operation: openOperations },
    },
    Looped: {
      fields: { title: text() },
      access: {
        operation: {
          query: async ({ context }) => (await context.db.Reader.all()).length > 0,
        },
      },
    },
  },
}

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase(config)
}, BOOT)

afterAll(async () => {
  await database?.close()
})

beforeEach(async () => {
  gateAsks = 0
  promotionAsks = 0
  watching = false
  watched = undefined
  seen = []
  compensateMember = undefined
  vi.restoreAllMocks()
  const sudo = database.context(null).sudo()
  for (const row of await sudo.db.Toggle.all())
    await sudo.db.Toggle.delete({ where: { id: row.id } })
})

async function operationOf(
  context: AnyStackContext | AccessContext,
  listKey: string,
  operation: 'query' | 'create',
): Promise<AccessAnswer> {
  const engine = 'ormHandle' in context ? context : engineContextOf(context)
  const vocabulary = await engine._sessionVocabulary?.(listKey)
  if (vocabulary === undefined || vocabulary === null) {
    throw new Error(`No session vocabulary for "${listKey}"`)
  }
  return vocabulary.operations[operation]
}

async function openSignup(): Promise<void> {
  await database
    .context(null)
    .sudo()
    .db.Toggle.create({ data: { open: true } })
}

async function newMember(role: string): Promise<{ id: string; session: Session }> {
  const member = await database
    .context(null)
    .sudo()
    .db.Member.create({ data: { name: 'm', role } })
  if (member === null || typeof member.id !== 'string') throw new Error('member not created')
  return { id: member.id, session: { memberId: member.id } }
}

function withinHang<T>(pending: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const hung = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('the vocabulary waited on itself')), HANG)
  })
  return Promise.race([pending, hung]).finally(() => clearTimeout(timer))
}

describe('the process-lifetime context', () => {
  test(
    'answers a data-dependent rule afresh on every ask',
    async () => {
      const raw = processLifetimeContext(database.context(null))

      expect(await operationOf(raw, 'Gated', 'create')).toBe('deny')
      await openSignup()
      expect(await operationOf(raw, 'Gated', 'create')).toBe('allow')
      expect(gateAsks).toBe(2)
    },
    BOOT,
  )

  test(
    'leaves a context that carries no config as it was',
    async () => {
      const context = database.context(null)
      const engine = engineContextOf(context)
      const kept = engine._sessionVocabulary
      engine._config = undefined

      expect(processLifetimeContext(context)).toBe(context)
      expect(engine._sessionVocabulary).toBe(kept)
    },
    BOOT,
  )

  test(
    'a request context keeps its answer until it writes',
    async () => {
      const context = database.context(null)

      expect(await operationOf(context, 'Gated', 'create')).toBe('deny')
      await openSignup()
      expect(await operationOf(context, 'Gated', 'create')).toBe('deny')
      expect(gateAsks).toBe(1)
    },
    BOOT,
  )
})

describe('a write through a context', () => {
  test(
    'promoting a role inside a transaction is reflected on the next ask, there and after commit',
    async () => {
      const { id, session } = await newMember('member')
      const context = database.context(session)

      expect(await operationOf(context, 'Promoted', 'create')).toBe('deny')
      await context.transaction(async (tx) => {
        expect(await operationOf(tx, 'Promoted', 'create')).toBe('deny')
        expect(await tx.db.Member.update({ where: { id }, data: { role: 'admin' } })).not.toBeNull()
        expect(await operationOf(tx, 'Promoted', 'create')).toBe('allow')
      })
      expect(await operationOf(context, 'Promoted', 'create')).toBe('allow')
    },
    BOOT,
  )

  test(
    'a write outside a transaction clears the memo of the context it went through',
    async () => {
      const { id, session } = await newMember('member')
      const context = database.context(session)

      expect(await operationOf(context, 'Promoted', 'create')).toBe('deny')
      await context.db.Member.update({ where: { id }, data: { role: 'admin' } })
      expect(await operationOf(context, 'Promoted', 'create')).toBe('allow')
    },
    BOOT,
  )

  test(
    'a write through sudo() clears the memo of the context sudo() was called on',
    async () => {
      const { id, session } = await newMember('member')
      const context = database.context(session)

      expect(await operationOf(context, 'Promoted', 'create')).toBe('deny')
      await context.sudo().db.Member.update({ where: { id }, data: { role: 'admin' } })
      expect(await operationOf(context, 'Promoted', 'create')).toBe('allow')
    },
    BOOT,
  )

  test(
    'a denied write invalidates nothing',
    async () => {
      const { session } = await newMember('member')
      const context = database.context(session)
      const locked = await database.context(null).db.Locked.create({ data: { title: 'x' } })
      if (locked === null) throw new Error('locked row not created')

      await operationOf(context, 'Promoted', 'create')
      expect(
        await context.db.Locked.update({ where: { id: locked.id }, data: { title: 'y' } }),
      ).toBeNull()
      await operationOf(context, 'Promoted', 'create')
      expect(promotionAsks).toBe(1)
    },
    BOOT,
  )

  test(
    'a failed write invalidates nothing',
    async () => {
      const { session } = await newMember('member')
      const context = database.context(session)

      await operationOf(context, 'Promoted', 'create')
      await expect(context.db.Member.create({ data: { role: 'admin' } })).rejects.toThrow()
      await operationOf(context, 'Promoted', 'create')
      expect(promotionAsks).toBe(1)
    },
    BOOT,
  )

  test(
    'a transaction that rolls back leaves the outer memo as it was',
    async () => {
      const { id, session } = await newMember('member')
      const context = database.context(session)

      await operationOf(context, 'Promoted', 'create')
      await expect(
        context.transaction(async (tx) => {
          await tx.db.Member.update({ where: { id }, data: { role: 'admin' } })
          throw new Error('roll back')
        }),
      ).rejects.toThrow('roll back')
      expect(await operationOf(context, 'Promoted', 'create')).toBe('deny')
      expect(promotionAsks).toBe(1)
    },
    BOOT,
  )

  test(
    'a write made by a resolveOutput hook clears the memo of the context that read',
    async () => {
      await database.context(null).db.Promoter.create({ data: { title: 'p' } })
      const { session } = await newMember('user')
      const context = database.context(session)
      expect(await operationOf(context, 'Promoted', 'create')).toBe('deny')

      await context.db.Promoter.all()

      expect(await operationOf(context, 'Promoted', 'create')).toBe('allow')
    },
    BOOT,
  )
})

describe('a hook asking after the write that promoted the role', () => {
  test(
    'afterOperation sees the promotion its own beforeOperation could not',
    async () => {
      const { id, session } = await newMember('member')
      const context = database.context(session)

      watching = true
      await context.db.Member.update({ where: { id }, data: { role: 'admin' } })
      watching = false
      expect(seen).toEqual(['deny', 'allow'])
    },
    BOOT,
  )

  test(
    'a delete’s afterOperation sees the revocation its own beforeOperation could not',
    async () => {
      const { id, session } = await newMember('admin')
      const context = database.context(session)

      watching = true
      expect(await context.db.Member.delete({ where: { id } })).not.toBeNull()
      watching = false
      expect(seen).toEqual(['allow', 'deny'])
    },
    BOOT,
  )

  test(
    'afterTransaction of a root write sees it through the context the write was issued with',
    async () => {
      const { id, session } = await newMember('member')
      const context = database.context(session)
      expect(await operationOf(context, 'Promoted', 'create')).toBe('deny')

      watched = engineContextOf(context)
      watching = true
      await context.db.Member.update({ where: { id }, data: { role: 'admin' } })
      watching = false
      watched = undefined
      expect(seen).toEqual(['deny', 'allow', 'allow'])
    },
    BOOT,
  )

  test(
    'a deferred afterTransaction sees it through the transaction’s opener',
    async () => {
      const { id, session } = await newMember('member')
      const context = database.context(session)
      expect(await operationOf(context, 'Promoted', 'create')).toBe('deny')

      watched = engineContextOf(context)
      await context.transaction(async (tx) => {
        await tx.db.Member.update({ where: { id }, data: { role: 'admin' } })
        watching = true
      })
      watching = false
      watched = undefined
      expect(seen).toEqual(['allow'])
    },
    BOOT,
  )
})

describe('a compensating write after a rollback', () => {
  test(
    'clears the memo of the transaction’s opener',
    async () => {
      const { id, session } = await newMember('member')
      const context = database.context(session)
      expect(await operationOf(context, 'Promoted', 'create')).toBe('deny')

      compensateMember = id
      await expect(
        context.transaction(async (tx) => {
          await tx.db.Compensating.create({ data: { title: 'c' } })
          throw new Error('roll back')
        }),
      ).rejects.toThrow('roll back')
      expect(await operationOf(context, 'Promoted', 'create')).toBe('allow')
    },
    BOOT,
  )
})

describe('an abandoned write', () => {
  test(
    'answers null and invalidates nothing',
    async () => {
      const { session } = await newMember('member')
      const context = database.context(session)
      const row = await context.db.Vanishing.create({ data: { title: 'v' } })
      if (row === null) throw new Error('row not created')

      await operationOf(context, 'Promoted', 'create')
      expect(
        await context.db.Vanishing.update({ where: { id: row.id }, data: { title: 'w' } }),
      ).toBeNull()
      await operationOf(context, 'Promoted', 'create')
      expect(promotionAsks).toBe(1)
    },
    BOOT,
  )
})

describe('a resolveOutput hook asking the answer its own read is resolving', () => {
  test(
    'gets an answer instead of waiting on itself',
    async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      await withinHang(database.context(null).db.Reader.create({ data: { title: 'r' } }))
      const context = database.context(null)

      expect(await withinHang(operationOf(context, 'Looped', 'query'))).toBe('allow')
    },
    BOOT,
  )

  test(
    'outside that resolution, shares the answer its read context settled',
    async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      await withinHang(database.context(null).db.Reader.create({ data: { title: 'r' } }))
      const context = database.context(null)

      const answer = await operationOf(context, 'Looped', 'query')
      const rows = await context.db.Reader.all()
      expect(rows.map((row) => row.peek)).toEqual(rows.map(() => answer))
    },
    BOOT,
  )
})
