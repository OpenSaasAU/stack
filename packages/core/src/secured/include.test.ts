import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { Session } from '../access/types.js'
import { checkbox, relationship, text, virtual } from '../fields/index.js'
import { withOrigin } from '../origin.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { createPlanRecorder } from '../testing/plans.js'
import { AccessScopeDepthExceededError } from '../access/errors.js'
import { ValidationError } from '../hooks/index.js'
import {
  DECLARED_ROWS_BRANCH_KEY,
  DuplicateIncludeError,
  InvalidRefinementError,
  MultipleCombineRowBranchesError,
  ReservedCombineKeyError,
} from './include.js'

const BOOT = 120_000

let ada: Session = {}
let bob: Session = {}

function chain(length: number): OpenSaasConfig['lists'] {
  const names = Array.from({ length }, (_, index) => `C${index + 1}`)
  const lists: OpenSaasConfig['lists'] = {}
  names.forEach((name, index) => {
    const next = names[index + 1]
    const previous = names[index - 1]
    lists[name] = {
      fields: {
        label: text({ validation: { isRequired: true } }),
        ...(next ? { next: relationship({ ref: `${next}.prev`, many: true }) } : {}),
        ...(previous
          ? {
              prev: relationship({ ref: `${previous}.next` }),
              summary: virtual({
                type: 'string',
                needs: ['prev'],
                hooks: { resolveOutput: () => 'summary' },
              }),
            }
          : {}),
      },
      access: { operation: { query: () => true } },
    }
  })
  return lists
}

const blogConfig: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    User: {
      fields: {
        handle: text({ validation: { isRequired: true } }),
        posts: relationship({ ref: 'Post.author', many: true }),
        secrets: relationship({ ref: 'Secret.owner', many: true }),
        notes: relationship({ ref: 'Note.owner', many: true }),
        badge: relationship({ ref: 'Badge.user' }),
      },
      access: {
        operation: { query: ({ session }) => ({ handle: { equals: session?.handle ?? '' } }) },
      },
    },
    Badge: {
      fields: {
        label: text({ validation: { isRequired: true } }),
        user: relationship({ ref: 'User.badge' }),
      },
      access: { operation: { query: () => true } },
    },
    Post: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        published: checkbox({ defaultValue: false }),
        author: relationship({ ref: 'User.posts' }),
        mappedAuthor: relationship({
          ref: 'User',
          db: { foreignKey: { map: 'mapped_author_id' } },
        }),
        category: relationship({ ref: 'Category' }),
        editorNotes: text({ access: { read: () => false } }),
        hiddenEditor: relationship({ ref: 'User', access: { read: () => false } }),
        declaredEditor: relationship({ ref: 'User', access: { read: () => false } }),
        reviewer: relationship({
          ref: 'User',
          access: { read: ({ item }) => item?.published === true },
        }),
        summary: virtual({
          type: 'string',
          needs: ['declaredEditor'],
          hooks: { resolveOutput: () => 'summary' },
        }),
      },
      access: { operation: { query: () => true } },
    },
    Category: {
      fields: { name: text({ validation: { isRequired: true } }) },
      access: { operation: { query: () => true } },
    },
    Note: {
      fields: {
        body: text({ validation: { isRequired: true } }),
        pinned: checkbox({ defaultValue: false }),
        owner: relationship({ ref: 'User.notes' }),
        category: relationship({ ref: 'Category' }),
      },
      access: { operation: { query: () => ({ pinned: { equals: true } }) } },
    },
    Secret: {
      fields: {
        code: text({ validation: { isRequired: true } }),
        owner: relationship({ ref: 'User.secrets' }),
      },
    },
    ...chain(7),
  },
}

