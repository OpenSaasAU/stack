import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { OrmRow, Session } from '../access/types.js'
import { checkbox, integer, relationship, text } from '../fields/index.js'
import { withOrigin } from '../origin.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { createPlanRecorder } from '../testing/plans.js'
import { ValidationError } from '../hooks/index.js'
import { WHERE_RELATION_MAX_DEPTH } from '../access/depth-limits.js'
import { AccessFilterRecursionError, type Where } from './vocabulary.js'
import type { VisibleRow, visibleWrittenRow } from './field-visibility.js'
import type { runWritePipeline } from '../context/write-pipeline.js'

const BOOT = 120_000

let ada: Session = {}
let bob: Session = {}

const blogConfig: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    User: {
      fields: {
        handle: text({ validation: { isRequired: true } }),
        posts: relationship({ ref: 'Post.author', many: true }),
        secrets: relationship({ ref: 'Secret.owner', many: true }),
        hidden: relationship({ ref: 'Secret', access: { read: () => false } }),
      },
      access: { operation: { query: () => true } },
    },
    Post: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        published: checkbox({ defaultValue: false }),
        views: integer({ defaultValue: 0 }),
        editorNotes: text({ access: { read: () => false } }),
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
    Widened: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        owner: text(),
      },
      access: { operation: { query: ({ session }) => ({ owner: session?.userId }) } },
    },
    SelfRef: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        parent: relationship({ ref: 'SelfRef.children' }),
        children: relationship({ ref: 'SelfRef.parent', many: true }),
      },
      access: {
        operation: { query: () => ({ parent: { some: { title: { equals: 'root' } } } }) },
      },
    },
    Left: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        rights: relationship({ ref: 'Right.left', many: true }),
      },
      access: { operation: { query: () => ({ rights: { some: {} } }) } },
    },
    Right: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        left: relationship({ ref: 'Left.rights' }),
      },
      access: { operation: { query: () => ({ left: { some: {} } }) } },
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
  return { userId: row.id }
}

async function seedBlog(): Promise<void> {
  ada = await seedUser('ada')
  bob = await seedUser('bob')
  await seed('Post', {
    title: "ada's published",
    published: true,
    views: 10,
    authorId: ada.userId,
    editorNotes: 'secret',
  })
  await seed('Post', {
    title: "ada's draft",
    published: false,
    views: 2,
    authorId: ada.userId,
  })
  await seed('Post', {
    title: "bob's published",
    published: true,
    views: 5,
    authorId: bob.userId,
  })
  await seed('Draft', { title: 'nobody may read this' })
}

function filterColumns(node: unknown): string[] {
  if (!isRecord(node)) return []
  const kind: unknown = node.kind
  if (kind === 'and' || kind === 'or') {
    const exprs: unknown = node.exprs
    return Array.isArray(exprs) ? exprs.flatMap((expr) => filterColumns(expr)) : []
  }
  const left: unknown = node.left
  if (isRecord(left) && typeof left.column === 'string') return [left.column]
  return []
}

function titles(rows: readonly Record<string, unknown>[]): unknown[] {
  return rows.map((row) => row.title).sort()
}

beforeAll(async () => {
  database = await createTestDatabase(blogConfig, { middleware: [recorder.middleware] })
}, BOOT)

afterAll(async () => {
  await database?.close()
})

beforeEach(async () => {
  await database.truncate()
  recorder.clear()
})

describe('a real round trip through the secured surface', () => {
  test(
    'a row written to the database is read back through context.db.<List>',
    async () => {
      const author = await seedUser('ada')
      const written = await seed('Post', {
        title: 'written by the driver',
        published: true,
        authorId: author.userId,
      })

      const rows = await database.context(author).db.Post.all()

      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        id: written.id,
        title: 'written by the driver',
        createdAt: written.createdAt,
      })
      expect(recorder.plans.some((plan) => plan.kind === 'select')).toBe(true)
    },
    BOOT,
  )

  test(
    'the round-trip assertion is falsifiable: a short-circuited read fails it',
    async () => {
      const author = await seedUser('ada')
      const written = await seed('Draft', { title: 'written by the driver' })

      const rows = await database.context(author).db.Draft.all()

      expect(rows).toEqual([])
      expect(() =>
        expect(rows[0]).toMatchObject({ id: written.id, title: 'written by the driver' }),
      ).toThrow()
    },
    BOOT,
  )
})

