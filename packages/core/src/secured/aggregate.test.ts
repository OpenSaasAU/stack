import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { Session } from '../access/types.js'
import { checkbox, integer, relationship, text, virtual } from '../fields/index.js'
import { withOrigin } from '../origin.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { createPlanRecorder } from '../testing/plans.js'
import { ValidationError } from '../hooks/index.js'
import type { SecuredQuery } from './read.js'
import {
  InvalidCombineBranchError,
  ReducedToOneIncludeError,
  UnreducibleRefinementError,
} from './include.js'

const BOOT = 120_000

let ada: Session = {}
let bob: Session = {}
let seededDraft: Record<string, unknown> = {}

const blogConfig: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    User: {
      fields: {
        handle: text({ validation: { isRequired: true } }),
        posts: relationship({ ref: 'Post.author', many: true }),
        secrets: relationship({ ref: 'Secret.owner', many: true }),
        watched: relationship({ ref: 'Post.watcher', many: true, access: { read: () => false } }),
        reviewed: relationship({
          ref: 'Post.reviewer',
          many: true,
          access: { read: ({ item }) => item?.handle === 'ada' },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Post: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        published: checkbox({ defaultValue: false }),
        views: integer({ defaultValue: 0 }),
        kind: text(),
        editorNotes: text({ access: { read: () => false } }),
        shout: virtual({
          type: 'string',
          hooks: { resolveOutput: ({ item }) => String(item.title).toUpperCase() },
        }),
        author: relationship({ ref: 'User.posts' }),
        watcher: relationship({ ref: 'User.watched' }),
        reviewer: relationship({ ref: 'User.reviewed' }),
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
    Draft: {
      fields: { title: text({ validation: { isRequired: true } }) },
    },
    Secret: {
      fields: {
        code: text({ validation: { isRequired: true } }),
        owner: relationship({ ref: 'User.secrets' }),
      },
    },
    Empty: {
      fields: { title: text({ validation: { isRequired: true } }) },
      access: { operation: { query: () => true } },
    },
  },
}

const recorder = createPlanRecorder()
let database: TestDatabase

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

function seed(model: string, row: object): Promise<Record<string, unknown>> {
  const target = collection(model)
  const create: unknown = target.create
  if (typeof create !== 'function') throw new Error(`collection "${model}" has no create`)
  return withOrigin('unsafe', async () => {
    const created: unknown = await create.call(target, row)
    if (!isRecord(created)) throw new Error('create returned no row')
    return created
  })
}

async function seedUser(handle: string): Promise<Session> {
  const row = await seed('User', { handle })
  return { userId: row.id, handle }
}

async function seedBlog(): Promise<void> {
  ada = await seedUser('ada')
  bob = await seedUser('bob')
  await seed('Post', {
    title: 'ada one',
    published: true,
    views: 10,
    kind: 'essay',
    authorId: ada.userId,
    reviewerId: ada.userId,
    watcherId: ada.userId,
    editorNotes: 'secret',
  })
  await seed('Post', {
    title: 'ada two',
    published: true,
    views: 4,
    kind: 'note',
    authorId: ada.userId,
  })
  await seed('Post', {
    title: 'ada three',
    published: false,
    views: 2,
    kind: 'note',
    authorId: ada.userId,
  })
  await seed('Post', {
    title: 'bob one',
    published: true,
    views: 5,
    kind: 'poem',
    authorId: bob.userId,
    reviewerId: bob.userId,
  })
  await seed('Post', {
    title: 'bob two',
    published: false,
    views: 1,
    kind: 'note',
    authorId: bob.userId,
  })
  seededDraft = await seed('Draft', { title: 'nobody may read this' })
  await seed('Secret', { code: 'hunter2', ownerId: ada.userId })
  await seed('Secret', { code: 'swordfish', ownerId: bob.userId })
}

function count(result: Record<string, number>): number {
  return result.count
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function unqueryable(key: string, listName = 'Post'): string {
  return `Validation failed: Cannot query "${listName}" — "${key}" is not a queryable field of this list.`
}

function byHandle(rows: readonly Record<string, unknown>[]): Record<string, unknown> {
  const found: Record<string, unknown> = {}
  for (const row of rows) found[String(row.handle)] = row
  return found
}

beforeAll(async () => {
  database = await createTestDatabase(blogConfig, { middleware: [recorder.middleware] })
}, BOOT)

afterAll(async () => {
  await database?.close()
})

beforeEach(async () => {
  await database.truncate()
  await seedBlog()
  recorder.clear()
})

describe('Session-relative value', () => {
  test(
    "a count equals the length of the same session's own all()",
    async () => {
      for (const session of [null, ada, bob]) {
        const db = database.context(session).db
        const rows = await db.Post.all()
        const counted = await db.Post.aggregate((aggregate) => ({ count: aggregate.count() }))
        expect(count(counted)).toBe(rows.length)
      }
    },
    BOOT,
  )

  test(
    'the equality is not vacuous: the three sessions disagree on the count',
    async () => {
      const counts = await Promise.all(
        [null, ada, bob].map(async (session) =>
          count(
            await database
              .context(session)
              .db.Post.aggregate((aggregate) => ({ count: aggregate.count() })),
          ),
        ),
      )
      expect(counts).toEqual([3, 3, 2])
      expect(new Set(counts).size).toBeGreaterThan(1)
    },
    BOOT,
  )

  test(
    "a caller's own where narrows the count, still equal to its own all()",
    async () => {
      const db = database.context(ada).db
      const published = db.Post.where({ published: { equals: true } })
      expect(count(await published.aggregate((aggregate) => ({ count: aggregate.count() })))).toBe(
        (await published.all()).length,
      )
      expect(count(await published.aggregate((aggregate) => ({ count: aggregate.count() })))).toBe(
        2,
      )
    },
    BOOT,
  )

  test(
    'the count is computed in the database rather than over materialised rows',
    async () => {
      recorder.clear()
      await database.context(ada).db.Post.aggregate((aggregate) => ({ count: aggregate.count() }))
      expect(recorder.plans).toHaveLength(1)
      expect(recorder.plans[0].origin).toBe('engine')
    },
    BOOT,
  )

  test(
    'several keys in one spec each answer the same scoped count',
    async () => {
      const counted = await database
        .context(ada)
        .db.Post.aggregate((aggregate) => ({ total: aggregate.count(), again: aggregate.count() }))
      expect(counted).toEqual({ total: 3, again: 3 })
    },
    BOOT,
  )
})

describe('Silent failure', () => {
  test(
    'a denied list counts 0 while its rows exist',
    async () => {
      const db = database.context(ada).db
      expect(count(await db.Draft.aggregate((aggregate) => ({ count: aggregate.count() })))).toBe(0)
      expect(typeof seededDraft.id).toBe('string')
    },
    BOOT,
  )

  test(
    'a denied count is indistinguishable from a permitted empty one',
    async () => {
      const db = database.context(ada).db
      const denied = await db.Draft.aggregate((aggregate) => ({ count: aggregate.count() }))
      const empty = await db.Empty.aggregate((aggregate) => ({ count: aggregate.count() }))
      expect(denied).toEqual(empty)
      expect(denied).toEqual({ count: 0 })
    },
    BOOT,
  )

  test(
    'a denied read answers 0 rather than the validation error a permitted one raises',
    async () => {
      const db = database.context(ada).db
      await expect(
        db.Empty.where({ nope: { equals: 1 } }).aggregate((aggregate) => ({
          count: aggregate.count(),
        })),
      ).rejects.toBeInstanceOf(ValidationError)
      expect(
        count(
          await db.Draft.where({ nope: { equals: 1 } }).aggregate((aggregate) => ({
            count: aggregate.count(),
          })),
        ),
      ).toBe(0)
    },
    BOOT,
  )
})

describe('Field Visibility', () => {
  test(
    'a where naming an unreadable field is refused exactly as an undeclared one is',
    async () => {
      const db = database.context(ada).db
      const undeclared = await db.Post.where({ nope: { equals: 1 } })
        .aggregate((aggregate) => ({ count: aggregate.count() }))
        .catch((error: unknown) => error)
      const denied = await db.Post.where({ editorNotes: { equals: 'secret' } })
        .aggregate((aggregate) => ({ count: aggregate.count() }))
        .catch((error: unknown) => error)

      expect(undeclared).toBeInstanceOf(ValidationError)
      expect(denied).toBeInstanceOf(ValidationError)
      expect(messageOf(denied)).toBe(unqueryable('editorNotes'))
      expect(messageOf(undeclared)).toBe(unqueryable('nope'))
    },
    BOOT,
  )

  test(
    'the indistinguishability assertion is falsifiable: a readable field is not refused',
    async () => {
      const counted = await database
        .context(ada)
        .db.Post.where({ title: { equals: 'ada one' } })
        .aggregate((aggregate) => ({ count: aggregate.count() }))
      expect(count(counted)).toBe(1)
    },
    BOOT,
  )
})

describe('Access Filter', () => {
  test(
    'a count reducer on an include counts only the related rows the session may see',
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) => posts.count())
        .all()
      const users = byHandle(rows)
      expect(users.ada).toMatchObject({ posts: 3 })
      expect(users.bob).toMatchObject({ posts: 0 })
    },
    BOOT,
  )

  test(
    "the reducer's count equals the length of the same relation read as rows",
    async () => {
      const db = database.context(bob).db
      const counted = byHandle(await db.User.include('posts', (posts) => posts.count()).all())
      const listed = byHandle(await db.User.include('posts').all())
      for (const handle of ['ada', 'bob']) {
        const rows = (listed[handle] as Record<string, unknown>).posts
        expect((counted[handle] as Record<string, unknown>).posts).toBe(
          Array.isArray(rows) ? rows.length : -1,
        )
      }
      expect((counted.bob as Record<string, unknown>).posts).toBe(2)
      expect((counted.ada as Record<string, unknown>).posts).toBe(0)
    },
    BOOT,
  )

  test(
    "a reducer's own where narrows within the Access Filter, never past it",
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) => posts.where({ published: { equals: true } }).count())
        .all()
      expect(byHandle(rows).ada).toMatchObject({ posts: 2 })
      expect(byHandle(rows).bob).toMatchObject({ posts: 0 })
    },
    BOOT,
  )

  test(
    'a relation whose list denies query counts 0 for every parent row',
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('secrets', (secrets) => secrets.count())
        .all()
      expect(byHandle(rows).ada).toMatchObject({ secrets: 0 })
      expect(byHandle(rows).bob).toMatchObject({ secrets: 0 })
    },
    BOOT,
  )

  test(
    "a relationship field's own row-independent read denial leaves the count out",
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('watched', (watched) => watched.count())
        .all()
      for (const row of rows) expect(row).not.toHaveProperty('watched')
    },
    BOOT,
  )

  test(
    "a relationship field's row-dependent read rule decides the count per parent row",
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('reviewed', (reviewed) => reviewed.count())
        .all()
      const users = byHandle(rows)
      expect(users.ada).toMatchObject({ reviewed: 1 })
      expect(users.bob).not.toHaveProperty('reviewed')
    },
    BOOT,
  )
})

