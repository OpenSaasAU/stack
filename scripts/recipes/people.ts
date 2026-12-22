import { after } from 'node:test'
import { createTestContext } from '@opensaas/stack-core/testing'
import { createStorageUtils } from '@opensaas/stack-storage/runtime'
import config from '../opensaas.config.ts'
import type { Context } from '../.opensaas/types.ts'

export function present<T>(value: T | null, what: string): T {
  if (value === null) throw new Error(`${what} returned null: denied, or not found`)
  return value
}

const resolvedConfig = await config
const harness = await createTestContext<Context>(resolvedConfig, null, {
  storage: createStorageUtils(resolvedConfig),
})
after(() => harness.close())

export const anonymous = harness.context
export const system = harness.context.sudo()

async function signUp(name: string): Promise<{ id: string; as: Context }> {
  const user = present(
    await system.db.User.create({ data: { name, email: `${name}@example.com` } }),
    name,
  )
  return { id: user.id, as: harness.context.withSession({ userId: user.id }) }
}

export const alice = await signUp('alice')
export const bob = await signUp('bob')

export const draft = present(
  await alice.as.db.Post.create({ data: { title: 'Draft', slug: 'draft', content: 'draft' } }),
  'draft',
)
export const published = present(
  await alice.as.db.Post.create({
    data: { title: 'Published', slug: 'published', content: 'published', status: 'published' },
  }),
  'published',
)