describe('Silent failure', () => {
  beforeEach(async () => {
    await seedBlog()
    recorder.clear()
  })

  test(
    'an anonymous session sees exactly the published rows',
    async () => {
      const rows = await database.context(null).db.Post.all()
      expect(titles(rows)).toEqual(["ada's published", "bob's published"])
    },
    BOOT,
  )

  test(
    'an author sees exactly their own rows, published or not',
    async () => {
      const rows = await database.context(ada).db.Post.all()
      expect(titles(rows)).toEqual(["ada's draft", "ada's published"])
    },
    BOOT,
  )

  test(
    'another user sees exactly their own rows',
    async () => {
      const rows = await database.context(bob).db.Post.all()
      expect(titles(rows)).toEqual(["bob's published"])
    },
    BOOT,
  )

  test(
    'a denied list is indistinguishable from an empty one',
    async () => {
      const context = database.context(ada)
      expect(await context.db.Draft.all()).toEqual(await context.db.Empty.all())
      expect(await context.db.Draft.first()).toEqual(await context.db.Empty.first())
      expect(await context.db.Draft.first()).toBeNull()
    },
    BOOT,
  )

  test(
    'a denied read reaches no database at all',
    async () => {
      await database.context(ada).db.Draft.all()
      expect(recorder.plans).toEqual([])
    },
    BOOT,
  )

  test(
    'first() returns one row this session may see',
    async () => {
      const row = await database.context(bob).db.Post.first()
      expect(row).toMatchObject({ title: "bob's published" })
    },
    BOOT,
  )
})

describe('the Access Filter is a filter entry', () => {
  beforeEach(async () => {
    await seedBlog()
    recorder.clear()
  })

  test(
    "it is ANDed with the caller's predicate rather than merged into it",
    async () => {
      const rows = await database.context(ada).db.Post.where({ published: true }).all()

      expect(titles(rows)).toEqual(["ada's published"])
      expect(recorder.plans).toHaveLength(1)
      const where: unknown = isRecord(recorder.plans[0].ast)
        ? Reflect.get(recorder.plans[0].ast, 'where')
        : undefined
      expect(isRecord(where) ? where.kind : undefined).toBe('and')
      expect(filterColumns(where)).toEqual(['published', 'authorId'])
    },
    BOOT,
  )

  test(
    'a read with no caller predicate carries the access filter alone',
    async () => {
      await database.context(ada).db.Post.all()

      const where: unknown = isRecord(recorder.plans[0].ast)
        ? Reflect.get(recorder.plans[0].ast, 'where')
        : undefined
      expect(filterColumns(where)).toEqual(['authorId'])
    },
    BOOT,
  )

  test(
    'sudo carries the caller predicate and no access filter',
    async () => {
      const rows = await database.context(ada).sudo().db.Post.where({ published: false }).all()

      expect(titles(rows)).toEqual(["ada's draft"])
      const where: unknown = isRecord(recorder.plans[0].ast)
        ? Reflect.get(recorder.plans[0].ast, 'where')
        : undefined
      expect(filterColumns(where)).toEqual(['published'])
    },
    BOOT,
  )
})

describe('a composed read is an immutable value', () => {
  beforeEach(async () => {
    await seedBlog()
    recorder.clear()
  })

  test(
    'narrowing a query leaves the query it was narrowed from alone',
    async () => {
      const base = database.context(ada).db.Post.where({ published: false })
      const narrowed = base.where({ title: "ada's published" })

      expect(titles(await narrowed.all())).toEqual([])
      expect(titles(await base.all())).toEqual(["ada's draft"])
    },
    BOOT,
  )

  test(
    'no Collection and no CollectionState is reachable from the wrapper',
    async () => {
      const query = database.context(ada).db.Post.where({ published: true })

      expect(Object.keys(query).sort()).toEqual([
        'aggregate',
        'all',
        'cursor',
        'distinct',
        'distinctOn',
        'first',
        'forUpdate',
        'include',
        'limit',
        'nearest',
        'offset',
        'orderBy',
        'select',
        'where',
      ])
      for (const member of ['state', 'ctx', 'modelName', 'registry', 'tableName']) {
        expect(Reflect.get(query, member)).toBeUndefined()
      }
    },
    BOOT,
  )
})

