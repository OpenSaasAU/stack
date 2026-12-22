import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { Session } from '../access/index.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'
import { config, list, ownRows } from './index.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

const appConfig = config({
  db: { provider: 'postgresql' },
  lists: {
    User: list({
      fields: {
        name: text(),
        notes: relationship({ ref: 'Note.owner', many: true }),
        posts: relationship({ ref: 'Post.author', many: true }),
      },
      access: { operation: OPEN },
    }),
    Note: list({
      ownedBy: 'owner',
      fields: { body: text(), owner: relationship({ ref: 'User.notes' }) },
    }),
    Post: list({
      ownedBy: 'author',
      fields: {
        title: text(),
        byline: text(),
        author: relationship({
          ref: 'User.posts',
          access: { update: ({ session }) => session?.role === 'editor' },
        }),
      },
      access: {
        operation: {
          query: () => true,
          delete: (args) => args.session?.role === 'editor' || ownRows('author')(args),
        },
      },
      hooks: {
        resolveInput: async ({ resolvedData }) => ({
          ...resolvedData,
          byline: `by ${resolvedData.author?.connect?.id}`,
        }),
      },
    }),
  },
})

function present<T>(row: T | null): T {
  if (row === null) throw new Error('expected a row')
  return row
}

describe('ownedBy', () => {
  let harness: TestContext
  let ada: string
  let bob: string

  const as = (session: Session | null) => harness.context.withSession(session)
  const addUser = async (name: string) =>
    String(present(await as({ userId: 'setup' }).db.User.create({ data: { name } })).id)

  beforeAll(async () => {
    harness = await createTestContext(await appConfig)
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
    ada = await addUser('Ada')
    bob = await addUser('Bob')
  })

  test('a created row belongs to the signed-in user, and only they see it', async () => {
    const note = present(await as({ userId: ada }).db.Note.create({ data: { body: 'mine' } }))

    expect(note.ownerId).toBe(ada)
    expect(await as({ userId: ada }).db.Note.all()).toHaveLength(1)
    expect(await as({ userId: bob }).db.Note.all()).toHaveLength(0)
    expect(await as(null).db.Note.all()).toHaveLength(0)
  })

  test('nobody creates a row while signed out', async () => {
    expect(await as(null).db.Note.create({ data: { body: 'nobody' } })).toBeNull()
    expect(await as({ role: 'guest' }).db.Note.create({ data: { body: 'nobody' } })).toBeNull()
  })

  test('only the owner updates or deletes a row', async () => {
    const { id } = present(await as({ userId: ada }).db.Note.create({ data: { body: 'mine' } }))
    const where = { id }

    expect(await as({ userId: bob }).db.Note.update({ where, data: { body: 'his' } })).toBeNull()
    expect(await as({ userId: bob }).db.Note.delete({ where })).toBeNull()
    expect(
      present(await as({ userId: ada }).db.Note.update({ where, data: { body: 'new' } })).body,
    ).toBe('new')
    expect(await as({ userId: ada }).db.Note.delete({ where })).not.toBeNull()
  })

  test.each([
    ['the relationship', (id: string) => ({ owner: { connect: { id } } })],
    ['its foreign key', (id: string) => ({ ownerId: id })],
  ])('naming someone else through %s is refused, naming yourself is not', async (_, owner) => {
    const { db } = as({ userId: ada })

    await expect(db.Note.create({ data: { body: 'x', ...owner(bob) } })).rejects.toThrow(
      'field-level access denied',
    )
    const note = present(await db.Note.create({ data: { body: 'x', ...owner(ada) } }))
    await expect(db.Note.update({ where: { id: note.id }, data: owner(bob) })).rejects.toThrow(
      'field-level access denied',
    )
    expect(
      present(await db.Note.update({ where: { id: note.id }, data: owner(ada) })).ownerId,
    ).toBe(ada)
  })

  test.each(['owner', 'ownerId'])('an empty %s on a new row becomes the owner', async (key) => {
    const { db } = as({ userId: ada })

    expect(present(await db.Note.create({ data: { body: 'x', [key]: null } })).ownerId).toBe(ada)
  })

  test('sudo creates a row for someone else', async () => {
    const { db } = as({ userId: ada }).sudo()

    const note = await db.Note.create({ data: { body: 'x', owner: { connect: { id: bob } } } })

    expect(present(note).ownerId).toBe(bob)
  })

  test("the list's own rules replace one slot each", async () => {
    const post = await as({ userId: ada }).db.Post.create({ data: { title: 'x' } })
    const id = String(present(post).id)
    const editor = as({ userId: ada, role: 'editor' })

    expect(await as({ userId: bob }).db.Post.all()).toHaveLength(1)
    expect(
      await as({ userId: bob }).db.Post.update({ where: { id }, data: { title: 'y' } }),
    ).toBeNull()
    await expect(editor.db.Post.create({ data: { title: 'x', authorId: bob } })).rejects.toThrow(
      'field-level access denied',
    )
    await editor.db.Post.update({ where: { id }, data: { authorId: bob } })
    expect(present(await editor.db.Post.where({ id }).first()).authorId).toBe(bob)
  })

  test('ownRows widens to a role and still scopes everyone else', async () => {
    const add = async (title: string) => {
      const post = await as({ userId: ada }).db.Post.create({ data: { title } })
      return { id: String(present(post).id) }
    }

    expect(await as({ userId: bob }).db.Post.delete({ where: await add('a') })).toBeNull()
    expect(await as({ userId: ada }).db.Post.delete({ where: await add('b') })).not.toBeNull()
    expect(
      await as({ userId: bob, role: 'editor' }).db.Post.delete({ where: await add('c') }),
    ).not.toBeNull()
  })

  test("the list's own resolveInput sees the owner", async () => {
    const post = await as({ userId: ada }).db.Post.create({ data: { title: 'x' } })

    expect(present(post).byline).toBe(`by ${ada}`)
  })
})

describe('ownedBy on a list with integer ids', () => {
  test('matches a session id given as a number or as text', async () => {
    const harness = await createTestContext(
      await config({
        db: { provider: 'postgresql', idField: 'int autoincrement' },
        lists: {
          User: list({ fields: { name: text() }, access: { operation: OPEN } }),
          Note: list({
            ownedBy: 'owner',
            fields: { body: text(), owner: relationship({ ref: 'User' }) },
          }),
        },
      }),
    )
    try {
      const { id } = present(await harness.context.db.User.create({ data: { name: 'Ada' } }))
      for (const userId of [id, String(id)]) {
        const { db } = harness.context.withSession({ userId })
        const data = { body: 'x', owner: { connect: { id } } }
        expect(present(await db.Note.create({ data })).ownerId).toBe(id)
        expect(present(await db.Note.create({ data: { body: 'y' } })).ownerId).toBe(id)
      }
      for (const userId of [id, String(id)]) {
        const { db } = harness.context.withSession({ userId })
        expect(await db.Note.all()).toHaveLength(4)
      }
    } finally {
      await harness.close()
    }
  }, 120_000)
})

describe('a wrong ownedBy', () => {
  test.each([
    ['missing', 'not a field of this list'],
    ['title', 'not a to-one relationship'],
    ['tags', 'not a to-one relationship'],
  ])('%s is refused when the list is defined', (ownedBy, message) => {
    expect(() =>
      list({
        ownedBy,
        fields: { title: text(), tags: relationship({ ref: 'Tag.post', many: true }) },
      }),
    ).toThrow(message)
  })
})
