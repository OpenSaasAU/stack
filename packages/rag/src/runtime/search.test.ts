import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import pg from 'pg'
import { config as defineConfig } from '@opensaas/stack-core'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { text, checkbox } from '@opensaas/stack-core/fields'
import {
  createTestDatabase,
  ESCAPE_VARIABLES,
  readDatabaseEscape,
  type TestDatabase,
} from '@opensaas/stack-core/testing'
import { registerEmbeddingProvider } from '../providers/index.js'
import type { EmbeddingProvider } from '../providers/types.js'
import { embedding } from '../fields/embedding.js'
import { ragPlugin } from '../config/plugin.js'
import { findSimilar, semanticSearch } from './search.js'

const BOOT = 120_000

const VECTORS: Record<string, number[]> = {
  red: [1, 0, 0],
  reddish: [0.8, 0.6, 0],
  blue: [0, 1, 0],
}

const AXIS: Record<string, number[]> = {
  strong: [1, 0, 0],
  weak: [0.5, 0, 0],
  opposed: [-1, 0, 0],
}

const searchProvider: EmbeddingProvider = {
  type: 'search-fake',
  model: 'search-fake-3',
  dimensions: 3,
  embed: async (input: string) => {
    const vector = VECTORS[input] ?? AXIS[input]
    if (vector === undefined) throw new Error(`the fake provider has no vector for "${input}"`)
    return vector
  },
  embedBatch: async (inputs: string[]) =>
    await Promise.all(inputs.map((input) => searchProvider.embed(input))),
}

registerEmbeddingProvider('search-fake', () => searchProvider)

const source: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  plugins: [ragPlugin({ provider: { type: 'search-fake', dimensions: 3 } })],
  lists: {
    Article: {
      fields: {
        content: text(),
        published: checkbox(),
        contentEmbedding: embedding({ sourceField: 'content', dimensions: 3 }),
      },
      access: { operation: { query: () => true, create: () => true } },
    },
    Closed: {
      fields: {
        content: text(),
        contentEmbedding: embedding({ sourceField: 'content', dimensions: 3 }),
      },
      access: { operation: { query: () => false } },
    },
    Signal: {
      fields: {
        content: text(),
        contentEmbedding: embedding({
          sourceField: 'content',
          dimensions: 3,
          distanceFunction: 'inner_product',
        }),
      },
      access: { operation: { query: () => true, create: () => true } },
    },
    Reading: {
      fields: {
        content: text(),
        contentEmbedding: embedding({
          sourceField: 'content',
          dimensions: 3,
          distanceFunction: 'l2',
        }),
      },
      access: { operation: { query: () => true, create: () => true } },
    },
  },
}

let database: TestDatabase

async function seedPalette(published = true): Promise<void> {
  for (const content of Object.keys(VECTORS)) {
    await database.context(null).db.Article.create({ data: { content, published } })
  }
}

async function seedAxis(model: 'Signal' | 'Reading'): Promise<void> {
  for (const content of Object.keys(AXIS)) {
    await database.context(null).db[model].create({ data: { content } })
  }
}

function list() {
  return database.context(null).db.Article
}

async function idOf(content: string): Promise<string> {
  const row = await list()
    .where({ content: { equals: content } })
    .first()
  const id: unknown = row?.id
  if (typeof id !== 'string') throw new Error(`no "${content}" row to search from`)
  return id
}

const escape = readDatabaseEscape()
const available =
  escape.kind !== 'postgres' ||
  (await (async () => {
    const client = new pg.Client({ connectionString: escape.url })
    await client.connect()
    try {
      const result = await client.query(
        `select 1 from pg_available_extensions where name = 'vector'`,
      )
      return result.rowCount === 1
    } finally {
      await client.end()
    }
  })())