describe('Field Visibility', () => {
  beforeEach(async () => {
    await seedBlog()
    recorder.clear()
  })

  test(
    'a field this session cannot read is absent from the row',
    async () => {
      const rows = await database.context(ada).db.Post.where({ published: true }).all()
      expect(rows[0]).toMatchObject({ title: "ada's published" })
      expect(rows[0].editorNotes).toBeUndefined()
    },
    BOOT,
  )

  test(
    'a predicate naming a field this session cannot read is refused',
    async () => {
      await expect(
        database.context(ada).db.Post.where({ editorNotes: 'secret' }).all(),
      ).rejects.toThrow(/editorNotes/)
    },
    BOOT,
  )

  test(
    'a predicate naming a column the list does not declare is refused',
    async () => {
      await expect(database.context(ada).db.Post.where({ nope: 'x' }).all()).rejects.toThrow(/nope/)
    },
    BOOT,
  )
})

describe('the Where vocabulary', () => {
  beforeEach(async () => {
    await seedBlog()
    recorder.clear()
  })

  const owned = (predicate: Where) => database.context(ada).sudo().db.Post.where(predicate)

  test(
    'every scalar operator lowers and returns the rows it names',
    async () => {
      expect(titles(await owned({ title: { equals: "ada's draft" } }).all())).toEqual([
        "ada's draft",
      ])
      expect(titles(await owned({ title: { not: "ada's draft" } }).all())).toEqual([
        "ada's published",
        "bob's published",
      ])
      expect(titles(await owned({ views: { in: [2, 5] } }).all())).toEqual([
        "ada's draft",
        "bob's published",
      ])
      expect(titles(await owned({ views: { notIn: [2, 5] } }).all())).toEqual(["ada's published"])
      expect(titles(await owned({ views: { lt: 5 } }).all())).toEqual(["ada's draft"])
      expect(titles(await owned({ views: { lte: 5 } }).all())).toEqual([
        "ada's draft",
        "bob's published",
      ])
      expect(titles(await owned({ views: { gt: 5 } }).all())).toEqual(["ada's published"])
      expect(titles(await owned({ views: { gte: 5 } }).all())).toEqual([
        "ada's published",
        "bob's published",
      ])
      expect(titles(await owned({ title: { contains: 'draft' } }).all())).toEqual(["ada's draft"])
    },
    BOOT,
  )

  test(
    'operators on one column are ANDed',
    async () => {
      expect(titles(await owned({ views: { gte: 2, lt: 10 } }).all())).toEqual([
        "ada's draft",
        "bob's published",
      ])
    },
    BOOT,
  )

  test(
    'contains is case-insensitive and matches a literal per-cent sign',
    async () => {
      await seed('Post', { title: '50% off, ADA', published: true, views: 1, authorId: ada.userId })

      expect(titles(await owned({ title: { contains: 'ada' } }).all())).toEqual([
        '50% off, ADA',
        "ada's draft",
        "ada's published",
      ])
      expect(titles(await owned({ title: { contains: '50%' } }).all())).toEqual(['50% off, ADA'])
      expect(titles(await owned({ title: { contains: '%' } }).all())).toEqual(['50% off, ADA'])
    },
    BOOT,
  )

  test(
    'equals: null is IS NULL and not: null is IS NOT NULL',
    async () => {
      await seed('Post', { title: 'unowned', published: true, views: 0 })

      expect(titles(await owned({ author: { some: {} } }).all())).toEqual([
        "ada's draft",
        "ada's published",
        "bob's published",
      ])
      expect(titles(await owned({ authorId: { equals: null } }).all())).toEqual(['unowned'])
      expect(titles(await owned({ authorId: { not: null } }).all())).toEqual([
        "ada's draft",
        "ada's published",
        "bob's published",
      ])
    },
    BOOT,
  )

  test(
    'AND, OR and NOT combine predicates',
    async () => {
      expect(
        titles(
          await owned({
            OR: [{ title: { contains: 'draft' } }, { views: { equals: 5 } }],
          }).all(),
        ),
      ).toEqual(["ada's draft", "bob's published"])

      expect(
        titles(await owned({ AND: [{ published: true }, { views: { gt: 5 } }] }).all()),
      ).toEqual(["ada's published"])

      expect(titles(await owned({ NOT: { published: true } }).all())).toEqual(["ada's draft"])
    },
    BOOT,
  )

  test(
    'NOT over a list excludes every branch, and an empty list constrains nothing',
    async () => {
      expect(
        titles(
          await owned({
            NOT: [{ title: { contains: 'draft' } }, { views: { equals: 5 } }],
          }).all(),
        ),
      ).toEqual(["ada's published"])
      expect(titles(await owned({ NOT: [] }).all())).toEqual(titles(await owned({}).all()))
    },
    BOOT,
  )

  test(
    'a relation quantifier lowers to an EXISTS over the related list',
    async () => {
      const handles = async (predicate: Where): Promise<unknown[]> =>
        (await database.context(ada).db.User.where(predicate).all()).map((row) => row.handle).sort()

      expect(await handles({ posts: { some: { published: false } } })).toEqual(['ada'])
      expect(await handles({ posts: { none: { published: false } } })).toEqual(['bob'])
      expect(await handles({ posts: { some: {} } })).toEqual(['ada'])
    },
    BOOT,
  )

  test(
    'a relation predicate ANDs the related list access filter inside the EXISTS',
    async () => {
      const handles = async (predicate: Where): Promise<unknown[]> =>
        (await database.context(null).db.User.where(predicate).all())
          .map((row) => row.handle)
          .sort()

      expect(await handles({ posts: { some: { published: false } } })).toEqual([])
      expect(await handles({ posts: { some: {} } })).toEqual(['ada', 'bob'])
      expect(await handles({ posts: { none: { published: true } } })).toEqual([])
    },
    BOOT,
  )

  test(
    'every asks whether every VISIBLE row matches, so an invisible row decides nothing',
    async () => {
      const handles = async (session: Session | null, predicate: Where): Promise<unknown[]> =>
        (await database.context(session).db.User.where(predicate).all())
          .map((row) => row.handle)
          .sort()

      expect(await handles(null, { posts: { every: { published: true } } })).toEqual(['ada', 'bob'])
      expect(await handles(null, { posts: { every: { published: false } } })).toEqual([])

      expect(await handles(ada, { posts: { every: { published: true } } })).toEqual(['bob'])
    },
    BOOT,
  )

  test(
    'a related list the session cannot query is the empty set',
    async () => {
      const context = database.context(ada)
      await seed('Secret', { code: 'shh', ownerId: ada.userId })

      expect(await context.db.User.where({ secrets: { some: {} } }).all()).toEqual([])
      expect(
        (await context.db.User.where({ secrets: { none: {} } }).all()).map((row) => row.handle),
      ).toEqual(['ada', 'bob'])
      expect(
        (await context.db.User.where({ secrets: { every: {} } }).all()).map((row) => row.handle),
      ).toEqual(['ada', 'bob'])
    },
    BOOT,
  )

  test(
    "orderBy sorts by the list's own columns",
    async () => {
      const context = database.context(ada).sudo()
      expect(titles(await context.db.Post.orderBy({ views: 'asc' }).all())).toEqual([
        "ada's draft",
        "ada's published",
        "bob's published",
      ])
      expect(
        (await context.db.Post.orderBy({ views: 'desc' }).all()).map((row) => row.views),
      ).toEqual([10, 5, 2])
    },
    BOOT,
  )

  test(
    'orderBy places empty values where nulls says, on either direction',
    async () => {
      const context = database.context(ada).sudo()
      const first = async (order: Parameters<typeof context.db.Post.orderBy>[0]) =>
        (await context.db.Post.orderBy(order).orderBy({ title: 'asc' }).all()).map(
          (row) => row.title,
        )[0]
      expect(await first({ editorNotes: 'desc' })).toBe("ada's draft")
      expect(await first({ editorNotes: { direction: 'desc', nulls: 'last' } })).toBe(
        "ada's published",
      )
      expect(await first({ editorNotes: { direction: 'asc', nulls: 'first' } })).toBe("ada's draft")
    },
    BOOT,
  )

  test(
    'orderBy refuses a sort object that is not a direction with nulls',
    async () => {
      const context = database.context(ada).sudo()
      await expect(
        // @ts-expect-error nulls is "first" or "last"
        context.db.Post.orderBy({ views: { direction: 'desc', nulls: 'middle' } }).all(),
      ).rejects.toThrow(/nulls: "first" \| "last"/)
    },
    BOOT,
  )

  test(
    'orderBy is scalar-only: a relation is refused',
    async () => {
      await expect(database.context(ada).db.Post.orderBy({ author: 'asc' }).all()).rejects.toThrow(
        /scalar columns only/,
      )
    },
    BOOT,
  )
})