const recorder = createPlanRecorder()
let database: TestDatabase

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function combinedValue(value: unknown): { items: Record<string, unknown>[]; total: number } {
  if (!isRecord(value) || !Array.isArray(value.items) || typeof value.total !== 'number') {
    throw new Error('not a combined relation')
  }
  return { items: value.items.filter(isRecord), total: value.total }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function containsExactValue(value: unknown, needle: string): boolean {
  if (value === needle) return true
  if (Array.isArray(value)) return value.some((entry) => containsExactValue(entry, needle))
  if (isRecord(value))
    return Object.values(value).some((entry) => containsExactValue(entry, needle))
  return false
}

function unqueryable(key: string, listName = 'Post'): string {
  return `Validation failed: Cannot query "${listName}" — "${key}" is not a queryable field of this list.`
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

function includedRelations(plan: { ast: unknown } | undefined): string[] {
  if (plan === undefined || !isRecord(plan.ast)) return []
  const projection: unknown = Reflect.get(plan.ast, 'projection')
  if (!Array.isArray(projection)) return []
  return projection
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .filter((item) => isRecord(item.expr) && item.expr.kind === 'subquery')
    .map((item) => String(item.alias))
}

async function seedBlog(): Promise<void> {
  const adaRow = await seed('User', { handle: 'ada' })
  ada = { userId: adaRow.id, handle: 'ada' }
  const bobRow = await seed('User', { handle: 'bob' })
  bob = { userId: bobRow.id, handle: 'bob' }

  await seed('Badge', { label: "ada's badge", userId: adaRow.id })
  await seed('Secret', { code: 'nobody may read this', ownerId: adaRow.id })
  const category = await seed('Category', { name: 'essays' })
  const note = { ownerId: adaRow.id, categoryId: category.id }
  await seed('Note', { body: 'pinned note', pinned: true, ...note })
  await seed('Note', { body: 'loose note', pinned: false, ...note })

  await seed('Post', {
    title: "ada's published",
    published: true,
    authorId: adaRow.id,
    mappedAuthorId: bobRow.id,
    categoryId: category.id,
    editorNotes: 'secret',
    hiddenEditorId: bobRow.id,
    declaredEditorId: bobRow.id,
    reviewerId: adaRow.id,
  })
  await seed('Post', {
    title: "bob's draft",
    published: false,
    authorId: bobRow.id,
    reviewerId: adaRow.id,
  })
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

describe('One hop', () => {
  test(
    'a named relation comes back on every row, and nothing else does',
    async () => {
      const rows = await database
        .context(ada)
        .db.Post.where({ title: "ada's published" })
        .include('author')
        .all()

      expect(rows).toHaveLength(1)
      expect(rows[0].author).toMatchObject({ handle: 'ada' })
      expect(isRecord(rows[0].author) ? rows[0].author.posts : 'absent').toBeUndefined()
    },
    BOOT,
  )

  test(
    'a refinement narrows, sorts and pages the related rows',
    async () => {
      await seed('Post', { title: "ada's second", published: true, authorId: ada.userId })

      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) =>
          posts
            .where({ published: { equals: true } })
            .orderBy({ title: 'desc' })
            .limit(1),
        )
        .all()

      expect(rows).toHaveLength(1)
      expect(rows[0].posts).toEqual([expect.objectContaining({ title: "ada's second" })])
    },
    BOOT,
  )

  test(
    'a one-to-one reads from either side',
    async () => {
      const fromUser = await database.context(ada).db.User.include('badge').all()
      expect(fromUser).toHaveLength(1)
      expect(fromUser[0].badge).toMatchObject({ label: "ada's badge" })

      const fromBadge = await database.context(ada).db.Badge.include('user').all()
      expect(fromBadge).toHaveLength(1)
      expect(fromBadge[0].user).toMatchObject({ handle: 'ada' })
    },
    BOOT,
  )

  test(
    'a refinement that returns nothing is refused rather than dropped',
    async () => {
      expect(() =>
        database.context(ada).db.Post.include('author', (author) => {
          author.where({ handle: { equals: 'ada' } })
          return undefined as never
        }),
      ).toThrow(InvalidRefinementError)
    },
    BOOT,
  )
})

describe('the Access Filter rides into the include', () => {
  test(
    'a to-one the session cannot read is null and the parent row is kept',
    async () => {
      const rows = await database
        .context(ada)
        .db.Post.where({ title: "bob's draft" })
        .include('author')
        .all()

      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ title: "bob's draft" })
      expect(rows[0].author).toBeNull()
      expect('author' in rows[0]).toBe(true)
    },
    BOOT,
  )

  test(
    'a to-many scoped to nothing is [] with the key present',
    async () => {
      const rows = await database.context(ada).db.User.include('secrets').all()

      expect(rows).toHaveLength(1)
      expect(rows[0].secrets).toEqual([])
      expect(includedRelations(recorder.plans[0])).toEqual(['secrets'])
    },
    BOOT,
  )

  test(
    'the shape of the result does not vary by session',
    async () => {
      const seen = await database.context(ada).db.Post.include('author').all()
      const unseen = await database.context(bob).db.Post.include('author').all()

      expect(seen.map((row) => Object.keys(row).sort())).toEqual(
        unseen.map((row) => Object.keys(row).sort()),
      )
      expect(seen.map((row) => row.author === null)).toEqual([false, true])
      expect(unseen.map((row) => row.author === null)).toEqual([true, false])
    },
    BOOT,
  )

  test(
    "the refinement carries the related list's filter, not the parent's",
    async () => {
      await database.context(ada).db.Post.include('author').all()

      const [plan] = recorder.plans
      expect(includedRelations(plan).sort()).toEqual(['author', 'declaredEditor'])
      expect(JSON.stringify(plan.ast)).toContain('"value":"ada"')
    },
    BOOT,
  )

  test(
    'sudo carries no access filter into the include',
    async () => {
      const rows = await database
        .context(ada)
        .sudo()
        .db.Post.where({ title: "bob's draft" })
        .include('author')
        .all()

      expect(rows[0].author).toMatchObject({ handle: 'bob' })
    },
    BOOT,
  )
})

