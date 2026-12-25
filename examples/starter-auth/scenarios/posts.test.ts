import { afterAll, beforeAll, beforeEach, test } from 'vitest'
import { ValidationError } from '@opensaas/stack-core'
import { runScenarios } from '@opensaas/stack-core/scenarios'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import type { Context } from '../.opensaas/types'
import config from '../opensaas.config'
import { readingAPost, renamingAPost } from './posts.scenarios'

let database: TestDatabase<Context>

beforeAll(async () => {
  database = await createTestDatabase<Context>(await config)
})
afterAll(() => database.close())
beforeEach(() => database.truncate())

async function writeAPost(status: 'draft' | 'published') {
  const { db } = database.context().sudo()
  const author = await db.User.create({
    data: { name: 'Ada', email: `${crypto.randomUUID()}@example.com` },
  })
  const member = await db.User.create({
    data: { name: 'Bo', email: `${crypto.randomUUID()}@example.com` },
  })
  if (!author || !member) throw new Error('the users were not created')
  const post = await db.Post.create({
    data: {
      title: 'Hello',
      slug: crypto.randomUUID(),
      status,
      author: { connect: { id: author.id } },
    },
  })
  if (!post) throw new Error('the post was not created')
  const as = {
    author: database.context({ userId: author.id, email: author.email, name: author.name }),
    member: database.context({ userId: member.id, email: member.email, name: member.name }),
    visitor: database.context(),
  }
  return { post, as }
}

test('reading a post', () =>
  runScenarios(readingAPost, async ({ person, status }) => {
    const { post, as } = await writeAPost(status)
    const found = await as[person].db.Post.where({ id: { equals: post.id } }).first()
    return found === null ? 'hidden' : 'shown'
  }))

test('renaming a post', () =>
  runScenarios(renamingAPost, async ({ person, title }) => {
    const { post, as } = await writeAPost('published')
    try {
      const saved = await as[person].db.Post.update({
        where: { id: post.id },
        data: { title: title === 'spam' ? 'Buy spam' : 'A better title' },
      })
      return saved === null ? 'refused' : 'saved'
    } catch (error) {
      if (error instanceof ValidationError) return 'refused'
      throw error
    }
  }))