describe("the engine's own recursion is bounded", () => {
  test(
    'an Access Filter that expands into itself refuses the read and names the lists',
    async () => {
      await expect(database.context(ada).db.SelfRef.all()).rejects.toThrow(
        /Access Filter on "SelfRef" is cyclic.*SelfRef → SelfRef/s,
      )
      expect(recorder.plans).toEqual([])
    },
    BOOT,
  )

  test(
    'two lists whose Access Filters reference each other are refused the same way',
    async () => {
      await expect(database.context(ada).db.Left.all()).rejects.toThrow(
        /is cyclic.*Left → Right → Left/s,
      )
      await expect(database.context(ada).db.Right.all()).rejects.toThrow(
        /is cyclic.*Right → Left → Right/s,
      )
      expect(recorder.plans).toEqual([])
    },
    BOOT,
  )

  test(
    'the refusal is loud, not a truncated filter: no rows come back either way',
    async () => {
      await seed('SelfRef', { title: 'root' })
      await expect(database.context(ada).db.SelfRef.all()).rejects.toThrow(
        AccessFilterRecursionError,
      )
    },
    BOOT,
  )
})

describe('the vocabulary is closed, and refusing is not an oracle', () => {
  beforeEach(async () => {
    await seedBlog()
    recorder.clear()
  })

  const message = async (run: Promise<unknown>): Promise<string> => {
    try {
      await run
    } catch (error) {
      if (error instanceof ValidationError) return error.errors.join(' ')
      throw error
    }
    throw new Error('the read was expected to be refused')
  }

  test(
    'an unknown key names the list and the key',
    async () => {
      await expect(database.context(ada).db.Post.where({ nope: 'x' }).all()).rejects.toThrow(
        /Cannot query "Post" — "nope"/,
      )
    },
    BOOT,
  )

  test(
    'an unknown operator names the list and the key',
    async () => {
      await expect(
        database
          .context(ada)
          .db.Post.where({ title: { startsWith: 'ada' } })
          .all(),
      ).rejects.toThrow(/Cannot query "Post" — "title" was given "startsWith"/)
    },
    BOOT,
  )

  test(
    'sudo is refused identically: an unknown operator is a bug, not a permission',
    async () => {
      const context = database.context(ada).sudo()
      await expect(context.db.Post.where({ nope: 'x' }).all()).rejects.toThrow(
        /Cannot query "Post" — "nope"/,
      )
      await expect(context.db.Post.where({ title: { mode: 'insensitive' } }).all()).rejects.toThrow(
        /is not part of the Where vocabulary/,
      )
      expect(recorder.plans).toEqual([])
    },
    BOOT,
  )

  test(
    'a read-denied field is refused identically to one the list does not declare',
    async () => {
      const context = database.context(ada)
      const denied = await message(context.db.Post.where({ editorNotes: 'secret' }).all())
      const absent = await message(context.db.Post.where({ nope: 'secret' }).all())

      expect(denied.replace('editorNotes', 'nope')).toBe(absent)
    },
    BOOT,
  )

  test(
    'orderBy refuses a read-denied relationship exactly as it refuses an absent key',
    async () => {
      const context = database.context(ada)
      const denied = await message(context.db.User.orderBy({ hidden: 'asc' }).all())
      const absent = await message(context.db.User.orderBy({ nope: 'asc' }).all())

      expect(denied.replace('hidden', 'nope')).toBe(absent)
      expect(denied).not.toMatch(/scalar columns only/)
    },
    BOOT,
  )

  test(
    'a nested predicate is validated whether or not the related list is queryable',
    async () => {
      const context = database.context(ada)
      const denied = await message(context.db.User.where({ secrets: { some: { nope: 1 } } }).all())
      const queryable = await message(context.db.User.where({ posts: { some: { nope: 1 } } }).all())

      expect(denied).toBe('Cannot query "Secret" — "nope" is not a queryable field of this list.')
      expect(denied.replace('Secret', 'Post')).toBe(queryable)
    },
    BOOT,
  )

  test(
    'a denied caller never reaches key validation at all',
    async () => {
      expect(await database.context(ada).db.Draft.where({ nope: 'x' }).all()).toEqual([])
      expect(recorder.plans).toEqual([])
    },
    BOOT,
  )
})