describe('Field Visibility is the boundary, not the omission', () => {
  test(
    'a row-independent-denied relation is absent from the recorded plan',
    async () => {
      const rows = await database.context(ada).db.Post.include('hiddenEditor').all()

      expect(includedRelations(recorder.plans[0])).toEqual(['declaredEditor'])
      for (const row of rows) expect(row.hiddenEditor).toBeUndefined()
    },
    BOOT,
  )

  test(
    'a row-dependent-denied relation is fetched and stripped after the query',
    async () => {
      const rows = await database.context(ada).db.Post.include('reviewer').all()

      expect(includedRelations(recorder.plans[0]).sort()).toEqual(['declaredEditor', 'reviewer'])
      const published = rows.find((row) => row.published === true)
      const draft = rows.find((row) => row.published === false)
      expect(draft).toBeDefined()
      expect(published?.reviewer).toMatchObject({ handle: 'ada' })
      expect(draft?.reviewer).toBeUndefined()
      expect(draft?.reviewerId).not.toBe(ada.userId)
      expect(containsExactValue(draft, 'ada')).toBe(false)
    },
    BOOT,
  )

  test(
    'a relation in a live declared dependency set is fetched and still stripped',
    async () => {
      const rows = await database.context(ada).db.Post.include('declaredEditor').all()

      expect(includedRelations(recorder.plans[0])).toEqual(['declaredEditor'])
      for (const row of rows) expect(row.declaredEditor).toBeUndefined()
    },
    BOOT,
  )

  test(
    'a denied relation reached under sudo is neither omitted nor stripped',
    async () => {
      const rows = await database
        .context(ada)
        .sudo()
        .db.Post.where({ title: "ada's published" })
        .include('hiddenEditor')
        .all()

      expect(includedRelations(recorder.plans[0]).sort()).toEqual([
        'declaredEditor',
        'hiddenEditor',
      ])
      expect(rows[0].hiddenEditor).toMatchObject({ handle: 'bob' })
    },
    BOOT,
  )
})

