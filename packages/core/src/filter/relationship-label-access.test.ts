import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { Session } from '../access/types.js'
import { relationship, text } from '../fields/index.js'
import { engineContextOf } from '../context/engine-context.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { buildListFilterWhere } from './collect.js'

const BOOT = 120_000

const reader: Session = { role: 'reader' }
const admin: Session = { role: 'admin' }

const isAdmin = ({ session }: { session: Session | null }): boolean =>
  String(session?.role ?? '') === 'admin'

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Tag: {
      fields: {
        name: text({ access: { read: isAdmin } }),
        posts: relationship({ ref: 'Post.tag', many: true }),
      },
      access: { operation: { query: () => true, create: () => true } },
    },
    Owner: {
      fields: {
        name: text({ access: { read: ({ item }) => item?.name !== 'hidden' } }),
        posts: relationship({ ref: 'Post.owner', many: true }),
      },
      access: { operation: { query: () => true, create: () => true } },
    },
    Post: {
      fields: {
        title: text(),
        tag: relationship({ ref: 'Tag.posts' }),
        owner: relationship({ ref: 'Owner.posts' }),
      },
      access: { operation: { query: () => true, create: () => true } },
    },
  },
}

let database: TestDatabase
let tagId = ''

async function titles(query: string, session: Session): Promise<string[]> {
  const context = engineContextOf(database.context(session))
  const where = await buildListFilterWhere(query, config.lists.Post, 'Post', config, { context })
  const read = database.context(session).db.Post
  const rows = await (where ? read.where(where) : read).all()
  return rows.map((row) => String(row.title)).sort()
}

beforeAll(async () => {
  database = await createTestDatabase(config)
}, BOOT)

afterAll(async () => {
  await database?.close()
})

beforeEach(async () => {
  await database.truncate()
  const sudo = database.context(admin).sudo().db
  const tag = await sudo.Tag.create({ data: { name: 'Secret' } })
  const owner = await sudo.Owner.create({ data: { name: 'Babbage' } })
  tagId = String(tag?.id)
  await sudo.Post.create({ data: { title: 'Tagged', tag: { connect: { id: tagId } } } })
  await sudo.Post.create({
    data: { title: 'Owned', owner: { connect: { id: String(owner?.id) } } },
  })
  await sudo.Post.create({ data: { title: 'Plain' } })
})

describe('a to-one relationship filter whose label the session cannot read', () => {
  test(
    'degrades the label text to free text instead of failing the list',
    async () => {
      expect(await titles('tag:Secret', reader)).toEqual([])
      expect(await titles('tag:Tagged', reader)).toEqual(['Tagged'])
    },
    BOOT,
  )

  test(
    'degrades a row-dependent label rule the same way',
    async () => {
      expect(await titles('owner:Babbage', reader)).toEqual([])
    },
    BOOT,
  )

  test(
    'still filters by a picked record and by emptiness',
    async () => {
      expect(await titles(`tag:#${tagId}`, reader)).toEqual(['Tagged'])
      expect(await titles('tag:!', reader)).toEqual(['Owned', 'Plain'])
    },
    BOOT,
  )

  test(
    'filters by label text for a session that can read the label',
    async () => {
      expect(await titles('tag:Secret', admin)).toEqual(['Tagged'])
    },
    BOOT,
  )
})
