import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { BaseFieldConfig, OpenSaasConfig, TypeInfo } from '../config/types.js'
import type { Session } from '../access/types.js'
import type { ListQuery, ListRefinement, RemainderBase } from '../types/index.js'
import { checkbox, integer, relationship, text } from '../fields/index.js'
import { withOrigin } from '../origin.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import {
  ESCAPE_VARIABLES,
  probePgvectorAvailability,
  readDatabaseEscape,
} from '../testing/escape.js'
import type { SecuredQuery } from './read.js'
import type { SecuredRefinement } from './include.js'

const BOOT = 120_000

function embedding(dimensions: number): BaseFieldConfig<TypeInfo> {
  return {
    type: 'vector',
    getContractField: (fieldName) => ({
      kind: 'column',
      name: fieldName,
      type: { pack: 'pgvector', type: 'Vector', args: [dimensions] },
      nullable: true,
    }),
    getVectorColumn: (fieldName) => ({
      column: fieldName,
      dimensions,
      distanceFunction: 'cosine',
    }),
  }
}

const escape = readDatabaseEscape()
const pgvectorAvailable =
  escape.kind !== 'postgres' || (await probePgvectorAvailability(escape.url))

const config: OpenSaasConfig = {
  db: {
    provider: 'postgresql',
    timestamps: true,
    ...(pgvectorAvailable
      ? { extensions: [{ name: 'pgvector', from: '@prisma/orm-extension-pgvector' }] }
      : {}),
  },
  lists: {
    User: {
      fields: {
        handle: text({ validation: { isRequired: true } }),
        posts: relationship({ ref: 'Post.author', many: true }),
      },
      access: { operation: { query: () => true } },
    },
    Post: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        kind: text(),
        published: checkbox({ defaultValue: false }),
        views: integer({ defaultValue: 0 }),
        author: relationship({ ref: 'User.posts' }),
      },
      access: {
        operation: {
          query: ({ session }) =>
            typeof session?.userId === 'string'
              ? { authorId: { equals: session.userId } }
              : { published: { equals: true } },
        },
      },
    },
    ...(pgvectorAvailable
      ? {
          Article: {
            fields: { title: text(), embedding: embedding(3) },
            access: { operation: { query: () => true } },
          },
        }
      : {}),
    Locked: {
      fields: { title: text() },
      access: { operation: { query: () => false } },
    },
  },
}

type PromisedQueryMember = keyof ListQuery<unknown, RemainderBase, string>
type PromisedRefinementMember = keyof ListRefinement<unknown, RemainderBase, string>
type PromisedLockingMember = keyof ListQuery<unknown, RemainderBase, string, unknown, never, true>

type UnansweredQueryMember = Exclude<PromisedLockingMember, keyof SecuredQuery>
type UnansweredRefinementMember = Exclude<PromisedRefinementMember, keyof SecuredRefinement>

const queryBridged: [UnansweredQueryMember] extends [never] ? true : false = true
const refinementBridged: [UnansweredRefinementMember] extends [never] ? true : false = true

const PROMISED_QUERY_MEMBERS = [
  'where',
  'orderBy',
  'include',
  'select',
  'limit',
  'offset',
  'distinct',
  'distinctOn',
  'cursor',
  'all',
  'first',
  'nearest',
  'aggregate',
] as const

const PROMISED_REFINEMENT_MEMBERS = [
  'where',
  'orderBy',
  'limit',
  'offset',
  'select',
  'include',
  'count',
  'combine',
] as const

type Exact<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false

const queryListed: Exact<PromisedQueryMember, (typeof PROMISED_QUERY_MEMBERS)[number]> = true
const lockListed: Exact<Exclude<PromisedLockingMember, PromisedQueryMember>, 'forUpdate'> = true
const refinementListed: Exact<
  PromisedRefinementMember,
  (typeof PROMISED_REFINEMENT_MEMBERS)[number]
> = true