describe('the lowering is total', () => {
  test(
    'a bare `undefined` is refused rather than dropped',
    async () => {
      await expect(database.context(ada).db.Post.where({ title: undefined }).all()).rejects.toThrow(
        /is undefined/,
      )
    },
    BOOT,
  )

  test(
    'the same rule spelled `{ equals: undefined }` is refused identically',
    async () => {
      await expect(
        database
          .context(ada)
          .db.Post.where({ title: { equals: undefined } })
          .all(),
      ).rejects.toThrow(/is undefined/)
    },
    BOOT,
  )

  test(
    'an Access Filter that yields undefined refuses the read instead of widening it',
    async () => {
      await seed('Widened', { title: "ada's", owner: 'ada' })
      await seed('Widened', { title: "bob's", owner: 'bob' })

      await expect(database.context(null).db.Widened.all()).rejects.toThrow(/is undefined/)
      expect(titles(await database.context({ userId: 'ada' }).db.Widened.all())).toEqual(["ada's"])
    },
    BOOT,
  )
})

describe('every terminal runs inside the engine origin', () => {
  beforeEach(async () => {
    await seedBlog()
    recorder.clear()
  })

  test(
    'all() and first() compile their plans under the engine stamp',
    async () => {
      const context = database.context(ada)
      await context.db.Post.all()
      await context.db.Post.where({ published: true }).first()

      expect(recorder.plans).toHaveLength(2)
      expect(recorder.plans.map((plan) => plan.origin)).toEqual(['engine', 'engine'])
    },
    BOOT,
  )
})

