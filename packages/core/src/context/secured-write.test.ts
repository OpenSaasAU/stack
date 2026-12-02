import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import pg from 'pg'
import type { AccessControlledDB, Session } from '../access/index.js'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text, virtual } from '../fields/index.js'
import { createTestContext, ormClientFor, type TestContext } from '../testing/context.js'
import type { StackContext } from '../types/context.js'
import { WriteMatchedNothingError } from '../index.js'
import { getContext } from './index.js'
import {
  MalformedRelationInputError,
  NestedRelationInputError,
  NonOwningRelationInputError,
} from './relationship-input.js'

const BOOT = 120_000

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

function schemaConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Post: {
        fields: { title: text(), authorId: text() },
        access: { operation: OPEN },
      },
    },
  }
}

async function storedAuthorIds(url: string): Promise<Array<string | null>> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const result = await client.query(
      'select "authorId" as "author" from "public"."Post" order by "title"',
    )
    return result.rows.map((row: { author: string | null }) => row.author)
  } finally {
    await client.end()
  }
}

async function storedTitles(url: string): Promise<string[]> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const result = await client.query('select "title" from "public"."Post" order by "title"')
    return result.rows.map((row: { title: string }) => row.title)
  } finally {
    await client.end()
  }
}

describe('the write terminals over a real collection', () => {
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

  test(
    'a created row reads back through the secured read surface',
    async () => {
      const created = await harness.context.db.Post.create({
        data: { title: 'ship it', authorId: 'u1' },
      })

      expect(created).toMatchObject({ title: 'ship it', authorId: 'u1' })

      const read = await harness.context.db.Post.where({ title: 'ship it' }).first()
      expect(read).toMatchObject({ title: 'ship it', authorId: 'u1' })
      expect(read?.id).toBe(created?.id)
      expect(await storedTitles(harness.url)).toEqual(['ship it'])
    },
    BOOT,
  )

  test(
    'a denied create returns null and writes nothing',
    async () => {
      const denied = contextAt(
        {
          ...schemaConfig(),
          lists: {
            Post: {
              fields: { title: text(), authorId: text() },
              access: { operation: { ...OPEN, create: () => false } },
            },
          },
        },
        { userId: 'u1' },
      )

      expect(await denied.db.Post.create({ data: { title: 'ship it' } })).toBeNull()
      expect(await storedTitles(harness.url)).toEqual([])
    },
    BOOT,
  )

  test(
    'update and delete act only on rows the Access Filter admits',
    async () => {
      await harness.context.db.Post.create({ data: { title: 'mine', authorId: 'u1' } })
      await harness.context.db.Post.create({ data: { title: 'theirs', authorId: 'u2' } })

      const mine = await harness.context.db.Post.where({ title: 'mine' }).first()
      const theirs = await harness.context.db.Post.where({ title: 'theirs' }).first()

      const scoped = contextAt(
        {
          ...schemaConfig(),
          lists: {
            Post: {
              fields: { title: text(), authorId: text() },
              access: {
                operation: {
                  query: () => true,
                  create: () => true,
                  update: ({ session }) => ({ authorId: { equals: session?.userId } }),
                  delete: ({ session }) => ({ authorId: { equals: session?.userId } }),
                },
              },
            },
          },
        },
        { userId: 'u1' },
      )

      const updatedMine = await scoped.db.Post.update({
        where: { id: String(mine?.id) },
        data: { title: 'mine, edited' },
      })
      expect(updatedMine).toMatchObject({ title: 'mine, edited' })

      expect(
        await scoped.db.Post.update({
          where: { id: String(theirs?.id) },
          data: { title: 'hijacked' },
        }),
      ).toBeNull()
      expect(await scoped.db.Post.delete({ where: { id: String(theirs?.id) } })).toBeNull()

      expect(await storedTitles(harness.url)).toEqual(['mine, edited', 'theirs'])

      expect(await scoped.db.Post.delete({ where: { id: String(mine?.id) } })).toMatchObject({
        title: 'mine, edited',
      })
      expect(await storedTitles(harness.url)).toEqual(['theirs'])
    },
    BOOT,
  )

  test(
    'a row that leaves the filter mid-transaction is not written',
    async () => {
      const created = await harness.context.db.Post.create({
        data: { title: 'before', authorId: 'u1' },
      })

      const mine = ({ session }: { session: Session | null }) => ({
        authorId: { equals: session?.userId },
      })

      const config: OpenSaasConfig = {
        ...schemaConfig(),
        lists: {
          Post: {
            fields: { title: text(), authorId: text() },
            access: {
              operation: { query: () => true, create: () => true, update: mine, delete: mine },
            },
            hooks: {
              beforeOperation: async (args) => {
                if (args.operation !== 'update') return
                if (args.resolvedData?.title !== 'after') return
                await args.context.db.Post.update({
                  where: { id: String(created?.id) },
                  data: { authorId: 'u2' },
                })
              },
            },
          },
        },
      }

      const scoped = contextAt(config, { userId: 'u1' })
      expect(
        await scoped.db.Post.update({
          where: { id: String(created?.id) },
          data: { title: 'after' },
        }),
      ).toBeNull()

      expect(await storedTitles(harness.url)).toEqual(['before'])
    },
    BOOT,
  )

  test(
    'a write that persisted nothing reports rolled-back to afterTransaction',
    async () => {
      const created = await harness.context.db.Post.create({ data: { title: 'before' } })

      const settled: string[] = []
      const reasons: unknown[] = []
      const config: OpenSaasConfig = {
        ...schemaConfig(),
        lists: {
          Post: {
            fields: { title: text(), authorId: text() },
            access: { operation: OPEN },
            hooks: {
              beforeOperation: async (args) => {
                if (args.operation !== 'update') return
                await args.context.db.Post.delete({ where: { id: String(created?.id) } })
              },
              afterTransaction: async (args) => {
                settled.push(args.status)
                if (args.status === 'rolled-back') reasons.push(args.error)
              },
            },
          },
        },
      }

      const context = contextAt(config, { userId: 'u1' })
      expect(
        await context.db.Post.update({
          where: { id: String(created?.id) },
          data: { title: 'after' },
        }),
      ).toBeNull()

      expect(settled).toEqual(['rolled-back', 'rolled-back'])
      expect(reasons).toHaveLength(2)
      expect(reasons[0]).toBeInstanceOf(WriteMatchedNothingError)
      expect(await storedTitles(harness.url)).toEqual(['before'])
    },
    BOOT,
  )

  test(
    'update and delete by anything but `id` are a loud caller-shape error',
    async () => {
      await harness.context.db.Post.create({ data: { title: 'keep', authorId: 'u1' } })

      await expect(
        harness.context.db.Post.update({ where: { authorId: 'u1' }, data: { title: 'moved' } }),
      ).rejects.toThrow(/requires `where: \{ id \}`/)

      await expect(harness.context.db.Post.delete({ where: { authorId: 'u1' } })).rejects.toThrow(
        /requires `where: \{ id \}`/,
      )

      await expect(
        harness.context.db.Post.update({ where: {}, data: { title: 'moved' } }),
      ).rejects.toThrow(/requires `where: \{ id \}`/)

      await expect(
        harness.context.db.Post.update({ where: { id: undefined }, data: { title: 'moved' } }),
      ).rejects.toThrow(/requires `where: \{ id \}`/)

      expect(await storedTitles(harness.url)).toEqual(['keep'])
    },
    BOOT,
  )

  test(
    'the in-transaction and boundary hooks fire once per write, in order',
    async () => {
      const fired: string[] = []
      const record = (name: string) => async (): Promise<void> => {
        fired.push(name)
      }

      const config: OpenSaasConfig = {
        ...schemaConfig(),
        lists: {
          Post: {
            fields: {
              title: text({
                hooks: {
                  resolveInput: ({ resolvedData, fieldKey }) => {
                    fired.push('field:resolveInput')
                    return resolvedData[fieldKey]
                  },
                  beforeOperation: record('field:beforeOperation'),
                  afterOperation: record('field:afterOperation'),
                },
              }),
              authorId: text(),
            },
            access: { operation: OPEN },
            hooks: {
              beforeTransaction: record('list:beforeTransaction'),
              resolveInput: ({ resolvedData }) => {
                fired.push('list:resolveInput')
                return resolvedData
              },
              validate: record('list:validate'),
              beforeOperation: record('list:beforeOperation'),
              afterOperation: record('list:afterOperation'),
              afterTransaction: record('list:afterTransaction'),
            },
          },
        },
      }

      await contextAt(config, { userId: 'u1' }).db.Post.create({ data: { title: 'once' } })

      expect(fired).toEqual([
        'list:beforeTransaction',
        'list:resolveInput',
        'field:resolveInput',
        'list:validate',
        'field:beforeOperation',
        'list:beforeOperation',
        'list:afterOperation',
        'field:afterOperation',
        'list:afterTransaction',
      ])
    },
    BOOT,
  )

  test(
    'a throwing afterOperation rolls an update back',
    async () => {
      const created = await harness.context.db.Post.create({ data: { title: 'before' } })

      const config: OpenSaasConfig = {
        ...schemaConfig(),
        lists: {
          Post: {
            fields: { title: text(), authorId: text() },
            access: { operation: OPEN },
            hooks: {
              afterOperation: async ({ operation }) => {
                if (operation === 'update') throw new Error('the hook rejected the update')
              },
            },
          },
        },
      }

      await expect(
        contextAt(config, { userId: 'u1' }).db.Post.update({
          where: { id: String(created?.id) },
          data: { title: 'after' },
        }),
      ).rejects.toThrow('the hook rejected the update')

      expect(await storedTitles(harness.url)).toEqual(['before'])
    },
    BOOT,
  )
})

