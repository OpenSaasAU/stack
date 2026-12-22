import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { config as defineConfig, validateConfigFields } from '@opensaas/stack-core'
import type { FieldConfigValidationError, OpenSaasConfig } from '@opensaas/stack-core'
import { executeBeforeGenerateHooks } from '@opensaas/stack-core/config/plugin-engine'
import { text } from '@opensaas/stack-core/fields'
import { ragPlugin } from '@opensaas/stack-rag'
import { embedding, searchable } from '@opensaas/stack-rag/fields'
import {
  CONSUMER_PRELUDE,
  emitTypeFixture,
  type TypeFixture,
} from '../../tests/emit-type-fixture.js'

const source: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  plugins: [ragPlugin({ provider: { type: 'openai', apiKey: 'test-key' } })],
  lists: {
    Article: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        content: text(),
        contentEmbedding: embedding({ sourceField: 'content', dimensions: 1536 }),
        summary: searchable(text(), { dimensions: 1536 }),
        manualEmbedding: embedding({ dimensions: 1536, allowManualWrites: true }),
      },
    },
    Note: {
      fields: { title: text() },
    },
  },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function emittedArticle(json: string): Record<string, unknown> {
  let node: unknown = JSON.parse(json)
  for (const key of ['domain', 'namespaces', 'public', 'models', 'Article']) {
    if (!isRecord(node)) throw new Error(`the emitted contract has no "${key}" under it`)
    node = node[key]
  }
  if (!isRecord(node)) throw new Error('the emitted contract has no Article model')
  return node
}