describe.skipIf(!available)(
  available
    ? 'the search helpers'
    : `the search helpers [skipped: the ${ESCAPE_VARIABLES.join('/')} server has no pgvector]`,
  () => {
    beforeAll(async () => {
      database = await createTestDatabase(await defineConfig(source))
    }, BOOT)

    afterAll(async () => {
      await database?.close()
    })

    beforeEach(async () => {
      await database.truncate()
    })

    describe('semanticSearch', () => {
      test('does not embed the query for a session that may not read the list', async () => {
        const embed = vi.fn(searchProvider.embed)

        const results = await semanticSearch({
          list: database.context(null).db.Closed,
          fieldName: 'contentEmbedding',
          query: 'red',
          provider: { ...searchProvider, embed },
        })

        expect(results).toEqual([])
        expect(embed).not.toHaveBeenCalled()
      })

      test('embeds the query and ranks the list it was given', async () => {
        await seedPalette()

        const results = await semanticSearch({
          list: list(),
          fieldName: 'contentEmbedding',
          query: 'red',
          provider: searchProvider,
        })

        expect(results.map((result) => result.item.content)).toEqual(['red', 'reddish', 'blue'])
        expect(results[0].score).toBeCloseTo(1, 5)
        expect(results[1].score).toBeCloseTo(0.8, 5)
        expect(results[2].score).toBeCloseTo(0, 5)
      })

      test('scopes the ranking by the where it was given', async () => {
        await seedPalette()
        await database
          .context(null)
          .db.Article.create({ data: { content: 'red', published: false } })

        const results = await semanticSearch({
          list: list(),
          fieldName: 'contentEmbedding',
          query: 'red',
          provider: searchProvider,
          where: { published: { equals: false } },
        })

        expect(results).toHaveLength(1)
        expect(results[0].score).toBeCloseTo(1, 5)
      })

      test('bounds the result set by minScore, on the raw cosine', async () => {
        await seedPalette()

        const results = await semanticSearch({
          list: list(),
          fieldName: 'contentEmbedding',
          query: 'red',
          provider: searchProvider,
          minScore: 0.4,
        })

        expect(results.map((result) => result.item.content)).toEqual(['red', 'reddish'])
      })

      test('admits a row whose score is exactly minScore', async () => {
        await seedPalette()

        const results = await semanticSearch({
          list: list(),
          fieldName: 'contentEmbedding',
          query: 'red',
          provider: searchProvider,
          minScore: 1,
        })

        expect(results.map((result) => result.item.content)).toEqual(['red'])
      })

      describe('the meaning of no minScore, per distance function', () => {
        test('an inner_product column ranks an opposed row when none is given', async () => {
          await seedAxis('Signal')

          const results = await semanticSearch({
            list: database.context(null).db.Signal,
            fieldName: 'contentEmbedding',
            query: 'strong',
            provider: searchProvider,
          })

          expect(results.map((result) => result.item.content)).toEqual([
            'strong',
            'weak',
            'opposed',
          ])
          expect(results[2].score).toBeCloseTo(-1, 5)
        })

        test('a minScore of 0 drops it — the bound the old default imposed', async () => {
          await seedAxis('Signal')

          const results = await semanticSearch({
            list: database.context(null).db.Signal,
            fieldName: 'contentEmbedding',
            query: 'strong',
            provider: searchProvider,
            minScore: 0,
          })

          expect(results.map((result) => result.item.content)).toEqual(['strong', 'weak'])
        })

        test('an l2 column bounds nothing at 0, so the two agree there', async () => {
          await seedAxis('Reading')

          const unbounded = await semanticSearch({
            list: database.context(null).db.Reading,
            fieldName: 'contentEmbedding',
            query: 'strong',
            provider: searchProvider,
          })
          const atZero = await semanticSearch({
            list: database.context(null).db.Reading,
            fieldName: 'contentEmbedding',
            query: 'strong',
            provider: searchProvider,
            minScore: 0,
          })

          expect(unbounded.map((result) => result.item.content)).toEqual([
            'strong',
            'weak',
            'opposed',
          ])
          expect(atZero.map((result) => result.item.content)).toEqual(
            unbounded.map((r) => r.item.content),
          )
        })
      })

      test('caps the result set at limit', async () => {
        await seedPalette()

        const results = await semanticSearch({
          list: list(),
          fieldName: 'contentEmbedding',
          query: 'red',
          provider: searchProvider,
          limit: 2,
        })

        expect(results.map((result) => result.item.content)).toEqual(['red', 'reddish'])
      })
    })

    describe('findSimilar', () => {
      test("ranks by the item's own embedding and leaves the item out", async () => {
        await seedPalette()

        const results = await findSimilar({
          list: list(),
          fieldName: 'contentEmbedding',
          itemId: await idOf('reddish'),
        })

        expect(results.map((result) => result.item.content)).toEqual(['red', 'blue'])
        expect(results[0].score).toBeCloseTo(0.8, 5)
        expect(results[1].score).toBeCloseTo(0.6, 5)
      })

      test('keeps the item when excludeSelf is off', async () => {
        await seedPalette()

        const results = await findSimilar({
          list: list(),
          fieldName: 'contentEmbedding',
          itemId: await idOf('reddish'),
          excludeSelf: false,
        })

        expect(results.map((result) => result.item.content)).toEqual(['reddish', 'red', 'blue'])
        expect(results[0].score).toBeCloseTo(1, 5)
      })

      test('narrows by the where it was given', async () => {
        await seedPalette()
        await database
          .context(null)
          .db.Article.create({ data: { content: 'red', published: false } })

        const results = await findSimilar({
          list: list(),
          fieldName: 'contentEmbedding',
          itemId: await idOf('reddish'),
          where: { published: { equals: false } },
        })

        expect(results).toHaveLength(1)
        expect(results[0].score).toBeCloseTo(0.8, 5)
      })

      test("combines excludeSelf's exclusion with the caller's own id predicate", async () => {
        await seedPalette()
        const redId = await idOf('red')
        const blueId = await idOf('blue')

        const results = await findSimilar({
          list: list(),
          fieldName: 'contentEmbedding',
          itemId: redId,
          where: { id: { in: [redId, blueId] } },
        })

        expect(results.map((result) => result.item.content)).toEqual(['blue'])
      })

      test('refuses an item with no embedding', async () => {
        await database.context(null).db.Article.create({ data: { content: '', published: true } })

        await expect(
          findSimilar({
            list: list(),
            fieldName: 'contentEmbedding',
            itemId: await idOf(''),
          }),
        ).rejects.toThrow('does not have an embedding in field "contentEmbedding"')
      })

      test('refuses an id no row this session can read carries', async () => {
        await expect(
          findSimilar({
            list: list(),
            fieldName: 'contentEmbedding',
            itemId: '00000000-0000-4000-8000-000000000000',
          }),
        ).rejects.toThrow('was not found, or this session may not read it')
      })
    })
  },
)