describe('an update whose stored payload is empty', () => {
  let harness: TestContext
  const events: string[] = []

  function emptyUpdateConfig(): OpenSaasConfig {
    return {
      db: { provider: 'postgresql', timestamps: true },
      lists: {
        Post: {
          fields: {
            title: text(),
            note: virtual({
              type: 'string',
              hooks: { resolveInput: async () => undefined, resolveOutput: () => 'v' },
            }),
          },
          access: { operation: OPEN },
          hooks: {
            beforeOperation: async ({ operation }) => {
              events.push(`before.${operation}`)
            },
            afterOperation: async ({ operation }) => {
              events.push(`after.${operation}`)
            },
          },
        },
      },
    }
  }

  beforeAll(async () => {
    harness = await createTestContext(emptyUpdateConfig(), { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
    events.length = 0
  })

  test.each([
    ['an empty payload', {}],
    ['only a virtual field', { note: 'x' }],
    ['only undefined values', { title: undefined }],
  ])(
    'returns the target row for %s and fires afterOperation',
    async (_label, data) => {
      const created = await harness.context.db.Post.create({ data: { title: 'keep' } })
      if (created === null) throw new Error('create was denied')
      events.length = 0

      const updated = await harness.context.db.Post.update({ where: { id: created.id }, data })

      expect(updated).toMatchObject({ id: created.id, title: 'keep' })
      expect(events).toEqual(['before.update', 'after.update'])
      expect(await storedTitles(harness.url)).toEqual(['keep'])
    },
    BOOT,
  )
})

describe('a nested write in a payload is refused', () => {
  let harness: TestContext

  const relationConfig = (create: () => boolean): OpenSaasConfig => ({
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Author: {
        fields: { name: text() },
        access: { operation: OPEN },
      },
      Post: {
        fields: {
          title: text(),
          author: relationship({ ref: 'Author' }),
        },
        access: { operation: { ...OPEN, create } },
      },
    },
  })

  beforeAll(async () => {
    harness = await createTestContext(
      relationConfig(() => true),
      { userId: 'u1' },
    )
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  const NESTED: Record<string, unknown> = {
    create: { create: { name: 'a' } },
    update: { update: { where: { id: 'a1' }, data: { name: 'a' } } },
    delete: { delete: true },
    connectOrCreate: { connectOrCreate: { where: { id: 'a1' }, create: { name: 'a' } } },
    disconnect: { disconnect: true },
    set: { set: [{ id: 'a1' }] },
    updateMany: { updateMany: { where: {}, data: { name: 'a' } } },
    deleteMany: { deleteMany: {} },
  }

  for (const [kind, payload] of Object.entries(NESTED)) {
    test(
      `nested ${kind} is refused, and nothing is written`,
      async () => {
        await expect(
          harness.context.db.Post.create({ data: { title: 't', author: payload } }),
        ).rejects.toBeInstanceOf(NestedRelationInputError)

        await expect(
          harness.context.db.Post.create({ data: { title: 't', author: payload } }),
        ).rejects.toThrow(new RegExp(`\`${kind}\``))

        expect(await storedTitles(harness.url)).toEqual([])
      },
      BOOT,
    )
  }

  test('a relation object carrying no spelling is refused, and nothing is written', async () => {
    await expect(
      harness.context.db.Post.create({ data: { title: 't', author: { connect: undefined } } }),
    ).rejects.toBeInstanceOf(MalformedRelationInputError)

    await expect(
      harness.context.db.Post.create({ data: { title: 't', author: { connect: undefined } } }),
    ).rejects.toThrow(/"Post".+"author"/s)

    expect(await storedTitles(harness.url)).toEqual([])
  })

  test(
    'relation input a resolveInput hook assembles is lowered too',
    async () => {
      const config: OpenSaasConfig = {
        ...relationConfig(() => true),
        lists: {
          ...relationConfig(() => true).lists,
          Post: {
            fields: { title: text(), author: relationship({ ref: 'Author' }) },
            access: { operation: OPEN },
            hooks: {
              resolveInput: ({ resolvedData, context }) => ({
                ...resolvedData,
                author: { connect: { id: context.session?.userId } },
              }),
            },
          },
        },
      }

      const author = await harness.context.db.Author.create({ data: { name: 'a' } })

      const orm = ormClientFor(harness.data, harness.client.orm)
      const context = getContext(
        config,
        orm,
        { userId: String(author?.id) },
        undefined,
        false,
        undefined,
        undefined,
        harness.client,
      )

      expect(await context.db.Post.create({ data: { title: 't' } })).toMatchObject({ title: 't' })
      expect(await storedAuthorIds(harness.url)).toEqual([author?.id])
    },
    BOOT,
  )

  test(
    'a sudo payload naming a synthetic back-relation is refused too',
    async () => {
      const sudo = harness.context.sudo()

      await expect(
        sudo.db.Author.create({
          data: { name: 'a', from_Post_author: { create: { title: 't' } } },
        }),
      ).rejects.toBeInstanceOf(NestedRelationInputError)

      await expect(
        sudo.db.Author.create({
          data: { name: 'a', from_Post_author: { connect: { id: 'p1' } } },
        }),
      ).rejects.toBeInstanceOf(NonOwningRelationInputError)

      expect(await storedTitles(harness.url)).toEqual([])
    },
    BOOT,
  )

  test(
    'a caller with no create access gets the silent denial, not the refusal',
    async () => {
      const orm = ormClientFor(harness.data, harness.client.orm)
      const denied = getContext(
        relationConfig(() => false),
        orm,
        { userId: 'u1' },
        undefined,
        false,
        undefined,
        undefined,
        harness.client,
      )

      expect(
        await denied.db.Post.create({ data: { title: 't', author: { create: { name: 'a' } } } }),
      ).toBeNull()
    },
    BOOT,
  )
})

describe('a field-level refusal never outranks the operation gate', () => {
  let harness: TestContext

  const fieldDeniedConfig = (create: () => boolean): OpenSaasConfig => ({
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Post: {
        fields: {
          title: text(),
          secret: text({ access: { create: () => false, update: () => false } }),
        },
        access: { operation: { ...OPEN, create } },
      },
    },
  })

  beforeAll(async () => {
    harness = await createTestContext(
      fieldDeniedConfig(() => true),
      { userId: 'u1' },
    )
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  test(
    'the field refusal throws for a caller the operation gate admits',
    async () => {
      await expect(
        harness.context.db.Post.create({ data: { title: 't', secret: 's' } }),
      ).rejects.toThrow('Cannot create "secret": field-level access denied.')

      expect(await storedTitles(harness.url)).toEqual([])
    },
    BOOT,
  )

  test(
    'the same payload from an operation-denied caller returns null, naming nothing',
    async () => {
      const orm = ormClientFor(harness.data, harness.client.orm)
      const denied = getContext(
        fieldDeniedConfig(() => false),
        orm,
        { userId: 'u1' },
        undefined,
        false,
        undefined,
        undefined,
        harness.client,
      )

      expect(await denied.db.Post.create({ data: { title: 't', secret: 's' } })).toBeNull()
      expect(await storedTitles(harness.url)).toEqual([])
    },
    BOOT,
  )
})

describe('field write access gates caller input, not hook output (issue #1643)', () => {
  let harness: TestContext

  const config: OpenSaasConfig = {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Post: {
        fields: {
          title: text(),
          secret: text({ access: { create: () => false, update: () => false } }),
        },
        access: { operation: OPEN },
        hooks: {
          resolveInput: async ({ resolvedData }) => ({ ...resolvedData, secret: 'server-set' }),
        },
      },
    },
  }

  beforeAll(async () => {
    harness = await createTestContext(config, { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  test(
    'a hook-set write-denied field persists on create and update',
    async () => {
      const created = await harness.context.db.Post.create({ data: { title: 't' } })
      expect(created?.secret).toBe('server-set')
      const updated = await harness.context.db.Post.update({
        where: { id: created!.id },
        data: { title: 'u' },
      })
      expect(updated?.secret).toBe('server-set')
    },
    BOOT,
  )

  test(
    'a caller-supplied write-denied field is still refused even when the hook overwrites it',
    async () => {
      await expect(
        harness.context.db.Post.create({ data: { title: 't', secret: 'mine' } }),
      ).rejects.toThrow('Cannot create "secret": field-level access denied.')
    },
    BOOT,
  )
})
