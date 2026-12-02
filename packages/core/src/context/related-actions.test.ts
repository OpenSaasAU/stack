import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import pg from 'pg'
import type { AccessControlledDB, Session } from '../access/index.js'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, ormClientFor, type TestContext } from '../testing/context.js'
import type { StackContext } from '../types/context.js'
import { getContext } from './index.js'

const BOOT = 120_000

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

function schemaConfig(postDelete: () => boolean = () => true): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Author: {
        fields: {
          name: text(),
          posts: relationship({ ref: 'Post.author', many: true }),
          bio: relationship({ ref: 'Bio.author' }),
        },
        access: { operation: OPEN },
      },
      Post: {
        fields: {
          title: text(),
          author: relationship({ ref: 'Author.posts' }),
          category: relationship({ ref: 'Category' }),
        },
        access: { operation: { ...OPEN, delete: postDelete } },
      },
      Bio: {
        fields: {
          notes: text(),
          author: relationship({ ref: 'Author.bio', db: { foreignKey: true } }),
        },
        access: { operation: OPEN },
      },
      Category: {
        fields: { name: text() },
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

async function storedBioLinks(
  url: string,
): Promise<Array<{ notes: string; author: string | null }>> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const result = await client.query(
      'select "notes", "authorId" as "author" from "public"."Bio" order by "notes"',
    )
    return result.rows.map((row: { notes: string; author: string | null }) => ({
      notes: row.notes,
      author: row.author,
    }))
  } finally {
    await client.end()
  }
}

async function storedPostCategories(
  url: string,
): Promise<Array<{ title: string; category: string | null }>> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const result = await client.query(
      'select "title", "categoryId" as "category" from "public"."Post" order by "title"',
    )
    return result.rows.map((row: { title: string; category: string | null }) => ({
      title: row.title,
      category: row.category,
    }))
  } finally {
    await client.end()
  }
}

async function storedAuthorNames(url: string): Promise<string[]> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const result = await client.query('select "name" from "public"."Author" order by "name"')
    return result.rows.map((row: { name: string }) => row.name)
  } finally {
    await client.end()
  }
}