describe("the foreign key follows the relation's own visibility", () => {
  test(
    'a to-one the Access Filter scoped away leaves no id behind',
    async () => {
      const [row] = await database
        .context(ada)
        .db.Post.where({ title: "bob's draft" })
        .include('author')
        .all()

      expect(row.author).toBeNull()
      expect(row.authorId).toBeNull()
      expect(row.authorId).not.toBe(bob.userId)
    },
    BOOT,
  )

  test(
    'a renamed foreign-key column is treated no differently',
    async () => {
      const [row] = await database
        .context(ada)
        .db.Post.where({ title: "ada's published" })
        .include('mappedAuthor')
        .all()

      expect(row.mappedAuthor).toBeNull()
      expect(row.mappedAuthorId).toBeNull()
      expect(row.mappedAuthorId).not.toBe(bob.userId)
    },
    BOOT,
  )

  test(
    'a row-dependent denial takes the foreign key with it',
    async () => {
      const rows = await database.context(ada).db.Post.include('reviewer').all()
      const draft = rows.find((row) => row.published === false)

      expect(draft?.reviewer).toBeUndefined()
      expect(draft?.reviewerId).toBeNull()
      expect(draft?.reviewerId).not.toBe(ada.userId)
    },
    BOOT,
  )

  test(
    'a visible to-one keeps its own id',
    async () => {
      const [row] = await database
        .context(ada)
        .db.Post.where({ title: "ada's published" })
        .include('author')
        .all()

      expect(row.author).toMatchObject({ handle: 'ada' })
      expect(row.authorId).toBe(ada.userId)
    },
    BOOT,
  )

  test(
    'a read-denied relation is unqueryable under its foreign key too',
    async () => {
      const denied = database
        .context(ada)
        .db.Post.where({ hiddenEditorId: { not: null } })
        .all()
      const undeclared = database
        .context(ada)
        .db.Post.where({ nopeId: { not: null } })
        .all()

      await expect(denied).rejects.toThrow(/not a queryable field/)
      await expect(undeclared).rejects.toThrow(/not a queryable field/)
    },
    BOOT,
  )
})

describe('a nested to-one executes rather than colliding (#1236)', () => {
  test(
    'a to-one under its default-mapped foreign key is served nested',
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) => posts.include('author'))
        .all()

      expect(rows).toHaveLength(1)
      expect(rows[0].posts).toEqual([
        expect.objectContaining({
          title: "ada's published",
          author: expect.objectContaining({ handle: 'ada' }),
        }),
      ])
    },
    BOOT,
  )

  test(
    'a to-one whose column is explicitly renamed behaves identically nested',
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) => posts.include('mappedAuthor'))
        .all()

      expect(rows).toHaveLength(1)
      expect(rows[0].posts).toEqual([
        expect.objectContaining({ title: "ada's published", mappedAuthor: null }),
      ])
    },
    BOOT,
  )
})

describe('a relation named twice is refused', () => {
  test(
    'the refusal names the relation, at the top level and inside a refinement',
    async () => {
      const top = database
        .context(ada)
        .db.Post.include('author')
        .include('author', (author) => author.where({ handle: { equals: 'ada' } }))
        .all()
      const nested = database
        .context(ada)
        .db.User.include('posts', (posts) => posts.include('category').include('category'))
        .all()

      await expect(top).rejects.toThrow(DuplicateIncludeError)
      await expect(top).rejects.toThrow(/author/)
      await expect(nested).rejects.toThrow(/category/)
      expect(recorder.plans).toEqual([])
    },
    BOOT,
  )
})

