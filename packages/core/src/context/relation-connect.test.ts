import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import pg from 'pg'
import type { AccessControlledDB, Session } from '../access/index.js'
import type { PrismaFilter } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, ormClientFor, type TestContext } from '../testing/context.js'
import { createPlanRecorder } from '../testing/plans.js'
import type { StackContext } from '../types/context.js'
import { getContext } from './index.js'
import {
  ConflictingRelationInputError,
  MalformedForeignKeyInputError,
  MalformedRelationInputError,
  NonOwningRelationInputError,
} from './relationship-input.js'

const BOOT = 120_000

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

function schemaConfig(authorQuery: () => boolean | PrismaFilter = () => true): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Author: {
        fields: { name: text(), posts: relationship({ ref: 'Post.author', many: true }) },
        access: { operation: { ...OPEN, query: authorQuery } },
      },
      Post: {
        fields: { title: text(), author: relationship({ ref: 'Author.posts' }) },
        access: { operation: OPEN },
      },
    },
  }
}

async function storedLinks(url: string): Promise<Array<{ title: string; author: string | null }>> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const result = await client.query(
      'select "title", "authorId" as "author" from "public"."Post" order by "title"',
    )
    return result.rows.map((row: { title: string; author: string | null }) => ({
      title: row.title,
      author: row.author,
    }))
  } finally {
    await client.end()
  }
}

const ABSENT_ID = '00000000-0000-7000-8000-000000000000'

describe('connect on the foreign-key-owning field', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(schemaConfig(), { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  function contextAt(
    config: OpenSaasConfig,
    session: Session | null,
  ): StackContext<AccessControlledDB> {
    const orm = ormClientFor(harness.data, harness.client.orm)
    return getContext(config, orm, session, undefined, false, undefined, undefined, harness.client)
  }

  async function seedAuthor(name: string): Promise<string> {
    const author = await harness.context.db.Author.create({ data: { name } })
    return String(author?.id)
  }

  test(
    'connect to a readable target writes the foreign key',
    async () => {
      const authorId = await seedAuthor('ada')

      const created = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: authorId } } },
      })

      expect(created).toMatchObject({ title: 'ship it' })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: authorId }])
    },
    BOOT,
  )

  test(
    'null on the same field clears the foreign key without touching the row',
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: authorId } } },
      })

      const updated = await harness.context.db.Post.update({
        where: { id: String(post?.id) },
        data: { author: null },
      })

      expect(updated).toMatchObject({ title: 'ship it' })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: null }])
    },
    BOOT,
  )

  test(
    'an unreadable target and an absent one are the same answer',
    async () => {
      const visible = await seedAuthor('visible')
      const hidden = await seedAuthor('hidden')

      const scoped = contextAt(
        schemaConfig(() => ({ name: { equals: 'visible' } })),
        { userId: 'u1' },
      )

      expect(
        await scoped.db.Post.create({
          data: { title: 'seen', author: { connect: { id: visible } } },
        }),
      ).toMatchObject({ title: 'seen' })

      let unreadableError: unknown
      let absentError: unknown
      const unreadable = await scoped.db.Post.create({
        data: { title: 'hidden', author: { connect: { id: hidden } } },
      }).catch((error: unknown) => {
        unreadableError = error
        return 'threw' as const
      })
      const absent = await scoped.db.Post.create({
        data: { title: 'absent', author: { connect: { id: ABSENT_ID } } },
      }).catch((error: unknown) => {
        absentError = error
        return 'threw' as const
      })

      expect(unreadable).toBeNull()
      expect(unreadableError).toBeUndefined()
      expect(absent).toEqual(unreadable)
      expect(absentError).toEqual(unreadableError)

      expect(await storedLinks(harness.url)).toEqual([{ title: 'seen', author: visible }])
    },
    BOOT,
  )

  test(
    'a hard-denied target list is not linkable, and answers as an absent target does',
    async () => {
      const authorId = await seedAuthor('ada')
      const denied = contextAt(
        schemaConfig(() => false),
        { userId: 'u1' },
      )

      const unreadable = await denied.db.Post.create({
        data: { title: 'denied', author: { connect: { id: authorId } } },
      })
      expect(unreadable).toBeNull()

      const absent = await denied.db.Post.create({
        data: { title: 'absent', author: { connect: { id: ABSENT_ID } } },
      })
      expect(absent).toEqual(unreadable)
      expect(await storedLinks(harness.url)).toEqual([])

      expect(
        await harness.context.db.Post.create({
          data: { title: 'seen', author: { connect: { id: authorId } } },
        }),
      ).toMatchObject({ title: 'seen' })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'seen', author: authorId }])
    },
    BOOT,
  )

  test(
    'connect through the inverse field is refused, and nothing is written',
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({ data: { title: 'ship it' } })

      await expect(
        harness.context.db.Author.update({
          where: { id: authorId },
          data: { posts: { connect: { id: String(post?.id) } } },
        }),
      ).rejects.toBeInstanceOf(NonOwningRelationInputError)

      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: null }])
    },
    BOOT,
  )

  test(
    'a connect the field-level write gate denies never links the row',
    async () => {
      const authorId = await seedAuthor('ada')
      const gated = contextAt(
        {
          ...schemaConfig(),
          lists: {
            ...schemaConfig().lists,
            Post: {
              fields: {
                title: text(),
                author: relationship({
                  ref: 'Author.posts',
                  access: { create: () => false, update: () => false },
                }),
              },
              access: { operation: OPEN },
            },
          },
        },
        { userId: 'u1' },
      )

      await expect(
        gated.db.Post.create({ data: { title: 't', author: { connect: { id: authorId } } } }),
      ).rejects.toThrow('Cannot create "author": field-level access denied.')

      expect(await storedLinks(harness.url)).toEqual([])
    },
    BOOT,
  )
})