let database: TestDatabase
let ada: Session = {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function collection(model: string): Record<string, unknown> {
  const namespace: unknown = Reflect.get(database.client.orm, 'public')
  if (!isRecord(namespace)) throw new Error('no public namespace')
  const found: unknown = Reflect.get(namespace, model)
  if (!isRecord(found)) throw new Error(`no collection "${model}"`)
  return found
}

async function seed(model: string, row: object): Promise<Record<string, unknown>> {
  const target = collection(model)
  const create: unknown = target.create
  if (typeof create !== 'function') throw new Error(`collection "${model}" has no create`)
  return await withOrigin('unsafe', async () => {
    const created: unknown = await create.call(target, row)
    if (!isRecord(created)) throw new Error('create returned no row')
    return created
  })
}

function titles(rows: readonly Record<string, unknown>[]): unknown[] {
  return rows.map((row) => row.title)
}

beforeAll(async () => {
  database = await createTestDatabase(config)
}, BOOT)

afterAll(async () => {
  await database?.close()
})

beforeEach(async () => {
  await database.truncate()
  const user = await seed('User', { handle: 'ada' })
  ada = { userId: user.id }
  await seed('Post', { title: 'alpha', kind: 'essay', views: 3, authorId: user.id })
  await seed('Post', { title: 'beta', kind: 'note', views: 2, authorId: user.id })
  await seed('Post', { title: 'gamma', kind: 'note', views: 1, authorId: user.id })
})

describe('the members the generated surface promises', () => {
  test('the type-level bridge holds in both directions', () => {
    expect([queryBridged, refinementBridged, queryListed, refinementListed, lockListed]).toEqual([
      true,
      true,
      true,
      true,
      true,
    ])
    expect(PROMISED_QUERY_MEMBERS.length).toBeGreaterThan(0)
  })

  test('every one of them is callable on the engine value', () => {
    const query: SecuredQuery = database.context(ada).db.Post
    const absent = [...PROMISED_QUERY_MEMBERS, 'forUpdate'].filter(
      (member) => typeof Reflect.get(query, member) !== 'function',
    )
    expect(absent).toEqual([])
  })

  test('and every refinement member is callable on the value a refinement is handed', async () => {
    let seen: readonly string[] = ['<the refinement callback never ran>']
    await database
      .context(ada)
      .db.User.include('posts', (posts) => {
        seen = PROMISED_REFINEMENT_MEMBERS.filter(
          (member) => typeof Reflect.get(posts, member) !== 'function',
        )
        return posts
      })
      .all()
    expect(seen).toEqual([])
  })
})

describe('each promised member answers', () => {
  test('offset skips rows, and composes with orderBy and limit', async () => {
    const db = database.context(ada).db.Post
    const all = await db.orderBy({ title: 'asc' }).all()
    expect(titles(all)).toEqual(['alpha', 'beta', 'gamma'])

    expect(titles(await db.orderBy({ title: 'asc' }).offset(1).all())).toEqual(['beta', 'gamma'])
    expect(titles(await db.orderBy({ title: 'asc' }).offset(1).limit(1).all())).toEqual(['beta'])
    expect(titles(await db.orderBy({ title: 'asc' }).offset(2).offset(1).all())).toEqual([
      'beta',
      'gamma',
    ])
  })

  test('first() honours offset — it has no offset of its own', async () => {
    const db = database.context(ada).db.Post
    expect((await db.orderBy({ title: 'asc' }).first())?.title).toBe('alpha')
    expect((await db.orderBy({ title: 'asc' }).offset(1).first())?.title).toBe('beta')
    expect((await db.orderBy({ title: 'asc' }).offset(2).first())?.title).toBe('gamma')
    expect(await db.orderBy({ title: 'asc' }).offset(3).first()).toBeNull()
  })

  test('first() ignores a composed limit', async () => {
    const db = database.context(ada).db.Post
    expect((await db.orderBy({ title: 'asc' }).limit(0).first())?.title).toBe('alpha')
    expect((await db.orderBy({ title: 'asc' }).limit(2).first())?.title).toBe('alpha')
  })

  test('first() pages inside the Access Filter, not around it', async () => {
    const other = await seed('User', { handle: 'bob' })
    await seed('Post', { title: 'delta', kind: 'essay', views: 9, authorId: other.id })

    expect(
      (await database.context(ada).db.Post.orderBy({ title: 'asc' }).offset(1).first())?.title,
    ).toBe('beta')
  })

  test('aggregate refuses a composed offset rather than counting past it', async () => {
    const db = database.context(ada).db.Post
    expect(await db.aggregate((a) => ({ total: a.count() }))).toEqual({ total: 3 })

    await expect(db.offset(1).aggregate((a) => ({ total: a.count() }))).rejects.toThrow(
      /composed "offset"/,
    )
    await expect(db.limit(1).aggregate((a) => ({ total: a.count() }))).rejects.toThrow(
      /composed "limit"/,
    )
    await expect(
      db
        .limit(1)
        .offset(1)
        .aggregate((a) => ({ total: a.count() })),
    ).rejects.toThrow(/composed "limit", "offset"/)
  })

  test('a denied read answers 0 rather than that refusal', async () => {
    await seed('Locked', { title: 'sealed' })
    const locked = database.context(ada).db.Locked
    expect(await locked.aggregate((a) => ({ total: a.count() }))).toEqual({ total: 0 })
    expect(await locked.offset(1).aggregate((a) => ({ total: a.count() }))).toEqual({ total: 0 })
    expect(await locked.offset(1).first()).toBeNull()
    expect(await locked.offset(1).all()).toEqual([])
  })

  test('offset pages within the Access Filter, not around it', async () => {
    const other = await seed('User', { handle: 'bob' })
    await seed('Post', { title: 'delta', kind: 'essay', views: 9, authorId: other.id })

    expect(await database.context(ada).db.Post.orderBy({ title: 'asc' }).offset(3).all()).toEqual(
      [],
    )
    expect(
      titles(await database.context({ userId: other.id }).db.Post.orderBy({ title: 'asc' }).all()),
    ).toEqual(['delta'])
  })

  test('distinct and distinctOn collapse rows', async () => {
    const db = database.context(ada).db.Post
    expect(await db.distinct('kind').all()).toHaveLength(2)
    expect(
      titles(
        await db
          .orderBy([{ kind: 'asc' }, { title: 'asc' }])
          .distinctOn('kind')
          .all(),
      ),
    ).toEqual(['alpha', 'beta'])
  })

  test('cursor resumes along the order the read established', async () => {
    const rows = await database
      .context(ada)
      .db.Post.orderBy({ title: 'asc' })
      .cursor({ title: 'beta' })
      .all()
    expect(titles(rows)).toEqual(['gamma'])
  })

  test('aggregate counts the rows the session may see', async () => {
    const scoped = await database.context(ada).db.Post.aggregate((a) => ({ total: a.count() }))
    expect(scoped).toEqual({ total: 3 })
    expect(await database.context(null).db.Post.aggregate((a) => ({ total: a.count() }))).toEqual({
      total: 0,
    })
  })

  test('count and combine reduce an included relation', async () => {
    const counted = await database
      .context(ada)
      .db.User.include('posts', (posts) => posts.count())
      .all()
    expect(counted[0].posts).toBe(3)

    const combined = await database
      .context(ada)
      .db.User.include('posts', (posts) =>
        posts.combine({
          notes: posts.where({ kind: { equals: 'note' } }).count(),
          total: posts.count(),
        }),
      )
      .all()
    expect(combined[0].posts).toEqual({ notes: 2, total: 3 })
  })

  test.skipIf(!pgvectorAvailable)(
    pgvectorAvailable
      ? 'nearest returns the row and its score'
      : `nearest returns the row and its score [skipped: the ${ESCAPE_VARIABLES.join('/')} server has no pgvector]`,
    async () => {
      await seed('Article', { title: 'near', embedding: [1, 0, 0] })
      await seed('Article', { title: 'far', embedding: [0, 1, 0] })

      const hits = await database.context(null).db.Article.nearest('embedding', [1, 0, 0], {
        limit: 1,
      })
      expect(hits).toHaveLength(1)
      expect(hits[0].item.title).toBe('near')
      expect(hits[0].score).toBeGreaterThan(0.99)
    },
  )
})
