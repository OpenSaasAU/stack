import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServerCaller } from '@opensaas/stack-core/procedures'
import type { Session } from '@opensaas/stack-core'
import { registerEmbeddingProvider } from '@opensaas/stack-rag/providers'

const direction: Record<string, number> = { draft: 0, published: 1 }
const embed = async (text: string) =>
  Array.from({ length: 1536 }, (_, index) => (index === (direction[text] ?? 2) ? 1 : 0.01))

registerEmbeddingProvider('openai', () => ({
  type: 'openai',
  model: 'fake',
  dimensions: 1536,
  embed,
  embedBatch: (texts) => Promise.all(texts.map(embed)),
}))

const { alice, anonymous, bob } = await import('./people.ts')
const { default: config } = await import('../opensaas.config.ts')
const { procedures } = await import('../lib/procedures.ts')

async function search(session: Session | null, query: string) {
  const caller = createServerCaller({
    procedures,
    config: await config,
    getContext: async (current?: Session | null) => anonymous.withSession(current ?? null),
    getSession: async () => session,
  })
  return caller.call('searchPosts', { query })
}

async function slugs(session: Session, query: string): Promise<string[]> {
  const result = await search(session, query)
  assert.ok(result.success)
  return result.data.map((match) => match.slug)
}

test('the closest post comes first', async () => {
  assert.deepEqual(await slugs({ userId: alice.id }, 'draft'), ['draft', 'published'])
  assert.deepEqual(await slugs({ userId: alice.id }, 'published'), ['published', 'draft'])
})

test("somebody else's draft is not found", async () => {
  assert.deepEqual(await slugs({ userId: bob.id }, 'draft'), ['published'])
})

test('a signed-out visitor cannot spend embedding calls', async () => {
  assert.equal((await search(null, 'draft')).success, false)
})
