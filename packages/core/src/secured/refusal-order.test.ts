import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Closed: {
      fields: { title: text() },
      access: { operation: { query: () => false } },
    },
    Author: {
      fields: { name: text() },
      access: { operation: { query: () => true } },
    },
    Post: {
      fields: {
        title: text(),
        author: relationship({ ref: 'Author' }),
        hidden: relationship({ ref: 'Author', access: { read: () => false } }),
      },
      access: { operation: { query: () => true } },
    },
  },
}

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase(config)
}, BOOT)

afterAll(async () => {
  await database?.close()
})

async function refusal(read: Promise<unknown>): Promise<string> {
  const answer: unknown = await read.then(
    (rows) => rows,
    (error: unknown) => error,
  )
  if (answer instanceof Error) return answer.message
  throw new Error(`the read answered ${JSON.stringify(answer)} instead of refusing`)
}

describe('a caller denied the list gets the empty answer, whatever the read got wrong', () => {
  const closed = () => database.context({ userId: 'u' }).db.Closed
  const open = () => database.context({ userId: 'u' }).db.Post

  test.each([
    ['where', (list: typeof closed) => list().where({ nope: 'x' }).all()],
    ['orderBy', (list: typeof closed) => list().orderBy({ nope: 'asc' }).all()],
    ['select', (list: typeof closed) => list().select('nope').all()],
    ['include', (list: typeof closed) => list().include('nope').all()],
    ['distinct', (list: typeof closed) => list().distinct('nope').all()],
  ])('%s', async (_name, read) => {
    expect(await read(closed)).toEqual([])
    await refusal(read(open))
  })
})

describe('a refusal does not show which relations the session may read', () => {
  test.each(['author', 'hidden'])('a bad key in the refinement of %s is refused', async (name) => {
    const read = database
      .context({ userId: 'u' })
      .db.Post.include(name, (rows) => rows.where({ nope: 'x' }))
      .all()
    expect(await refusal(read)).toContain(
      'Cannot query "Author" — "nope" is not a queryable field of this list.',
    )
  })

  test.each(['distinct', 'distinctOn'] as const)(
    '%s refuses a read-denied relation exactly as it refuses an undeclared key',
    async (member) => {
      const posts = database.context({ userId: 'u' }).db.Post
      const denied = await refusal(posts[member]('hidden').all())
      const undeclared = await refusal(posts[member]('nope').all())
      expect(denied.replace('hidden', 'nope')).toBe(undeclared)
    },
  )
})
