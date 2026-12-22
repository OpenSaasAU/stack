import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { config, list, type OpenSaasConfig } from '@opensaas/stack-core'
import { checkbox, relationship, text } from '@opensaas/stack-core/fields'
import { emitTypeFixture, type TypeFixture } from '../../tests/emit-type-fixture.js'

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

describe('relations over the generated types', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    const app: OpenSaasConfig = await config({
      db: { provider: 'postgresql' },
      lists: {
        Author: list({
          fields: { name: text(), posts: relationship({ ref: 'Post.author', many: true }) },
          access: { operation: OPEN },
        }),
        Category: list({ fields: { name: text() }, access: { operation: OPEN } }),
        Post: list({
          fields: {
            title: text(),
            published: checkbox(),
            author: relationship({ ref: 'Author.posts' }),
            category: relationship({ ref: 'Category' }),
          },
          access: { operation: OPEN },
        }),
      },
    })
    fixture = await emitTypeFixture('relations', app)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it(
    'refuses a synthetic back-relation in where, at every depth, and keeps it in include',
    { timeout: 300_000 },
    () => {
      const output = fixture.check(`
import type { Context } from './.opensaas/types.ts'

declare const context: Context
const published = { published: { equals: true } }

export const included = context.db.Category.include('from_Post_category').all()
export const declared = context.db.Author.where({ posts: { some: published } })
// @ts-expect-error a list-only ref adds no filterable relation to its target
export const top = context.db.Category.where({ from_Post_category: { some: published } })
export const nested = context.db.Post.where({
  // @ts-expect-error the same key is refused one hop down
  category: { some: { from_Post_category: { some: published } } },
})
export const combined = context.db.Category.where({
  // @ts-expect-error the same key is refused inside NOT
  NOT: { from_Post_category: { some: published } },
})
`)
      expect(output).toBe('')
    },
  )

  it('types an included to-many relation as an array of rows', { timeout: 300_000 }, () => {
    const output = fixture.check(`
import type { Context } from './.opensaas/types.ts'

declare const context: Context

export async function titles(): Promise<(string | null)[]> {
  const author = await context.db.Author.include('posts', (posts) => posts.select('title')).first()
  const rows: { title: string | null }[] = author?.posts ?? []
  return rows.map((row) => row.title)
}
`)
    expect(output).toBe('')
  })
})
