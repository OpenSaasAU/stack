import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import starterConfig from '../../../examples/starter-auth/opensaas.config.js'
import mcpDemoConfig from '../../../examples/mcp-demo/opensaas.config.js'
import type { Context } from '../../../examples/starter-auth/.opensaas/types.js'

function present<T>(value: T | null, what: string): T {
  if (value === null) throw new Error(`${what} returned null: denied, or not found`)
  return value
}

describe.each([
  ['starter-auth', starterConfig],
  ['mcp-demo', mcpDemoConfig],
])('a second account in %s', (_name, config) => {
  let harness: TestContext<Context>
  let alice: Context
  let bob: Context

  beforeAll(async () => {
    harness = await createTestContext<Context>(await config, null)
    const users = harness.context.sudo().db.User
    const [aliceRow, bobRow] = await Promise.all(
      ['Alice', 'Bob'].map((name) =>
        users.create({ data: { name, email: `${name.toLowerCase()}@example.com` } }),
      ),
    )
    alice = harness.context.withSession({ userId: present(aliceRow, 'alice').id })
    bob = harness.context.withSession({ userId: present(bobRow, 'bob').id })
    present(await alice.db.Post.create({ data: { title: 'Draft', slug: 'draft' } }), 'draft')
    present(
      await alice.db.Post.create({
        data: { title: 'Published', slug: 'published', status: 'published' },
      }),
      'published',
    )
  })

  afterAll(async () => {
    await harness?.close()
  })

  it('sees only its own user row', async () => {
    const users = await bob.db.User.all()
    expect(users.map((user) => user.name)).toEqual(['Bob'])
  })

  it('reads published posts but not another author’s draft', async () => {
    const posts = await bob.db.Post.all()
    expect(posts.map((post) => post.slug)).toEqual(['published'])
  })

  it('leaves an author their own drafts', async () => {
    const posts = await alice.db.Post.orderBy({ slug: 'asc' }).all()
    expect(posts.map((post) => post.slug)).toEqual(['draft', 'published'])
  })
})
