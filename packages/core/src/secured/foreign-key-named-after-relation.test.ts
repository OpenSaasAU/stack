import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000

const config: OpenSaasConfig = {
  db: { provider: 'postgresql', foreignKeyNaming: 'prisma7' },
  lists: {
    Region: { fields: { name: text() }, access: { operation: { query: () => true } } },
    User: {
      fields: {
        name: text(),
        region: relationship({ ref: 'Region' }),
        posts: relationship({ ref: 'Post.author', many: true }),
      },
      access: {
        operation: {
          query: ({ session }) =>
            session?.userId === undefined ? true : { id: { equals: String(session.userId) } },
        },
      },
    },
    Post: {
      fields: {
        title: text(),
        author: relationship({ ref: 'User.posts' }),
        ownerNote: text({
          access: {
            read: ({ item, session }) =>
              session?.userId !== undefined && item?.authorId === session.userId,
          },
        }),
      },
      access: { operation: { query: () => true, create: () => true, update: () => true } },
    },
    Shelf: {
      fields: {
        label: text({ db: { map: 'books' } }),
        books: relationship({ ref: 'Book.shelf', many: true }),
      },
      access: { operation: { query: () => true } },
    },
    Book: {
      fields: { title: text(), shelf: relationship({ ref: 'Shelf.books' }) },
      access: { operation: { query: () => true } },
    },
  },
}

let database: TestDatabase
let regionId: string
let adaId: string
let graceId: string

beforeAll(async () => {
  database = await createTestDatabase(config)
  const { db } = database.context(null).sudo()
  const region = await db.Region.create({ data: { name: 'north' } })
  regionId = String(region?.id)
  const ada = await db.User.create({
    data: { name: 'Ada', region: { connect: { id: regionId } } },
  })
  const grace = await db.User.create({ data: { name: 'Grace' } })
  adaId = String(ada?.id)
  graceId = String(grace?.id)
  await db.Post.create({
    data: { title: 'by-ada', ownerNote: 'ada only', author: { connect: { id: adaId } } },
  })
  await db.Post.create({
    data: { title: 'by-grace', ownerNote: 'grace only', author: { connect: { id: graceId } } },
  })
}, BOOT)

afterAll(async () => {
  await database?.close()
})

describe('a foreign-key column with the name of its relation', () => {
  test('is stored under that name', () => {
    const post = database.data.models.find((model) => model.name === 'Post')
    expect(post?.columns).toContainEqual(
      expect.objectContaining({ name: 'authorId', map: 'author' }),
    )
  })

  test('keeps the key and the related row apart in an include', async () => {
    const posts = await database
      .context(null)
      .db.Post.orderBy({ title: 'asc' })
      .include('author')
      .all()
    expect(posts).toMatchObject([
      { title: 'by-ada', authorId: adaId, author: { id: adaId, name: 'Ada' } },
      { title: 'by-grace', authorId: graceId, author: { id: graceId, name: 'Grace' } },
    ])
  })

  test('includes a to-one nested in a to-many, three levels deep', async () => {
    const user = await database
      .context(null)
      .db.User.where({ id: { equals: adaId } })
      .include('posts', (posts) => posts.include('author', (author) => author.include('region')))
      .first()
    expect(user).toMatchObject({
      regionId,
      posts: [
        {
          authorId: adaId,
          author: { id: adaId, regionId, region: { id: regionId, name: 'north' } },
        },
      ],
    })
  })

  test('gives a field rule the key, with and without the include', async () => {
    const { db } = database.context({ userId: adaId })
    for (const posts of [
      await db.Post.orderBy({ title: 'asc' }).all(),
      await db.Post.orderBy({ title: 'asc' }).include('author').all(),
    ]) {
      expect(posts[0]).toMatchObject({ title: 'by-ada', ownerNote: 'ada only', authorId: adaId })
      expect(posts[1]).toMatchObject({ title: 'by-grace', authorId: null })
      expect(posts[1]).not.toHaveProperty('ownerNote')
    }
  })

  test('filters and reconnects through the key', async () => {
    const { db } = database.context(null).sudo()
    const post = await db.Post.create({
      data: { title: 'moved', author: { connect: { id: adaId } } },
    })
    const moved = await db.Post.update({
      where: { id: String(post?.id) },
      data: { author: { connect: { id: graceId } } },
    })
    expect(moved?.authorId).toBe(graceId)
    const found = await db.Post.where({ authorId: { equals: graceId } })
      .orderBy({ title: 'asc' })
      .all()
    expect(found.map((row) => row.title)).toEqual(['by-grace', 'moved'])
    await db.Post.delete({ where: { id: String(post?.id) } })
  })
})

test('a scalar column with the name of a relation keeps its value in an include', async () => {
  const { db } = database.context(null).sudo()
  const shelf = await db.Shelf.create({ data: { label: 'fiction' } })
  await db.Book.create({ data: { title: 'Emma', shelf: { connect: { id: String(shelf?.id) } } } })
  const read = await db.Shelf.include('books').first()
  expect(read).toMatchObject({ label: 'fiction', books: [{ title: 'Emma' }] })
})