describe('context.db is keyed by the PascalCase list name', () => {
  test(
    'the list key is the config spelling and the camelCase key is absent',
    async () => {
      const context = database.context(null)
      expect(typeof context.db.Post.all).toBe('function')
      expect(Reflect.get(context.db, 'post')).toBeUndefined()
      expect(Object.keys(context.db).sort()).toEqual([
        'Draft',
        'Empty',
        'Left',
        'Post',
        'Right',
        'Secret',
        'SelfRef',
        'User',
        'Widened',
      ])
    },
    BOOT,
  )

  test(
    'getDbKey is gone from the package entry',
    async () => {
      const core: Record<string, unknown> = await import('../index.js')
      expect('getDbKey' in core).toBe(false)
      expect(typeof core.getUrlKey).toBe('function')
    },
    BOOT,
  )
})

describe('a predicate over the size limits', () => {
  function tooDeep(): Where {
    let where: Where = { title: { equals: 'x' } }
    for (let level = 0; level <= WHERE_RELATION_MAX_DEPTH; level++) {
      where = level % 2 === 0 ? { posts: { some: where } } : { author: { some: where } }
    }
    return where
  }

  const refusal = /nests relations more than/

  test(
    'is refused on the read itself, sudo included',
    async () => {
      const context = database.context(null)
      await expect(context.db.User.where(tooDeep()).all()).rejects.toThrow(refusal)
      await expect(context.sudo().db.User.where(tooDeep()).first()).rejects.toThrow(refusal)
    },
    BOOT,
  )

  test(
    'is refused inside an include and inside a combine branch',
    async () => {
      const { db } = database.context(null).sudo()
      await expect(
        db.User.include('posts', (posts) => posts.where(tooDeep())).all(),
      ).rejects.toThrow(refusal)
      await expect(
        db.User.include('posts', (posts) => posts.combine({ rows: posts.where(tooDeep()) })).all(),
      ).rejects.toThrow(refusal)
    },
    BOOT,
  )
})

describe('a secured read materialises', () => {
  test(
    'neither the composed read nor a terminal can be streamed',
    async () => {
      const { db } = database.context(null)
      const read = db.Post.where({ published: { equals: true } })
      const running = [read.all(), read.first(), read.aggregate((a) => ({ total: a.count() }))]

      for (const value of [read, ...running]) {
        expect(Symbol.asyncIterator in value).toBe(false)
      }
      await Promise.all(running)
    },
    BOOT,
  )
})

describe('the funnel is a compile error to bypass, not a review rule (issue #1386)', () => {
  test('an unbranded row is not assignable where VisibleRow is expected', () => {
    const raw: OrmRow[] = []
    // @ts-expect-error `raw` carries no VisibleRow brand — only `visibleRows` mints one.
    const asVisible: VisibleRow[] = raw
    void asVisible
  })

  test("an unbranded row is not assignable to a write's return", () => {
    const raw: OrmRow = {}
    // @ts-expect-error `raw` carries no VisibleRow brand — a write returns what `visibleRows` mints.
    const written: Awaited<ReturnType<typeof visibleWrittenRow>> = raw
    // @ts-expect-error `raw` carries no VisibleRow brand — a write returns what `visibleRows` mints.
    const returned: Awaited<ReturnType<typeof runWritePipeline>> = raw
    void written
    void returned
  })
})
