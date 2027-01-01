import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { AccessControl } from '../access/types.js'
import { withRoutes } from '../access/routes.js'
import { config as defineConfig } from '../config/index.js'
import { elevate } from '../context/elevate.js'
import { relationship, text } from '../fields/index.js'
import type { Where } from '../secured/vocabulary.js'
import { checkRoutes } from './check-routes.js'
import { createTestDatabase, type TestDatabase } from './context.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true }

const commentsOnMyPosts: AccessControl = async ({ session, context }) => {
  const posts = await elevate(context)
    .db.Post.where({ writer: { equals: String(session?.userId) } })
    .all()
  return { postId: { in: posts.map(({ id }) => String(id)) } }
}

const writtenByMe: AccessControl = ({ item }) => item?.writer === 'me'

const throughMyPosts = { post: { some: { writer: { equals: 'me' } } } }
const underSixParents = Array.from({ length: 6 }).reduce<Where>(
  (inner) => ({ parent: { some: inner } }),
  { writer: { equals: 'me' } },
)
const written = { writer: { equals: 'me' } }

const commentRule = (rule: AccessControl, declared: Record<string, unknown>[]) => ({
  fields: { writer: text(), post: relationship({ ref: 'Post' }) },
  access: { operation: { ...OPEN, query: withRoutes(rule, () => declared) } },
})

const app = await defineConfig({
  db: { provider: 'postgresql' },
  lists: {
    Post: { fields: { writer: text() }, access: { operation: OPEN } },
    Agreeing: commentRule(commentsOnMyPosts, [throughMyPosts]),
    MissingOne: commentRule(() => ({ OR: [throughMyPosts, written] }), [throughMyPosts]),
    NamingOneThatIsGone: commentRule(commentsOnMyPosts, [throughMyPosts, written]),
    Undeclared: { fields: { writer: text() }, access: { operation: OPEN } },
    Nested: {
      fields: { writer: text(), parent: relationship({ ref: 'Nested' }) },
      access: {
        operation: {
          ...OPEN,
          query: withRoutes(
            () => ({ writer: { equals: 'deepest' } }),
            () => [underSixParents],
          ),
        },
      },
    },
    PerRow: {
      fields: { writer: text(), post: relationship({ ref: 'Post' }) },
      access: {
        operation: {
          ...OPEN,
          update: withRoutes(writtenByMe, () => [throughMyPosts]),
          delete: withRoutes(
            () => throughMyPosts,
            () => [throughMyPosts],
          ),
        },
      },
    },
  },
})

describe('checkRoutes', () => {
  let database: TestDatabase
  const ids: Record<string, string> = {}
  const asMe = () => database.context({ userId: 'me' })

  async function add(list: string, data: Record<string, unknown>): Promise<string> {
    const row = await database.context().sudo().db[list].create({ data })
    return String(row?.id)
  }

  beforeAll(async () => {
    database = await createTestDatabase(app)
    const mine = await add('Post', { writer: 'me' })
    const theirs = await add('Post', { writer: 'them' })
    for (const list of ['Agreeing', 'MissingOne', 'NamingOneThatIsGone', 'PerRow']) {
      await add(list, { writer: 'them', post: { connect: { id: mine } } })
      await add(list, { writer: 'them', post: { connect: { id: theirs } } })
      ids[list] = await add(list, { writer: 'me', post: { connect: { id: theirs } } })
    }
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  test('finds nothing when the declared routes match what the rule lets through', async () => {
    expect(await checkRoutes(asMe(), 'Agreeing')).toEqual({ undeclared: [], unused: [] })
  })

  test('names the rows the rule lets through by a way nobody declared', async () => {
    expect(await checkRoutes(asMe(), 'MissingOne')).toEqual({
      undeclared: [ids.MissingOne],
      unused: [],
    })
  })

  test('names a declared route that no row the rule lets through came by', async () => {
    expect(await checkRoutes(asMe(), 'NamingOneThatIsGone')).toEqual({
      undeclared: [],
      unused: [written],
    })
  })

  test('asks an update or delete rule about every stored row', async () => {
    expect(await checkRoutes(asMe(), 'PerRow', 'update')).toEqual({
      undeclared: [ids.PerRow],
      unused: [throughMyPosts],
    })
    expect(await checkRoutes(asMe(), 'PerRow', 'delete')).toEqual({ undeclared: [], unused: [] })
  })

  test('follows a declared route through more relations than a query may nest', async () => {
    let parent = await add('Nested', { writer: 'me' })
    for (const writer of ['them', 'them', 'them', 'them', 'them', 'deepest']) {
      parent = await add('Nested', { writer, parent: { connect: { id: parent } } })
    }
    expect(await checkRoutes(asMe(), 'Nested')).toEqual({ undeclared: [], unused: [] })
    await expect(database.context().sudo().db.Nested.where(underSixParents).all()).rejects.toThrow(
      'nests relations more than 5 levels deep',
    )
  })

  test('refuses a list that declares no routes, or does not exist', async () => {
    await expect(checkRoutes(asMe(), 'Undeclared')).rejects.toThrow(
      'The query rule of Undeclared declares no routes. Wrap it in withRoutes().',
    )
    await expect(checkRoutes(asMe(), 'Nowhere')).rejects.toThrow('There is no list named Nowhere.')
  })
})