describe('key validation inside a refinement', () => {
  test(
    'a nested where naming a key the related list does not declare is refused',
    async () => {
      await expect(
        database
          .context(ada)
          .db.Post.include('author', (author) => author.where({ nope: 'x' }))
          .all(),
      ).rejects.toThrow(/nope/)
    },
    BOOT,
  )

  test(
    'a nested where naming a denied field is refused, and identically',
    async () => {
      const refusal = (key: string): Promise<unknown> =>
        database
          .context(ada)
          .db.User.include('posts', (posts) => posts.where({ [key]: 'x' }))
          .all()
          .catch((error: unknown) => error)
      const denied = await refusal('editorNotes')
      const undeclared = await refusal('nope')

      expect(denied).toBeInstanceOf(ValidationError)
      expect(undeclared).toBeInstanceOf(ValidationError)
      expect(messageOf(denied)).toBe(unqueryable('editorNotes'))
      expect(messageOf(undeclared)).toBe(unqueryable('nope'))
    },
    BOOT,
  )

  test(
    'a nested orderBy is checked the same way',
    async () => {
      await expect(
        database
          .context(ada)
          .db.User.include('posts', (posts) => posts.orderBy({ editorNotes: 'asc' }))
          .all(),
      ).rejects.toThrow(/editorNotes/)
    },
    BOOT,
  )

  test(
    'an include naming a key that is not a relation is refused',
    async () => {
      await expect(database.context(ada).db.Post.include('title').all()).rejects.toThrow(/title/)
      await expect(database.context(ada).db.Post.include('nope').all()).rejects.toThrow(/nope/)
      await expect(database.context(ada).db.Post.include('authorId').all()).rejects.toThrow(
        /authorId/,
      )
    },
    BOOT,
  )

  test(
    'a synthetic back-relation is validated and scoped like the declared field',
    async () => {
      const rows = await database.context(ada).db.Category.include('from_Post_category').all()

      expect(rows).toHaveLength(1)
      expect(rows[0].from_Post_category).toEqual([
        expect.objectContaining({ title: "ada's published" }),
      ])

      await expect(
        database
          .context(ada)
          .db.Category.include('from_Post_category', (posts) => posts.where({ nope: 'x' }))
          .all(),
      ).rejects.toThrow(/nope/)
    },
    BOOT,
  )

  test(
    'a synthetic back-relation returns only the rows its source list lets the session query',
    async () => {
      const rows = await database.context(ada).db.Category.include('from_Note_category').all()

      expect(rows).toHaveLength(1)
      expect(rows[0].from_Note_category).toEqual([expect.objectContaining({ body: 'pinned note' })])
    },
    BOOT,
  )
})

describe('the read-include depth cap', () => {
  const label = (name: string) => ({ label: name })

  beforeEach(async () => {
    let previous: Record<string, unknown> | undefined
    for (let index = 1; index <= 7; index += 1) {
      previous = await seed(`C${index}`, {
        ...label(`c${index}`),
        ...(previous ? { prevId: previous.id } : {}),
      })
    }
    recorder.clear()
  })

  test(
    'a caller tree at the cap is served',
    async () => {
      const rows = await database
        .context(ada)
        .db.C1.include('next', (c2) =>
          c2.include('next', (c3) =>
            c3.include('next', (c4) => c4.include('next', (c5) => c5.include('next'))),
          ),
        )
        .all()

      expect(includedRelations(recorder.plans[0])).toEqual(['next'])
      let level: unknown = rows[0]
      for (const label of ['c2', 'c3', 'c4', 'c5', 'c6']) {
        const next: unknown = isRecord(level) ? level.next : undefined
        expect(Array.isArray(next) ? next : []).toHaveLength(1)
        level = Array.isArray(next) ? next[0] : undefined
        expect(isRecord(level) ? level.label : undefined).toBe(label)
      }
    },
    BOOT,
  )

  test(
    'a caller tree one level past the cap is refused, loudly',
    async () => {
      await expect(
        database
          .context(ada)
          .db.C1.include('next', (c2) =>
            c2.include('next', (c3) =>
              c3.include('next', (c4) =>
                c4.include('next', (c5) => c5.include('next', (c6) => c6.include('next'))),
              ),
            ),
          )
          .all(),
      ).rejects.toThrow(AccessScopeDepthExceededError)
    },
    BOOT,
  )

  test(
    'the cap is not the Access Filter recursion bound: nothing was queried',
    async () => {
      await expect(
        database
          .context(ada)
          .db.C1.include('next', (c2) =>
            c2.include('next', (c3) =>
              c3.include('next', (c4) =>
                c4.include('next', (c5) => c5.include('next', (c6) => c6.include('next'))),
              ),
            ),
          )
          .all(),
      ).rejects.toThrow(/include depth/)
      expect(recorder.plans).toEqual([])
    },
    BOOT,
  )
})

