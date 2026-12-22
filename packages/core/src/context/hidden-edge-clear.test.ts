import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import pg from 'pg'
import type { AccessControlledDB, Session } from '../access/index.js'
import type { PrismaFilter } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, ormClientFor, type TestContext } from '../testing/context.js'
import type { StackContext } from '../types/context.js'
import { getContext } from './index.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

type Rule = () => boolean | PrismaFilter

function schemaConfig(secretQuery: Rule): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      Secret: {
        fields: { name: text(), posts: relationship({ ref: 'Post.secret', many: true }) },
        access: { operation: { ...OPEN, query: secretQuery } },
      },
      Post: {
        fields: { title: text(), secret: relationship({ ref: 'Secret.posts' }) },
        access: { operation: OPEN },
      },
    },
  }
}

async function storedSecret(url: string, id: string): Promise<string | null> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    const result = await client.query('select "secretId" from "public"."Post" where "id" = $1', [
      id,
    ])
    return result.rows[0].secretId
  } finally {
    await client.end()
  }
}

const rules: Array<[string, Rule]> = [
  ['a filter-returning rule', () => ({ name: { equals: 'nothing-matches' } })],
  ['a boolean rule', () => false],
]

describe('clearing an edge the session cannot see', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(
      schemaConfig(() => true),
      { userId: 'u1' },
    )
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  function contextAt(
    config: OpenSaasConfig,
    session: Session | null,
  ): StackContext<AccessControlledDB> {
    const orm = ormClientFor(harness.data, harness.client.orm)
    return getContext(config, orm, session, undefined, false, undefined, undefined, harness.client)
  }

  for (const [label, rule] of rules) {
    for (const spelling of ['secret', 'secretId'] as const) {
      test(
        `${spelling}: null is a no-op under ${label}, indistinguishable from an already-null edge`,
        async () => {
          const secret = await harness.context.db.Secret.create({ data: { name: 's' } })
          const linked = await harness.context.db.Post.create({
            data: { title: 'linked', secret: { connect: { id: String(secret?.id) } } },
          })
          const bare = await harness.context.db.Post.create({ data: { title: 'bare' } })
          const user = contextAt(schemaConfig(rule), { userId: 'u1' })
          const payload = spelling === 'secret' ? { secret: null } : { secretId: null }

          const fromLinked = await user.db.Post.update({
            where: { id: String(linked?.id) },
            data: payload,
          })
          const fromBare = await user.db.Post.update({
            where: { id: String(bare?.id) },
            data: payload,
          })

          expect(fromLinked).toMatchObject({ title: 'linked', secretId: null })
          expect(fromBare).toMatchObject({ title: 'bare', secretId: null })
          expect(await storedSecret(harness.url, String(linked?.id))).toBe(String(secret?.id))
          expect(await storedSecret(harness.url, String(bare?.id))).toBeNull()
        },
        BOOT,
      )
    }
  }

  test(
    'a reachable target still clears',
    async () => {
      const secret = await harness.context.db.Secret.create({ data: { name: 's' } })
      const post = await harness.context.db.Post.create({
        data: { title: 'p', secret: { connect: { id: String(secret?.id) } } },
      })
      await harness.context.db.Post.update({
        where: { id: String(post?.id) },
        data: { secret: null },
      })
      expect(await storedSecret(harness.url, String(post?.id))).toBeNull()
    },
    BOOT,
  )

  test(
    'writing a read row back keeps the hidden edge',
    async () => {
      const secret = await harness.context.db.Secret.create({ data: { name: 's' } })
      const post = await harness.context.db.Post.create({
        data: { title: 'p', secret: { connect: { id: String(secret?.id) } } },
      })
      const user = contextAt(
        schemaConfig(() => false),
        { userId: 'u1' },
      )
      const read = await user.db.Post.where({ id: { equals: String(post?.id) } }).first()
      expect(read).not.toBeNull()
      const { id, createdAt, updatedAt, ...rest } = read!
      void createdAt
      void updatedAt
      await user.db.Post.update({ where: { id }, data: rest })
      expect(await storedSecret(harness.url, String(post?.id))).toBe(String(secret?.id))
    },
    BOOT,
  )

  test(
    'a clear a hook introduced is trusted even when the session cannot see the target',
    async () => {
      const secret = await harness.context.db.Secret.create({ data: { name: 's' } })
      const post = await harness.context.db.Post.create({
        data: { title: 'p', secret: { connect: { id: String(secret?.id) } } },
      })
      const config = schemaConfig(() => false)
      config.lists.Post.hooks = {
        resolveInput: ({ resolvedData }) => ({ ...resolvedData, secret: null }),
      }
      const user = contextAt(config, { userId: 'u1' })

      const updated = await user.db.Post.update({
        where: { id: String(post?.id) },
        data: { title: 'q' },
      })

      expect(updated).toMatchObject({ title: 'q' })
      expect(await storedSecret(harness.url, String(post?.id))).toBeNull()
    },
    BOOT,
  )
})