describe('nearest() over a plugin-injected embedding column', () => {
  let fixture: TypeFixture
  let fieldErrors: FieldConfigValidationError[]

  beforeAll(async () => {
    const generated = await executeBeforeGenerateHooks(await defineConfig(source))
    fieldErrors = validateConfigFields(generated)
    fixture = await emitTypeFixture('rag-embedding', generated)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it('passes the self-containment gate, which runs before the contract is read', () => {
    expect(fieldErrors).toEqual([])
  })

  it('emits a vector column and a jsonb column beside it, and no Json', () => {
    const emitted = readFileSync(join(fixture.projectDir, 'prisma', 'contract.json'), 'utf-8')
    const fields: unknown = Reflect.get(emittedArticle(emitted), 'fields')
    if (!isRecord(fields)) throw new Error('the emitted Article carries no fields')

    expect(fields.contentEmbedding).toEqual({
      nullable: true,
      type: { codecId: 'pg/vector@1', kind: 'scalar', typeParams: { length: 1536 } },
    })
    expect(fields.contentEmbeddingMetadata).toEqual({
      nullable: true,
      type: { codecId: 'pg/jsonb@1', kind: 'scalar' },
    })

    expect(emitted).not.toContain('Json')
  })

  it('emits the wrapped text column and the companion pair searchable() derives', () => {
    const emitted = readFileSync(join(fixture.projectDir, 'prisma', 'contract.json'), 'utf-8')
    const fields: unknown = Reflect.get(emittedArticle(emitted), 'fields')
    if (!isRecord(fields)) throw new Error('the emitted Article carries no fields')

    expect(fields.summary).toEqual({
      nullable: true,
      type: { codecId: 'pg/text@1', kind: 'scalar' },
    })
    expect(fields.summaryEmbedding).toEqual({
      nullable: true,
      type: { codecId: 'pg/vector@1', kind: 'scalar', typeParams: { length: 1536 } },
    })
  })

  it('compiles nearest() against the emitted contract', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context
declare const queryVector: number[]

async function run() {
  const hits = await context.db.Article.where({ title: { contains: 'pg' } }).nearest(
    'contentEmbedding',
    queryVector,
    { limit: 5, minScore: 0.8 },
  )

  for (const { item, score } of hits) {
    console.log(item.title, score)
  }

  assertType<Exact<(typeof hits)[number]['score'], number>>()

  // @ts-expect-error the metadata column is not a vector column of this list
  await context.db.Article.nearest('contentEmbeddingMetadata', queryVector)

  // @ts-expect-error \`content\` is a text column, not a vector one
  await context.db.Article.nearest('content', queryVector)
}

void run
`)

    expect(output).toBe('')
  })

  it('compiles searchable() on a typed list', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Lists } from './.opensaas/lists.ts'
import { list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import { searchable } from '@opensaas/stack-rag/fields'

export const Article = list<Lists.Article.TypeInfo>({
  fields: {
    title: text(),
    content: searchable(text(), { provider: 'openai' }),
    summary: searchable(
      text({
        validation: { isRequired: true },
        access: { read: ({ item }) => item.title !== '' },
        hooks: {
          resolveInput: ({ resolvedData }) => resolvedData.summary,
          resolveOutput: ({ value }) => {
            assertType<Exact<typeof value, string | null>>()
            return value
          },
        },
      }),
      { dimensions: 1536 },
    ),
  },
})

export const Unannotated = list({
  fields: { content: searchable(text({ validation: { isRequired: true } })) },
})

export const Misspelt = list<Lists.Article.TypeInfo>({
  fields: {
    // @ts-expect-error the list has no such field
    contnet: searchable(text()),
  },
})
`)

    expect(output).toBe('')
  })

  it('compiles the search helpers against a generated list', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'
import { semanticSearch, findSimilar } from '@opensaas/stack-rag/runtime'
import type { EmbeddingProvider } from '@opensaas/stack-rag/providers'

declare const context: Context
declare const provider: EmbeddingProvider

async function run() {
  const hits = await semanticSearch({
    list: context.db.Article,
    fieldName: 'contentEmbedding',
    query: 'articles about machine learning',
    provider,
    limit: 10,
    minScore: 0.25,
  })

  const similar = await findSimilar({
    list: context.db.Article,
    fieldName: 'contentEmbedding',
    itemId: 'article-123',
    limit: 5,
  })

  // The row type reaches the caller off the list it passed, rather than
  // degrading to the \`Record<string, unknown>\` default.
  assertType<Exact<(typeof hits)[number]['score'], number>>()
  assertType<Exact<(typeof hits)[number]['item']['title'], string>>()
  assertType<Exact<(typeof similar)[number]['item']['content'], string | null>>()
}

void run
`)

    expect(output).toBe('')
  })

  it(
    'refuses a list with no vector column, the same as nearest() itself',
    { timeout: 300_000 },
    () => {
      const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'
import { semanticSearch, findSimilar } from '@opensaas/stack-rag/runtime'
import type { EmbeddingProvider } from '@opensaas/stack-rag/providers'

declare const context: Context
declare const provider: EmbeddingProvider

async function run() {
  // @ts-expect-error Note has no vector column of its own
  context.db.Note.nearest('title', [1])

  await semanticSearch({
    list: context.db.Note,
    // @ts-expect-error Note has no vector column, so fieldName is never
    fieldName: 'title',
    query: 'anything',
    provider,
  })

  await findSimilar({
    list: context.db.Note,
    // @ts-expect-error Note has no vector column, so fieldName is never
    fieldName: 'title',
    itemId: 'note-123',
  })
}

void run
`)

      expect(output).toBe('')
    },
  )

  it('reads the embedding back as the value the field declares', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'
import type { StoredEmbedding } from '@opensaas/stack-rag'

declare const context: Context

async function run() {
  const article = await context.db.Article.where({}).first()
  if (article === null) return

  assertType<Exact<typeof article.contentEmbedding, StoredEmbedding | null>>()
}

void run
`)

    expect(output).toBe('')
  })

  it('hides the metadata column behind the assembled logical key', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  const article = await context.db.Article.where({}).first()
  if (article === null) return

  // @ts-expect-error contentEmbeddingMetadata is a physical column, hidden behind \`contentEmbedding\`
  article.contentEmbeddingMetadata
}

void run
`)

    expect(output).toBe('')
  })

  it(
    'accepts the assembled value on create/update through a field open to manual writes',
    { timeout: 300_000 },
    () => {
      const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'
import type { StoredEmbedding } from '@opensaas/stack-rag'

declare const context: Context
declare const stored: StoredEmbedding

async function run() {
  await context.db.Article.create({ data: { title: 'a', manualEmbedding: stored } })
  await context.db.Article.update({ where: { id: '1' }, data: { manualEmbedding: null } })

  await context.db.Article.create({
    // @ts-expect-error the vector column is not writable directly — only the assembled logical key is
    data: { title: 'a', manualEmbedding: stored.vector },
  })

  await context.db.Article.create({
    // @ts-expect-error manualEmbeddingMetadata is a physical column, not writable directly
    data: { title: 'a', manualEmbeddingMetadata: stored.metadata },
  })
  await context.db.Article.update({
    where: { id: '1' },
    // @ts-expect-error manualEmbeddingMetadata is a physical column, not writable directly
    data: { manualEmbeddingMetadata: stored.metadata },
  })
}

void run
`)

      expect(output).toBe('')
    },
  )
})