describe('a composed read is an immutable value', () => {
  test(
    'adding an include leaves the query it was added to alone',
    async () => {
      const base = database.context(ada).db.Post.where({ title: "ada's published" })
      const withAuthor = base.include('author')

      expect((await withAuthor.all())[0].author).toMatchObject({ handle: 'ada' })
      expect((await base.all())[0].author).toBeUndefined()
    },
    BOOT,
  )
})

describe('Reductions', () => {
  test(
    'a to-many reduced to a count reads as the number of rows the session may see',
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) => posts.count())
        .all()

      expect(rows).toMatchObject([{ handle: 'ada', posts: 1 }])
    },
    BOOT,
  )

  test(
    'combine returns the rows beside a count, and the count is not chained after the page',
    async () => {
      await seed('Post', { title: "ada's second", published: true, authorId: ada.userId })
      await seed('Post', { title: "ada's third", published: true, authorId: ada.userId })

      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) =>
          posts.combine({
            items: posts.select('title').orderBy({ title: 'asc' }).limit(2),
            total: posts.count(),
          }),
        )
        .all()

      const combined = rows[0].posts as { items: Record<string, unknown>[]; total: number }
      expect(combined.total).toBe(3)
      expect(combined.items).toHaveLength(2)
      expect(combined.items[0].title).toBe("ada's published")
      expect(combined.items[0]).not.toHaveProperty('published')
    },
    BOOT,
  )

  test(
    "a combined branch's rows go through Field Visibility like any other relation's",
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('posts', (posts) => posts.combine({ items: posts, total: posts.count() }))
        .all()

      const combined = rows[0].posts as { items: Record<string, unknown>[]; total: number }
      expect(combined.items[0].title).toBe("ada's published")
      expect(combined.items[0]).not.toHaveProperty('editorNotes')
      expect(combined.items[0]).not.toHaveProperty('hiddenEditor')
    },
    BOOT,
  )

  test(
    "a combined rows branch is scoped by the related list's own access filter",
    async () => {
      const rows = await database
        .context(ada)
        .db.User.include('notes', (notes) =>
          notes.combine({ items: notes.select('body'), total: notes.count() }),
        )
        .all()

      const notes = combinedValue(rows[0].notes)
      expect(notes.items.map((note) => note.body)).toEqual(['pinned note'])
      expect(notes.total).toBe(1)
    },
    BOOT,
  )

  test(
    'the relation may be named as rows once, not twice',
    async () => {
      expect(() =>
        database
          .context(ada)
          .db.User.include('posts', (posts) =>
            posts.combine({ first: posts.limit(1), second: posts.limit(2) }),
          ),
      ).toThrow(MultipleCombineRowBranchesError)
    },
    BOOT,
  )
})