describe('combine', () => {
  test(
    'two scoped counts over one relation both answer correctly',
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) =>
          posts.combine({
            published: posts.where({ published: { equals: true } }).count(),
            total: posts.count(),
          }),
        )
        .all()
      expect(byHandle(rows).ada).toMatchObject({ posts: { published: 2, total: 3 } })
      expect(byHandle(rows).bob).toMatchObject({ posts: { published: 0, total: 0 } })
    },
    BOOT,
  )

  test(
    "a branch's predicates do not reach its sibling",
    async () => {
      const rows = await database
        .context(bob)
        .db.User.include('posts', (posts) =>
          posts.combine({
            drafts: posts.where({ published: { equals: false } }).count(),
            total: posts.count(),
          }),
        )
        .all()
      expect(byHandle(rows).bob).toMatchObject({ posts: { drafts: 1, total: 2 } })
    },
    BOOT,
  )

  test(
    'a denied relation beside a permitted one leaves the permitted count alone',
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('secrets', (secrets) => secrets.count())
        .include('posts', (posts) => posts.count())
        .all()
      expect(byHandle(rows).ada).toMatchObject({ secrets: 0, posts: 3 })
    },
    BOOT,
  )

  test(
    'a branch naming an unreadable key is refused, as one naming an undeclared key is',
    async () => {
      const db = database.context(ada).db
      const attempt = (key: string): Promise<unknown> =>
        db.User.include('posts', (posts) =>
          posts.combine({ hits: posts.where({ [key]: { equals: 'x' } }).count() }),
        )
          .all()
          .catch((error: unknown) => error)
      const denied = await attempt('editorNotes')
      const undeclared = await attempt('nope')

      expect(denied).toBeInstanceOf(ValidationError)
      expect(undeclared).toBeInstanceOf(ValidationError)
      expect(messageOf(denied)).toBe(unqueryable('editorNotes'))
      expect(messageOf(undeclared)).toBe(unqueryable('nope'))
    },
    BOOT,
  )

  test(
    'a branch that is not a count is refused',
    async () => {
      const db = database.context(ada).db
      expect(() =>
        db.User.include('posts', (posts) =>
          posts.combine({
            nested: posts.combine({ total: posts.count() }),
          }),
        ),
      ).toThrow(InvalidCombineBranchError)
    },
    BOOT,
  )
})