describe('the relationship table server actions over a real database', () => {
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

  async function seedBio(notes: string): Promise<string> {
    const bio = await harness.context.db.Bio.create({ data: { notes } })
    return String(bio?.id)
  }

  async function seedCategory(name: string): Promise<string> {
    const category = await harness.context.db.Category.create({ data: { name } })
    return String(category?.id)
  }

  test(
    'createRelated links the parent the server chose, not the one the client named',
    async () => {
      const owner = await seedAuthor('owner')
      const attacker = await seedAuthor('attacker')

      const result = await harness.context.serverAction({
        listKey: 'Post',
        action: 'createRelated',
        data: { title: 'New', author: { connect: { id: attacker } } },
        field: 'author',
        parentId: owner,
      })

      expect(result).toMatchObject({ created: true })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'New', author: owner }])
    },
    BOOT,
  )

  test(
    'createRelated overwrites a hostile bare column value with the trusted parent',
    async () => {
      const owner = await seedAuthor('owner')
      const attacker = await seedAuthor('attacker')

      const result = await harness.context.serverAction({
        listKey: 'Post',
        action: 'createRelated',
        data: { title: 'New', author: attacker },
        field: 'author',
        parentId: owner,
      })

      expect(result).toMatchObject({ created: true })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'New', author: owner }])
    },
    BOOT,
  )

  test(
    'createRelated refuses a to-many back-reference by naming its ownership',
    async () => {
      await seedAuthor('owner')
      const post = await harness.context.db.Post.create({ data: { title: 'p' } })

      const result = await harness.context.serverAction({
        listKey: 'Author',
        action: 'createRelated',
        data: { name: 'new' },
        field: 'posts',
        parentId: String(post?.id),
      })

      expect(result).toMatchObject({ created: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
      expect(await storedAuthorNames(harness.url)).toEqual(['owner'])
    },
    BOOT,
  )

  test(
    'createRelated refuses the non-owning half of a one-to-one',
    async () => {
      const bioId = await seedBio('existing')

      const result = await harness.context.serverAction({
        listKey: 'Author',
        action: 'createRelated',
        data: { name: 'new' },
        field: 'bio',
        parentId: bioId,
      })

      expect(result).toMatchObject({ created: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
      expect(await storedAuthorNames(harness.url)).toEqual([])
    },
    BOOT,
  )

  test(
    'createRelated refuses a synthetic back-relation',
    async () => {
      const post = await harness.context.db.Post.create({ data: { title: 'p' } })

      const result = await harness.context.serverAction({
        listKey: 'Category',
        action: 'createRelated',
        data: { name: 'new' },
        field: 'from_Post_category',
        parentId: String(post?.id),
      })

      expect(result).toMatchObject({ created: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
    },
    BOOT,
  )

  test(
    'removeRelated disconnect nulls the back-reference and keeps the row',
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: authorId } } },
      })

      const result = await harness.context.serverAction({
        listKey: 'Post',
        action: 'removeRelated',
        mode: 'disconnect',
        id: String(post?.id),
        field: 'author',
      })

      expect(result).toEqual({ removed: true })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: null }])
      expect(await storedAuthorNames(harness.url)).toEqual(['ada'])
    },
    BOOT,
  )

  test(
    'removeRelated disconnect with a matching parentId nulls the back-reference',
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: authorId } } },
      })

      const result = await harness.context.serverAction({
        listKey: 'Post',
        action: 'removeRelated',
        mode: 'disconnect',
        id: String(post?.id),
        field: 'author',
        parentId: authorId,
      })

      expect(result).toEqual({ removed: true })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: null }])
    },
    BOOT,
  )

  test(
    'removeRelated disconnect with a stale parentId is refused rather than reverting the newer link',
    async () => {
      const ada = await seedAuthor('ada')
      const grace = await seedAuthor('grace')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: ada } } },
      })

      await harness.context.db.Post.update({
        where: { id: String(post?.id) },
        data: { author: { connect: { id: grace } } },
      })

      const result = await harness.context.serverAction({
        listKey: 'Post',
        action: 'removeRelated',
        mode: 'disconnect',
        id: String(post?.id),
        field: 'author',
        parentId: ada,
      })

      expect(result).toMatchObject({ removed: false })
      expect((result as { error?: string }).error).toBeTruthy()
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: grace }])
    },
    BOOT,
  )

  test(
    'removeRelated disconnect answers a right and a wrong parentId alike when the link is hidden from the session',
    async () => {
      const ada = await seedAuthor('ada')
      const grace = await seedAuthor('grace')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: ada } } },
      })

      const hidden: OpenSaasConfig = {
        ...schemaConfig(),
        lists: {
          ...schemaConfig().lists,
          Author: {
            ...schemaConfig().lists.Author,
            access: { operation: { ...OPEN, query: () => false } },
          },
          Post: {
            ...schemaConfig().lists.Post,
            access: { operation: { ...OPEN, update: () => false } },
          },
        },
      }
      const eve = contextAt(hidden, { userId: 'eve' })
      const probe = (parentId: string) =>
        eve.serverAction({
          listKey: 'Post',
          action: 'removeRelated',
          mode: 'disconnect',
          id: String(post?.id),
          field: 'author',
          parentId,
        })

      const wrong = await probe(grace)
      const right = await probe(ada)

      expect(wrong).toEqual({ removed: false, error: 'Access denied or operation failed' })
      expect(right).toEqual(wrong)
      const unlinked = await harness.context.db.Post.create({ data: { title: 'loose' } })
      const loose = await eve.serverAction({
        listKey: 'Post',
        action: 'removeRelated',
        mode: 'disconnect',
        id: String(unlinked?.id),
        field: 'author',
        parentId: grace,
      })
      expect(loose).toEqual(wrong)
      expect(await storedLinks(harness.url)).toEqual([
        { title: 'loose', author: null },
        { title: 'ship it', author: ada },
      ])
    },
    BOOT,
  )

  test(
    'removeRelated disconnect denies a hidden link whatever parentId is sent, and without one leaves it in place (#2299)',
    async () => {
      const ada = await seedAuthor('ada')
      const grace = await seedAuthor('grace')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: ada } } },
      })

      const blindToAuthor: OpenSaasConfig = {
        ...schemaConfig(),
        lists: {
          ...schemaConfig().lists,
          Author: {
            ...schemaConfig().lists.Author,
            access: { operation: { ...OPEN, query: () => false } },
          },
        },
      }
      const eve = contextAt(blindToAuthor, { userId: 'eve' })
      const probe = (parentId?: string) =>
        eve.serverAction({
          listKey: 'Post',
          action: 'removeRelated',
          mode: 'disconnect',
          id: String(post?.id),
          field: 'author',
          ...(parentId === undefined ? {} : { parentId }),
        })

      const wrong = await probe(grace)
      const right = await probe(ada)

      expect(wrong).toEqual({ removed: false, error: 'Access denied or operation failed' })
      expect(right).toEqual(wrong)
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: ada }])

      expect(await probe()).toEqual({ removed: true })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: ada }])
    },
    BOOT,
  )

  test(
    'removeRelated delete removes the junction row itself',
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: authorId } } },
      })

      const result = await harness.context.serverAction({
        listKey: 'Post',
        action: 'removeRelated',
        mode: 'delete',
        id: String(post?.id),
      })

      expect(result).toEqual({ removed: true })
      expect(await storedLinks(harness.url)).toEqual([])
      expect(await storedAuthorNames(harness.url)).toEqual(['ada'])
    },
    BOOT,
  )

  test(
    'removeRelated delete is refused when that list denies delete',
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: authorId } } },
      })

      const denied = contextAt(
        schemaConfig(() => false),
        { userId: 'u1' },
      )
      const result = await denied.serverAction({
        listKey: 'Post',
        action: 'removeRelated',
        mode: 'delete',
        id: String(post?.id),
      })

      expect(result).toEqual({ removed: false, error: 'Access denied or operation failed' })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: authorId }])
    },
    BOOT,
  )

  test(
    'removeRelated refuses to disconnect through a to-many back-reference',
    async () => {
      const authorId = await seedAuthor('ada')
      await harness.context.db.Post.create({
        data: { title: 'ship it', author: { connect: { id: authorId } } },
      })

      const result = await harness.context.serverAction({
        listKey: 'Author',
        action: 'removeRelated',
        mode: 'disconnect',
        id: authorId,
        field: 'posts',
      })

      expect(result).toMatchObject({ removed: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
      expect(await storedLinks(harness.url)).toEqual([{ title: 'ship it', author: authorId }])
      expect(await storedAuthorNames(harness.url)).toEqual(['ada'])
    },
    BOOT,
  )

  test(
    'removeRelated refuses to disconnect through the non-owning half of a one-to-one',
    async () => {
      const authorId = await seedAuthor('ada')
      const bioId = await seedBio('bio')
      await harness.context.db.Bio.update({
        where: { id: bioId },
        data: { author: { connect: { id: authorId } } },
      })

      const result = await harness.context.serverAction({
        listKey: 'Author',
        action: 'removeRelated',
        mode: 'disconnect',
        id: authorId,
        field: 'bio',
      })

      expect(result).toMatchObject({ removed: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
      expect(await storedBioLinks(harness.url)).toEqual([{ notes: 'bio', author: authorId }])
    },
    BOOT,
  )

  test(
    'removeRelated refuses to disconnect through a synthetic back-relation',
    async () => {
      const categoryId = await seedCategory('news')
      await harness.context.db.Post.create({
        data: { title: 'story', category: { connect: { id: categoryId } } },
      })

      const result = await harness.context.serverAction({
        listKey: 'Category',
        action: 'removeRelated',
        mode: 'disconnect',
        id: categoryId,
        field: 'from_Post_category',
      })

      expect(result).toMatchObject({ removed: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
      expect(await storedPostCategories(harness.url)).toEqual([
        { title: 'story', category: categoryId },
      ])
    },
    BOOT,
  )

  test(
    'removeRelated refuses to disconnect through a non-relationship field',
    async () => {
      const post = await harness.context.db.Post.create({ data: { title: 'story' } })

      const result = await harness.context.serverAction({
        listKey: 'Post',
        action: 'removeRelated',
        mode: 'disconnect',
        id: String(post?.id),
        field: 'title',
      })

      expect(result).toMatchObject({ removed: false })
      expect((result as { error?: string }).error).toContain('is not a relationship field')
      expect(await storedLinks(harness.url)).toEqual([{ title: 'story', author: null }])
    },
    BOOT,
  )

  test(
    "linkRelated writes the parent's id into the related row's own foreign key",
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({ data: { title: 'loose' } })

      const result = await harness.context.serverAction({
        listKey: 'Post',
        action: 'linkRelated',
        id: String(post?.id),
        field: 'author',
        parentId: authorId,
      })

      expect(result).toEqual({ linked: true })
      expect(await storedLinks(harness.url)).toEqual([{ title: 'loose', author: authorId }])
    },
    BOOT,
  )

  test(
    'linkRelated is refused when the related list denies the update',
    async () => {
      const authorId = await seedAuthor('ada')
      const post = await harness.context.db.Post.create({ data: { title: 'loose' } })

      const config: OpenSaasConfig = {
        db: { provider: 'postgresql', timestamps: true },
        lists: {
          Author: {
            fields: { name: text(), posts: relationship({ ref: 'Post.author', many: true }) },
            access: { operation: OPEN },
          },
          Post: {
            fields: { title: text(), author: relationship({ ref: 'Author.posts' }) },
            access: { operation: { ...OPEN, update: () => false } },
          },
        },
      }

      const result = await contextAt(config, { userId: 'u1' }).serverAction({
        listKey: 'Post',
        action: 'linkRelated',
        id: String(post?.id),
        field: 'author',
        parentId: authorId,
      })

      expect(result).toMatchObject({ linked: false })
      expect((result as { error?: string }).error).toBeTruthy()
      expect(await storedLinks(harness.url)).toEqual([{ title: 'loose', author: null }])
    },
    BOOT,
  )

  test(
    'linkRelated through a to-many back-reference has no column to write',
    async () => {
      const authorId = await seedAuthor('ada')

      const result = await harness.context.serverAction({
        listKey: 'Author',
        action: 'linkRelated',
        id: authorId,
        field: 'posts',
        parentId: authorId,
      })

      expect(result).toMatchObject({ linked: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
    },
    BOOT,
  )

  test(
    'linkRelated through the non-owning half of a one-to-one has no column to write',
    async () => {
      const authorId = await seedAuthor('ada')
      const bioId = await seedBio('bio')

      const result = await harness.context.serverAction({
        listKey: 'Author',
        action: 'linkRelated',
        id: authorId,
        field: 'bio',
        parentId: bioId,
      })

      expect(result).toMatchObject({ linked: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
      expect(await storedBioLinks(harness.url)).toEqual([{ notes: 'bio', author: null }])
    },
    BOOT,
  )

  test(
    'linkRelated through a synthetic back-relation has no column to write',
    async () => {
      const categoryId = await seedCategory('news')
      const post = await harness.context.db.Post.create({ data: { title: 'story' } })

      const result = await harness.context.serverAction({
        listKey: 'Category',
        action: 'linkRelated',
        id: categoryId,
        field: 'from_Post_category',
        parentId: String(post?.id),
      })

      expect(result).toMatchObject({ linked: false })
      expect((result as { error?: string }).error).toContain('non-owning back-reference')
    },
    BOOT,
  )

  test(
    'a config generate refuses is refused when its context is built, before any action runs',
    async () => {
      const base = schemaConfig()
      const refused: OpenSaasConfig = {
        ...base,
        lists: {
          ...base.lists,
          Category: {
            ...base.lists.Category,
            fields: { ...base.lists.Category.fields, owner: relationship({ ref: 'Missing' }) },
          },
        },
      }
      await seedAuthor('ada')
      await harness.context.db.Post.create({ data: { title: 'story' } })

      expect(() => contextAt(refused, { userId: 'u1' })).toThrow(/no list "Missing" is declared/)
      expect(await storedLinks(harness.url)).toEqual([{ title: 'story', author: null }])
    },
    BOOT,
  )
})
