import { readdirSync, readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { config as defineConfig } from '../config/index.js'
import { relationship, text } from '../fields/index.js'
import { UsageError, ValidationError } from '../index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

const app = await defineConfig({
  db: { provider: 'postgresql' },
  lists: {
    Post: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        slug: text({ access: { create: () => false } }),
        parent: relationship({ ref: 'Post' }),
      },
      access: { operation: OPEN },
      hooks: {
        validate: async (args) => {
          if (args.operation === 'create' && args.resolvedData?.title === 'spam') {
            args.addValidationError('No spam here')
          }
        },
      },
    },
    Settings: {
      fields: { name: text() },
      isSingleton: true,
      access: { operation: OPEN },
    },
  },
})

const MESSAGES_FOR_A_PERSON = {
  'context/hook-pipeline.ts': 1,
  'context/non-null-columns.ts': 1,
  'hooks/index.ts': 2,
}

describe('UsageError', () => {
  let database: TestDatabase
  const db = () => database.context({ userId: 'me' }).db

  beforeAll(async () => {
    database = await createTestDatabase(app)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  const caught = async (run: () => Promise<unknown>): Promise<unknown> =>
    run().then(
      () => undefined,
      (error: unknown) => error,
    )

  test.each<[string, () => Promise<unknown>]>([
    [
      'a filter on an unknown field',
      () =>
        db()
          .Post.where({ nope: { equals: 1 } })
          .all(),
    ],
    ['a relation passed to select', () => db().Post.select('parent').all()],
    ['a write with no data', () => Reflect.apply(db().Post.create, undefined, [{}])],
    ['a write by another column', () => db().Post.update({ where: { title: 'a' }, data: {} })],
    ['an undeclared hookContext', () => db().Post.create({ data: {}, hookContext: { a: 1 } })],
    ['a system field', () => db().Post.create({ data: { title: 'a', id: 'mine' } })],
    ['an unknown field', () => db().Post.create({ data: { title: 'a', nope: 1 } })],
    ['a field the session may not write', () => db().Post.create({ data: { slug: 'a' } })],
    ['deleting a singleton', () => db().Settings.delete({ where: { id: '1' } })],
  ])('is thrown for %s, and is still a ValidationError', async (_, run) => {
    const error = await caught(run)
    expect(error).toBeInstanceOf(UsageError)
    expect(error).toBeInstanceOf(ValidationError)
  })

  test.each<[string, () => Promise<unknown>]>([
    ['a validate hook', () => db().Post.create({ data: { title: 'spam' } })],
    ['a field rule', () => db().Post.create({ data: { title: '' } })],
  ])('is not thrown for a refusal by %s', async (_, run) => {
    const error = await caught(run)
    expect(error).toBeInstanceOf(ValidationError)
    expect(error).not.toBeInstanceOf(UsageError)
  })

  test('is what every engine throw uses unless its message is written for a person', () => {
    const root = new URL('../', import.meta.url)
    const plainThrows: Record<string, number> = {}
    let usageThrows = 0
    for (const folder of ['access', 'config', 'context', 'hooks', 'mcp', 'query', 'secured']) {
      for (const name of readdirSync(new URL(`${folder}/`, root), { recursive: true })) {
        const file = `${folder}/${String(name).replaceAll('\\', '/')}`
        if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue
        const source = readFileSync(new URL(file, root), 'utf8')
        const plain = source.match(/new ValidationError\(/g)?.length ?? 0
        if (plain > 0) plainThrows[file] = plain
        usageThrows += source.match(/new UsageError\(/g)?.length ?? 0
      }
    }
    expect(plainThrows).toEqual(MESSAGES_FOR_A_PERSON)
    expect(usageThrows).toBeGreaterThan(20)
  })
})