describe('what a count refuses', () => {
  test(
    'a to-one relation cannot be counted',
    async () => {
      await expect(
        database
          .context(ada)
          .db.Post.include('author', (author) => author.count())
          .all(),
      ).rejects.toBeInstanceOf(ReducedToOneIncludeError)
    },
    BOOT,
  )

  test(
    'a refinement a count cannot honour is refused rather than dropped',
    async () => {
      const db = database.context(ada).db
      await expect(
        db.User.include('posts', (posts) => posts.limit(2).count()).all(),
      ).rejects.toBeInstanceOf(UnreducibleRefinementError)
      await expect(
        db.User.include('posts', (posts) => posts.offset(1).count()).all(),
      ).rejects.toBeInstanceOf(UnreducibleRefinementError)
      await expect(
        db.User.include('posts', (posts) => posts.orderBy({ title: 'asc' }).count()).all(),
      ).rejects.toBeInstanceOf(UnreducibleRefinementError)
      await expect(
        db.User.include('posts', (posts) => posts.select('title').count()).all(),
      ).rejects.toBeInstanceOf(UnreducibleRefinementError)
    },
    BOOT,
  )

  test(
    'a select() on the parent leaves the reduced relation on the row',
    async () => {
      const rows = await database
        .context(ada)
        .db.User.select('handle')
        .include('posts', (posts) => posts.count())
        .all()
      const users = byHandle(rows)
      expect(users.ada).toMatchObject({ handle: 'ada', posts: 3 })
      expect(Object.keys(users.ada as Record<string, unknown>).sort()).toEqual([
        'createdAt',
        'handle',
        'id',
        'posts',
        'updatedAt',
      ])
    },
    BOOT,
  )

  test(
    'aggregate over a read that composed select counts the same rows',
    async () => {
      const db = database.context(ada).db
      const projected = await db.Post.select('title').aggregate((rows) => ({
        total: rows.count(),
      }))
      const plain = await db.Post.aggregate((rows) => ({ total: rows.count() }))
      expect(projected).toEqual({ total: 3 })
      expect(plain).toEqual({ total: 3 })
      expect(projected).toEqual(plain)
    },
    BOOT,
  )
})

