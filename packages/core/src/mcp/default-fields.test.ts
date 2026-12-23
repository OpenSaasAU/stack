import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { z } from 'zod'
import { config as defineConfig } from '../config/index.js'
import { engineContextOf } from '../context/engine-context.js'
import { json, relationship, text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { createMcpHandlers } from './handler.js'

const BOOT = 120_000

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }
const everyTool = { tools: { create: true, update: true, delete: true } }

const bulky = (access?: { read: () => boolean }) => json({ access, mcp: { defaultField: false } })

const config = await defineConfig({
  db: { provider: 'postgresql' },
  mcp: { enabled: true, basePath: '/api/mcp' },
  lists: {
    Article: {
      fields: {
        title: text(),
        vector: bulky(),
        hidden: bulky({ read: () => false }),
        notes: relationship({ ref: 'Note.article', many: true }),
      },
      access: { operation: OPEN },
      mcp: everyTool,
    },
    Note: {
      fields: { body: text(), article: relationship({ ref: 'Article.notes' }) },
      access: { operation: OPEN },
    },
    Setting: {
      isSingleton: true,
      fields: { label: text(), vector: bulky() },
      access: { operation: OPEN },
    },
  },
})

const row = z.record(z.string(), z.unknown())
const said = z.object({
  items: z.array(row).default([]),
  item: row.default({}),
  count: z.number().optional(),
  refused: z.string().default(''),
})
const callResult = z.object({
  result: z.object({
    content: z.array(z.object({ text: z.string() })),
    isError: z.boolean().optional(),
  }),
})
const pageSchema = z.object({ take: row, skip: row })
const toolList = z.object({
  result: z.object({
    tools: z.array(z.looseObject({ name: z.string(), description: z.string() })),
  }),
})
const pagedInput = z.object({
  properties: pageSchema.extend({
    fields: z.object({
      properties: z.object({ notes: z.object({ properties: pageSchema }) }),
    }),
  }),
})

describe('what an MCP query returns and accepts', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(config)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    await database.truncate()
  })

  async function rpc(method: string, params?: unknown) {
    const { POST } = createMcpHandlers({
      config,
      getSession: async () => ({ userId: 'u1', clientId: 'c1', scopes: ['read', 'write'] }),
      getContext: async (session) => engineContextOf(database.context(session ?? null)),
    })
    const response = await POST(
      new Request('http://localhost/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }),
    )
    const body: unknown = await response.json()
    return body
  }

  async function call(name: string, args: Record<string, unknown> = {}) {
    const { result } = callResult.parse(await rpc('tools/call', { name, arguments: args }))
    const text = result.content[0].text
    return said.parse(result.isError ? { refused: text } : JSON.parse(text))
  }

  async function toolNamed(name: string) {
    const { result } = toolList.parse(await rpc('tools/list'))
    const tool = result.tools.find((listed) => listed.name === name)
    if (tool === undefined) throw new Error(`no tool named "${name}"`)
    return tool
  }

  const seed = () =>
    database
      .context(null)
      .sudo()
      .db.Article.create({ data: { title: 'a', vector: [1, 2, 3] } })

  test('a query without fields leaves out a field marked as not a default', async () => {
    await seed()
    const { items } = await call('list_article_query')
    expect(Object.keys(items[0]).sort()).toEqual(['id', 'title'])
  })

  test('a query that names the field returns it', async () => {
    await seed()
    const { items } = await call('list_article_query', { fields: { vector: true } })
    expect(items[0].vector).toEqual([1, 2, 3])
  })

  test('the row a write reads back leaves it out too', async () => {
    const created = await call('list_article_create', { data: { title: 'b', vector: [4] } })
    expect(created.item).toEqual({ id: created.item.id, title: 'b' })
    const updated = await call('list_article_update', {
      where: { id: created.item.id },
      data: { title: 'c' },
    })
    expect(updated.item).toEqual({ id: created.item.id, title: 'c' })
  })

  test('a singleton query leaves it out until it is named', async () => {
    await database
      .context(null)
      .sudo()
      .db.Setting.create({ data: { label: 'x', vector: [9] } })
    expect((await call('list_setting_query')).items[0]).toEqual({ id: 1, label: 'x' })
    const { items } = await call('list_setting_query', { fields: { vector: true } })
    expect(items[0].vector).toEqual([9])
  })

  test('the tool says which fields a default query leaves out, and no field the session cannot read', async () => {
    const query = await toolNamed('list_article_query')
    expect(query.description).toContain('vector')
    expect(query.description).not.toContain('hidden')
    expect((await toolNamed('list_note_query')).description).toBe(
      'Query Note records with optional filters',
    )
  })

  test.each([1.5, -1, 1e300, '1', null])(
    'take and skip refuse %j, naming the argument',
    async (value) => {
      const wants = 'must be a whole number from 0 to 9007199254740991'
      const nested = (page: object) => ({ fields: { notes: { fields: { body: true }, ...page } } })
      expect((await call('list_article_query', { take: value })).refused).toContain(
        `"Article.take" ${wants}`,
      )
      expect((await call('list_article_query', { skip: value })).refused).toContain(
        `"Article.skip" ${wants}`,
      )
      expect((await call('list_article_query', nested({ take: value }))).refused).toContain(
        `"Article.notes.take" ${wants}`,
      )
      expect((await call('list_article_query', nested({ skip: value }))).refused).toContain(
        `"Article.notes.skip" ${wants}`,
      )
    },
  )

  test('the largest page bound it accepts is one the database accepts', async () => {
    await seed()
    const last = Number.MAX_SAFE_INTEGER
    expect(await call('list_article_query', { take: last, skip: last })).toMatchObject({
      items: [],
      count: 0,
    })
    const { items } = await call('list_article_query', {
      fields: { notes: { fields: { body: true }, take: last, skip: last } },
    })
    expect(items[0].notes).toEqual([])
  })

  test('the schema states what take and skip accept', async () => {
    const { properties } = pagedInput.parse((await toolNamed('list_article_query')).inputSchema)
    const accepts = { type: 'integer', minimum: 0 }
    expect(properties.take).toMatchObject(accepts)
    expect(properties.skip).toMatchObject(accepts)
    expect(properties.fields.properties.notes.properties.take).toMatchObject(accepts)
    expect(properties.fields.properties.notes.properties.skip).toMatchObject(accepts)
  })
})