describe('a relation that is both reduced and a live declared dependency', () => {
  const reducedConfig: OpenSaasConfig = {
    db: { provider: 'postgresql' },
    lists: {
      Author: {
        fields: {
          handle: text({ validation: { isRequired: true } }),
          posts: relationship({ ref: 'Story.author', many: true }),
          postTitles: virtual({
            type: 'string',
            needs: ['posts'],
            hooks: {
              resolveOutput: ({ item }) => {
                const posts: unknown[] = Array.isArray(item.posts) ? item.posts : []
                return posts
                  .filter(
                    (post): post is Record<string, unknown> =>
                      typeof post === 'object' && post !== null,
                  )
                  .map((post) => String(post.title))
                  .sort()
                  .join(',')
              },
            },
          }),
          isPublished: virtual({
            type: 'boolean',
            needs: ['posts'],
            access: { read: ({ item }) => Array.isArray(item.posts) && item.posts.length > 0 },
            hooks: { resolveOutput: () => true },
          }),
        },
        access: { operation: { query: () => true } },
      },
      Story: {
        fields: {
          title: text({ validation: { isRequired: true } }),
          published: checkbox({ defaultValue: false }),
          author: relationship({ ref: 'Author.posts' }),
        },
        access: { operation: { query: () => true } },
      },
    },
  }

  let reduced: TestDatabase
  let author: Record<string, unknown>

  beforeAll(async () => {
    reduced = await createTestDatabase(reducedConfig)
  }, BOOT)

  afterAll(async () => {
    await reduced?.close()
  })

  beforeEach(async () => {
    await reduced.truncate()
    const namespace: unknown = Reflect.get(reduced.client.orm, 'public')
    if (!isRecord(namespace)) throw new Error('no public namespace')
    const authors: unknown = Reflect.get(namespace, 'Author')
    const stories: unknown = Reflect.get(namespace, 'Story')
    if (!isRecord(authors) || !isRecord(stories)) throw new Error('no collection')
    const createAuthor: unknown = authors.create
    const createStory: unknown = stories.create
    if (typeof createAuthor !== 'function' || typeof createStory !== 'function') {
      throw new Error('collection has no create')
    }
    author = await withOrigin('unsafe', async () => {
      const created: unknown = await createAuthor.call(authors, { handle: 'ada' })
      if (!isRecord(created)) throw new Error('create returned no row')
      return created
    })
    await withOrigin('unsafe', () =>
      createStory.call(stories, { title: "ada's published", published: true, authorId: author.id }),
    )
  })

  test(
    'a bare count satisfies the reduction and the declaring hook alike',
    async () => {
      const rows = await reduced
        .context({})
        .db.Author.include('posts', (posts) => posts.count())
        .all()

      expect(rows).toMatchObject([{ handle: 'ada', posts: 1, postTitles: "ada's published" }])
    },
    BOOT,
  )

  test(
    'a read rule reaching into the same relation decides against real rows, not the masked []',
    async () => {
      const rows = await reduced
        .context({})
        .db.Author.include('posts', (posts) => posts.count())
        .all()

      expect(rows[0]).toMatchObject({ isPublished: true })
    },
    BOOT,
  )

  test(
    'the same holds for a combine with no rows branch of its own',
    async () => {
      const namespace: unknown = Reflect.get(reduced.client.orm, 'public')
      if (!isRecord(namespace)) throw new Error('no public namespace')
      const stories: unknown = Reflect.get(namespace, 'Story')
      if (!isRecord(stories)) throw new Error('no collection')
      const createStory: unknown = stories.create
      if (typeof createStory !== 'function') throw new Error('collection has no create')
      await withOrigin('unsafe', () =>
        createStory.call(stories, { title: "ada's second", published: true, authorId: author.id }),
      )
      await withOrigin('unsafe', () =>
        createStory.call(stories, { title: "ada's third", published: false, authorId: author.id }),
      )

      const rows = await reduced
        .context({})
        .db.Author.include('posts', (posts) =>
          posts.combine({
            total: posts.count(),
            published: posts.where({ published: { equals: true } }).count(),
          }),
        )
        .all()

      expect(rows[0].postTitles).toBe(["ada's published", "ada's second", "ada's third"].join(','))
      expect(rows[0].posts).toMatchObject({ total: 3, published: 2 })
      expect(Object.keys(rows[0].posts as object)).not.toContain(DECLARED_ROWS_BRANCH_KEY)
    },
    BOOT,
  )

  test(
    "a caller cannot name a combine branch after this engine's own reserved key",
    async () => {
      expect(() =>
        reduced
          .context({})
          .db.Author.include('posts', (posts) =>
            posts.combine({ [DECLARED_ROWS_BRANCH_KEY]: posts.count() }),
          ),
      ).toThrow(ReservedCombineKeyError)
    },
    BOOT,
  )
})