describe('distinct, distinctOn and cursor', () => {
  test(
    'distinct collapses rows that agree on the named column, within the Access Filter',
    async () => {
      const db = database.context(ada).db
      const unscoped = database.context(ada).sudo().db
      expect(await db.Post.distinct('kind').all()).toHaveLength(2)
      expect(await unscoped.Post.distinct('kind').all()).toHaveLength(3)
      expect(
        await db.Post.where({ views: { lt: 6 } })
          .distinct('kind')
          .all(),
      ).toHaveLength(1)
      expect(
        await unscoped.Post.where({ views: { lt: 6 } })
          .distinct('kind')
          .all(),
      ).toHaveLength(2)
    },
    BOOT,
  )

  test(
    'distinctOn keeps the first row per key in the order the read established',
    async () => {
      const rows = await database
        .context(ada)
        .db.Post.orderBy([{ kind: 'asc' }, { views: 'desc' }])
        .distinctOn('kind')
        .all()
      expect(rows.map((row) => row.title)).toEqual(['ada one', 'ada two'])
    },
    BOOT,
  )

  test(
    'a cursor resumes from a position on the axis the read is sorted along',
    async () => {
      const db = database.context(ada).db
      const sorted = db.Post.orderBy({ views: 'asc' })
      const all = await sorted.all()
      const resumed = await sorted.cursor({ views: all[0].views }).all()
      expect(resumed.map((row) => row.title)).toEqual(['ada two', 'ada one'])
    },
    BOOT,
  )

  test(
    'a cursor value that is a plain object is refused rather than returning an empty page',
    async () => {
      const sorted = database.context(ada).db.Post.orderBy({ views: 'asc' })
      const refused = await sorted
        .cursor({ views: { gt: 1 } })
        .all()
        .catch((error: unknown) => error)
      expect(refused).toBeInstanceOf(ValidationError)
    },
    BOOT,
  )

  test(
    'distinct names columns through the same read gate a where does',
    async () => {
      const db = database.context(ada).db
      const denied = await db.Post.distinct('editorNotes')
        .all()
        .catch((error: unknown) => error)
      const undeclared = await db.Post.distinct('nope')
        .all()
        .catch((error: unknown) => error)

      expect(denied).toBeInstanceOf(ValidationError)
      expect(undeclared).toBeInstanceOf(ValidationError)
      expect(messageOf(denied)).toBe(unqueryable('editorNotes'))
      expect(messageOf(undeclared)).toBe(unqueryable('nope'))
      expect(await db.Post.distinct('kind').all()).toHaveLength(2)
    },
    BOOT,
  )

  test(
    'a cursor key is refused by the axis it names, indistinguishably for all three reasons',
    async () => {
      const db = database.context(ada).db
      const sorted = db.Post.orderBy({ views: 'asc' })
      for (const key of ['editorNotes', 'nope', 'title']) {
        const refused = await sorted
          .cursor({ [key]: 'x' })
          .all()
          .catch((error: unknown) => error)
        expect(refused).toBeInstanceOf(ValidationError)
        expect(messageOf(refused)).toBe(unqueryable(key))
      }
      const onDeniedAxis = await db.Post.orderBy({ editorNotes: 'asc' })
        .cursor({ editorNotes: 'secret' })
        .all()
        .catch((error: unknown) => error)
      expect(onDeniedAxis).toBeInstanceOf(ValidationError)
      expect(messageOf(onDeniedAxis)).toBe(unqueryable('editorNotes'))
      expect(await sorted.cursor({ views: 2 }).all()).toHaveLength(2)
    },
    BOOT,
  )

  test(
    'distinctOn and a cursor need an order to resume along',
    async () => {
      const db = database.context(ada).db
      await expect(db.Post.distinctOn('kind').all()).rejects.toBeInstanceOf(ValidationError)
      await expect(db.Post.cursor({ views: 1 }).all()).rejects.toBeInstanceOf(ValidationError)
    },
    BOOT,
  )

  test(
    'distinctOn refuses an orderBy that does not lead with its columns',
    async () => {
      const db = database.context(ada).db
      await expect(
        db.Post.orderBy({ views: 'asc' }).distinctOn('kind').all(),
      ).rejects.toBeInstanceOf(ValidationError)
      await expect(
        db.Post.orderBy([{ views: 'asc' }, { kind: 'asc' }])
          .distinctOn('kind')
          .all(),
      ).rejects.toBeInstanceOf(ValidationError)
      expect(
        await db.Post.orderBy([{ views: 'desc' }, { kind: 'asc' }])
          .distinctOn('kind', 'views')
          .all(),
      ).toHaveLength(3)
    },
    BOOT,
  )

  test(
    'distinct and distinctOn refuse an empty column list',
    async () => {
      const db = database.context(ada).db
      await expect(db.Post.distinct().all()).rejects.toBeInstanceOf(ValidationError)
      await expect(db.Post.orderBy({ kind: 'asc' }).distinctOn().all()).rejects.toBeInstanceOf(
        ValidationError,
      )
    },
    BOOT,
  )

  test(
    'distinct refuses a declared field that is not a stored column',
    async () => {
      const db = database.context(ada).db
      const computed = await db.Post.distinct('shout')
        .all()
        .catch((error: unknown) => error)
      const absent = await db.Post.distinct('nope')
        .all()
        .catch((error: unknown) => error)

      expect(computed).toBeInstanceOf(ValidationError)
      expect(messageOf(computed)).toBe(messageOf(absent).replaceAll('nope', 'shout'))
    },
    BOOT,
  )

  test(
    'a second distinct is refused rather than replacing the first',
    async () => {
      const db = database.context(ada).db
      await expect(db.Post.distinct('kind').distinct('views').all()).rejects.toBeInstanceOf(
        ValidationError,
      )
      await expect(db.Post.distinct('kind').distinctOn('views').all()).rejects.toBeInstanceOf(
        ValidationError,
      )
      expect(
        await database.context(ada).db.Draft.distinct('title').distinct('title').all(),
      ).toEqual([])
    },
    BOOT,
  )

  test(
    'an aggregate over a distinct or paged read is refused rather than answered wrongly',
    async () => {
      const db = database.context(ada).db
      await expect(
        db.Post.distinct('kind').aggregate((aggregate) => ({ count: aggregate.count() })),
      ).rejects.toBeInstanceOf(ValidationError)
      await expect(
        db.Post.orderBy({ views: 'asc' })
          .cursor({ views: 1 })
          .aggregate((aggregate) => ({ count: aggregate.count() })),
      ).rejects.toBeInstanceOf(ValidationError)
    },
    BOOT,
  )
})

