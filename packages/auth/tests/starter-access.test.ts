import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import type { OpenSaasConfig } from '@opensaas/stack-core'

async function exampleConfig(example: string): Promise<OpenSaasConfig> {
  const file = new URL(`../../../examples/${example}/opensaas.config.ts`, import.meta.url)
  const loaded: { default: OpenSaasConfig | Promise<OpenSaasConfig> } = await import(file.href)
  return await loaded.default
}

function present<T>(value: T | null, what: string): T {
  if (value === null) throw new Error(`${what} returned null: denied, or not found`)
  return value
}

describe.each(['starter-auth', 'mcp-demo'])('a second account in %s', (example) => {
  let harness: TestContext
  let alice: TestContext['context']
  let bob: TestContext['context']

  beforeAll(async () => {
    harness = await createTestContext(await exampleConfig(example), null)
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
