import { describe, expect, expectTypeOf, test } from 'vitest'
import { config as defineConfig } from '../config/index.js'
import { text } from '../fields/index.js'
import { createTestDatabase } from '../testing/context.js'
import { declaredRoutesOf, withRoutes } from './routes.js'
import type { AccessControl, PrismaFilter } from './types.js'

type Post = { id: string; title: string; authorId: string | null }

describe('withRoutes', () => {
  test('never lets a declared route decide access', async () => {
    const app = await defineConfig({
      db: { provider: 'postgresql' },
      lists: {
        Secret: {
          fields: { owner: text() },
          access: {
            operation: {
              create: () => true,
              query: withRoutes(
                () => false,
                () => [{ owner: { equals: 'me' } }],
              ),
            },
          },
        },
      },
    })
    const database = await createTestDatabase(app)
    try {
      await database
        .context()
        .sudo()
        .db.Secret.create({ data: { owner: 'me' } })
      expect(await database.context({ userId: 'me' }).db.Secret.all()).toEqual([])
    } finally {
      await database.close()
    }
  }, 120_000)

  test('leaves the rule it was given without routes', () => {
    const rule: AccessControl = () => true
    withRoutes(rule, () => [])
    expect(declaredRoutesOf(rule)).toBeUndefined()
  })

  test('keeps the types of the rule', () => {
    const rule: AccessControl<Post, 'author'> = () => true
    const declared = withRoutes(rule, ({ session }) => [{ authorId: { equals: session?.userId } }])
    expectTypeOf(declared).toEqualTypeOf<AccessControl<Post, 'author'>>()
    const misspelt = { authrId: { equals: 'me' } }
    expectTypeOf(misspelt).not.toExtend<PrismaFilter<Post, 'author'>>()
  })
})