type Absent<T, K extends PropertyKey> = K extends keyof T ? never : true

const noGroupBy: Absent<SecuredQuery, 'groupBy'> = true
const noUpdateAll: Absent<SecuredQuery, 'updateAll'> = true
const noDeleteAll: Absent<SecuredQuery, 'deleteAll'> = true
const noCreateAll: Absent<SecuredQuery, 'createAll'> = true
const noCreateAndCount: Absent<SecuredQuery, 'createAndCount'> = true
const noUpdateAndCount: Absent<SecuredQuery, 'updateAndCount'> = true
const noDeleteAndCount: Absent<SecuredQuery, 'deleteAndCount'> = true
const noUpsert: Absent<SecuredQuery, 'upsert'> = true

describe('what the wrapper does not carry', () => {
  test('the compile-time fixtures hold', () => {
    expect([
      noGroupBy,
      noUpdateAll,
      noDeleteAll,
      noCreateAll,
      noCreateAndCount,
      noUpdateAndCount,
      noDeleteAndCount,
      noUpsert,
    ]).toEqual(Array.from({ length: 8 }, () => true))
  })

  test(
    'the built surface carries none of them either',
    async () => {
      const query = database.context(ada).db.Post
      for (const member of [
        'groupBy',
        'updateAll',
        'deleteAll',
        'createAll',
        'createAndCount',
        'updateAndCount',
        'deleteAndCount',
        'upsert',
      ]) {
        expect(Reflect.get(query, member)).toBeUndefined()
      }
      for (const member of ['where', 'all', 'first', 'aggregate']) {
        expect(typeof Reflect.get(query, member)).toBe('function')
      }
    },
    BOOT,
  )
})