describe('the foreign-key column, spelled without the relationship field', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(schemaConfig(), { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  function contextAt(
    config: OpenSaasConfig,
    session: Session | null,
  ): StackContext<AccessControlledDB> {
    const orm = ormClientFor(harness.data, harness.client.orm)
    return getContext(config, orm, session, undefined, false, undefined, undefined, harness.client)
  }

  async function seedAuthor(name: string): Promise<string> {
    const author = await harness.context.db.Author.create({ data: { name } })
    return String(author?.id)
  }

  test(
    'a readable target still links through the column',
    async () => {
      const authorId = await seedAuthor('ada')

      const created = await harness.context.db.Post.create({
        data: { title: 'ship it', authorId },
      })

      expect(created).toMatchObject({ title: 'ship it' })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: authorId }])
    },
    BOOT,
  )

  test(
    'null on the column clears the edge without a reachability query',
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({ data: { title: 'ship it', authorId } })

      const updated = await harness.context.db.Post.update({
        where: { id: String(post?.id) },
        data: { authorId: null },
      })

      expect(updated).toMatchObject({ title: 'ship it' })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: null }])
    },
    BOOT,
  )

  test(
    'an unreadable target, an absent target and the connect spelling are one answer',
    async () => {
      const visible = await seedAuthor('visible')
      const hidden = await seedAuthor('hidden')

      const scoped = contextAt(
        schemaConfig(() => ({ name: { equals: 'visible' } })),
        { userId: 'u1' },
      )

      expect(
        await scoped.db.Post.create({ data: { title: 'seen', authorId: visible } }),
      ).toMatchObject({ title: 'seen' })

      const faults = new Map<string, unknown>()
      const answer = async (title: string, data: Record<string, unknown>): Promise<unknown> =>
        scoped.db.Post.create({ data: { title, ...data } }).catch((fault: unknown) => {
          faults.set(title, fault)
          return 'threw' as const
        })

      const throughConnect = await answer('connect', { author: { connect: { id: hidden } } })
      const throughColumn = await answer('column', { authorId: hidden })
      const absentColumn = await answer('absent', { authorId: ABSENT_ID })

      expect(throughConnect).toBeNull()
      expect(throughColumn).toEqual(throughConnect)
      expect(absentColumn).toEqual(throughColumn)
      expect([...faults.keys()]).toEqual([])

      expect(await storedLinks(harness.url)).toEqual([{ title: 'seen', author: visible }])
    },
    BOOT,
  )

  test(
    'a hard-denied target list is not linkable through the column either',
    async () => {
      const authorId = await seedAuthor('ada')
      const denied = contextAt(
        schemaConfig(() => false),
        { userId: 'u1' },
      )

      const faults: unknown[] = []
      const answer = async (title: string, data: Record<string, unknown>): Promise<unknown> =>
        denied.db.Post.create({ data: { title, ...data } }).catch((fault: unknown) => {
          faults.push(fault)
          return 'threw' as const
        })

      const throughColumn = await answer('denied', { authorId })
      const throughConnect = await answer('denied', { author: { connect: { id: authorId } } })
      const absent = await answer('absent', { authorId: ABSENT_ID })

      expect(faults).toEqual([])
      expect(throughColumn).toBeNull()
      expect(throughConnect).toEqual(throughColumn)
      expect(absent).toEqual(throughColumn)
      expect(await storedLinks(harness.url)).toEqual([])

      expect(
        await harness.context.db.Post.create({ data: { title: 'seen', authorId } }),
      ).toMatchObject({ title: 'seen' })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'seen', author: authorId }])
    },
    BOOT,
  )

  test(
    'an update that re-points the column is scoped the same way',
    async () => {
      const visible = await seedAuthor('visible')
      const hidden = await seedAuthor('hidden')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', authorId: visible },
      })

      const scoped = contextAt(
        schemaConfig(() => ({ name: { equals: 'visible' } })),
        { userId: 'u1' },
      )

      expect(
        await scoped.db.Post.update({
          where: { id: String(post?.id) },
          data: { authorId: hidden },
        }),
      ).toBeNull()
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: visible }])

      expect(
        await scoped.db.Post.update({
          where: { id: String(post?.id) },
          data: { authorId: visible },
        }),
      ).toMatchObject({ title: 'ship it' })
    },
    BOOT,
  )

  test(
    'the owning field write gate still refuses the column, ahead of reachability',
    async () => {
      const authorId = await seedAuthor('ada')
      const base = schemaConfig()
      const gated = contextAt(
        {
          ...base,
          lists: {
            ...base.lists,
            Post: {
              fields: {
                title: text(),
                author: relationship({
                  ref: 'Author.posts',
                  access: { create: () => false, update: () => false },
                }),
              },
              access: { operation: OPEN },
            },
          },
        },
        { userId: 'u1' },
      )

      await expect(gated.db.Post.create({ data: { title: 't', authorId } })).rejects.toThrow(
        'Cannot create "author" (via column "authorId"): field-level access denied.',
      )

      expect(await storedLinks(harness.url)).toEqual([])
    },
    BOOT,
  )

  test(
    'a wrapper the surface does not lower is refused rather than written unchecked',
    async () => {
      const authorId = await seedAuthor('ada')

      await expect(
        harness.context.db.Post.create({ data: { title: 't', authorId: { set: authorId } } }),
      ).rejects.toBeInstanceOf(MalformedForeignKeyInputError)

      expect(await storedLinks(harness.url)).toEqual([])
    },
    BOOT,
  )

  test(
    'a malformed column is refused before any hook runs, exactly as the field spelling is',
    async () => {
      const fired: string[] = []
      const base = schemaConfig()
      const traced = contextAt(
        {
          ...base,
          lists: {
            ...base.lists,
            Post: {
              fields: { title: text(), author: relationship({ ref: 'Author.posts' }) },
              access: { operation: OPEN },
              hooks: {
                beforeTransaction: async (): Promise<void> => {
                  fired.push('beforeTransaction')
                },
                resolveInput: ({ resolvedData }) => {
                  fired.push('resolveInput')
                  return resolvedData
                },
                afterTransaction: async (): Promise<void> => {
                  fired.push('afterTransaction')
                },
              },
            },
          },
        },
        { userId: 'u1' },
      )

      await expect(
        traced.db.Post.create({ data: { title: 't', authorId: { set: 'a1' } } }),
      ).rejects.toBeInstanceOf(MalformedForeignKeyInputError)
      expect(fired).toEqual([])

      await expect(
        traced.db.Post.create({ data: { title: 't', author: {} } }),
      ).rejects.toBeInstanceOf(MalformedRelationInputError)
      expect(fired).toEqual([])

      expect(await storedLinks(harness.url)).toEqual([])
    },
    BOOT,
  )

  test(
    'a payload spelling one edge both ways is refused rather than silently resolved',
    async () => {
      const visible = await seedAuthor('visible')
      const hidden = await seedAuthor('hidden')

      const scoped = contextAt(
        schemaConfig(() => ({ name: { equals: 'visible' } })),
        { userId: 'u1' },
      )

      await expect(
        scoped.db.Post.create({
          data: { title: 'both', author: { connect: { id: visible } }, authorId: hidden },
        }),
      ).rejects.toBeInstanceOf(ConflictingRelationInputError)

      await expect(
        scoped.db.Post.create({
          data: { title: 'both', authorId: hidden, author: { connect: { id: visible } } },
        }),
      ).rejects.toBeInstanceOf(ConflictingRelationInputError)

      await expect(
        scoped.db.Post.create({
          data: { title: 'both', author: { connect: { id: visible } }, authorId: visible },
        }),
      ).rejects.toThrow(/"author".+"authorId"/s)

      expect(await storedLinks(harness.url)).toEqual([])

      expect(
        await scoped.db.Post.create({
          data: { title: 'one', author: { connect: { id: visible } } },
        }),
      ).toMatchObject({ title: 'one' })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'one', author: visible }])
    },
    BOOT,
  )

  test(
    'a caller the operation gate denies gets the silent null, not the payload refusal',
    async () => {
      const authorId = await seedAuthor('ada')
      const base = schemaConfig()
      const denied = contextAt(
        {
          ...base,
          lists: {
            ...base.lists,
            Post: {
              fields: { title: text(), author: relationship({ ref: 'Author.posts' }) },
              access: { operation: { ...OPEN, create: () => false } },
            },
          },
        },
        { userId: 'u1' },
      )

      const faults: unknown[] = []
      const answer = await denied.db.Post.create({
        data: { title: 'both', author: { connect: { id: authorId } }, authorId },
      }).catch((fault: unknown) => {
        faults.push(fault)
        return 'threw' as const
      })

      expect(faults).toEqual([])
      expect(answer).toBeNull()
      expect(await storedLinks(harness.url)).toEqual([])
    },
    BOOT,
  )

  test(
    'sudo answers the same way for both spellings',
    async () => {
      const hidden = await seedAuthor('hidden')
      const sudo = contextAt(
        schemaConfig(() => false),
        { userId: 'u1' },
      ).sudo()

      expect(
        await sudo.db.Post.create({ data: { title: 'column', authorId: hidden } }),
      ).toMatchObject({ title: 'column' })
      expect(
        await sudo.db.Post.create({
          data: { title: 'connect', author: { connect: { id: hidden } } },
        }),
      ).toMatchObject({ title: 'connect' })

      const faults: unknown[] = []
      const absent = async (data: Record<string, unknown>): Promise<unknown> =>
        sudo.db.Post.create({ data: { title: 'absent', ...data } }).catch((fault: unknown) => {
          faults.push(fault)
          return 'threw' as const
        })

      const absentColumn = await absent({ authorId: ABSENT_ID })
      const absentConnect = await absent({ author: { connect: { id: ABSENT_ID } } })
      expect(absentColumn).toBeNull()
      expect(absentConnect).toEqual(absentColumn)
      expect(faults).toEqual([])

      expect(await storedLinks(harness.url)).toEqual([
        { title: 'column', author: hidden },
        { title: 'connect', author: hidden },
      ])
    },
    BOOT,
  )
})

describe('the statements a connect issues', () => {
  let harness: TestContext
  const recorder = createPlanRecorder()

  beforeAll(async () => {
    harness = await createTestContext(
      schemaConfig(),
      { userId: 'u1' },
      {
        middleware: [recorder.middleware],
      },
    )
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  test(
    'the reachability query runs before the foreign-key write, both inside the origin',
    async () => {
      const author = await harness.context.db.Author.create({ data: { name: 'ada' } })

      recorder.clear()
      await harness.context.db.Post.create({
        data: { title: 't', author: { connect: { id: String(author?.id) } } },
      })

      const kinds = recorder.plans.map((plan) => plan.kind)
      expect(kinds).toEqual(['select', 'insert'])
      expect(recorder.plans.map((plan) => plan.origin)).toEqual(['engine', 'engine'])
    },
    BOOT,
  )

  test(
    'the column spelling issues the same two statements, in the same order',
    async () => {
      const author = await harness.context.db.Author.create({ data: { name: 'ada' } })

      recorder.clear()
      await harness.context.db.Post.create({ data: { title: 't', authorId: String(author?.id) } })

      expect(recorder.plans.map((plan) => plan.kind)).toEqual(['select', 'insert'])
      expect(recorder.plans.map((plan) => plan.origin)).toEqual(['engine', 'engine'])
    },
    BOOT,
  )
})
