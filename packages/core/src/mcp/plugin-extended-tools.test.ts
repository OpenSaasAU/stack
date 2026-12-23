import * as z from 'zod'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { config } from '../config/index.js'
import type { OpenSaasConfig, Plugin } from '../config/types.js'
import { text } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'
import { createMcpHandlers } from './handler.js'
import type { McpSessionProvider } from './types.js'

const BOOT = 120_000

const open = { query: () => true, create: () => true, update: () => true, delete: () => true }

const auditPlugin: Plugin = {
  name: 'audit',
  init: async (context) => {
    context.extendList('Post', {
      fields: { auditNote: text() },
      mcp: {
        tools: { delete: true },
        customTools: [
          {
            name: 'auditPost',
            description: 'Record an audit note',
            inputSchema: { type: 'object', properties: {} },
            handler: async () => ({ audited: true }),
          },
          {
            name: 'jsonAudit',
            description: 'JSON Schema output',
            inputSchema: { type: 'object', properties: {} },
            outputSchema: { type: 'object', properties: { audited: { type: 'boolean' } } },
            handler: async () => ({ audited: true }),
          },
          {
            name: 'listAudit',
            description: 'Array root is not allowed',
            inputSchema: { type: 'object', properties: {} },
            outputSchema: z.array(z.string()),
            handler: async () => ['a'],
          },
        ],
      },
    })
  },
}

function appConfig(plugins: Plugin[]): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    mcp: { enabled: true, basePath: '/api/mcp' },
    lists: {
      Post: {
        fields: { title: text() },
        access: { operation: open },
        mcp: {
          tools: { create: true, update: true },
          customTools: [
            {
              name: 'summarisePost',
              description: 'Summarise a post',
              inputSchema: { type: 'object', properties: {} },
              handler: async () => ({ summary: 'short' }),
            },
            {
              name: 'typedSummary',
              description: 'Typed summary',
              inputSchema: { type: 'object', properties: {} },
              outputSchema: z.object({ summary: z.string() }),
              handler: async () => ({ summary: 'short' }),
            },
            {
              name: 'brokenSummary',
              description: 'Breaks its schema',
              inputSchema: { type: 'object', properties: {} },
              outputSchema: z.object({ summary: z.string() }),
              handler: async () => ({ summary: 1 }),
            },
          ],
        },
      },
    },
    plugins,
  }
}

type ToolResult = {
  isError?: boolean
  content: Array<{ text: string }>
  structuredContent?: Record<string, unknown>
}

describe('MCP tools on a list a plugin extends', () => {
  let harness: TestContext
  let resolved: OpenSaasConfig
  const getSession: McpSessionProvider = async () => ({ userId: 'u1', clientId: 'client-1' })

  beforeAll(async () => {
    resolved = await config(appConfig([auditPlugin]))
    harness = await createTestContext(resolved)
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  async function rpc(method: string, params?: unknown): Promise<Record<string, unknown>> {
    const handlers = createMcpHandlers({
      config: resolved,
      getSession,
      getContext: async (session) => harness.context.withSession(session ?? null),
    })
    const response = await handlers.POST(
      new Request('http://localhost/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }),
    )
    return JSON.parse(await response.text())
  }

  async function toolNames(): Promise<string[]> {
    const body = await rpc('tools/list')
    const result = body.result as { tools: Array<{ name: string }> }
    return result.tools.map((tool) => tool.name)
  }

  async function callTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    const body = await rpc('tools/call', { name, arguments: args })
    return body.result as ToolResult
  }

  test(
    'the application-enabled write tools survive a plugin enabling a different tool',
    async () => {
      const names = await toolNames()
      expect(names).toEqual(
        expect.arrayContaining([
          'list_post_query',
          'list_post_create',
          'list_post_update',
          'list_post_delete',
        ]),
      )

      const created = await callTool('list_post_create', { data: { title: 'Draft' } })
      expect(created.isError).toBeFalsy()
      const id = (JSON.parse(created.content[0].text) as { item: { id: string } }).item.id

      const updated = await callTool('list_post_update', {
        where: { id },
        data: { title: 'Final' },
      })
      expect(updated.isError).toBeFalsy()
      const rows = await harness.context.db.Post.all()
      expect(rows.map((row) => row.title)).toEqual(['Final'])
    },
    BOOT,
  )

  test(
    "the application's custom tool survives a plugin adding its own",
    async () => {
      const names = await toolNames()
      expect(names).toEqual(expect.arrayContaining(['summarisePost', 'auditPost']))

      const summary = await callTool('summarisePost', {})
      expect(summary.isError).toBeFalsy()
      expect(JSON.parse(summary.content[0].text)).toEqual({ summary: 'short' })
    },
    BOOT,
  )

  test(
    'a custom tool declaring an outputSchema advertises it and returns structuredContent',
    async () => {
      const body = await rpc('tools/list')
      const tools = (body.result as { tools: Array<{ name: string; outputSchema?: unknown }> })
        .tools
      expect(tools.find((t) => t.name === 'typedSummary')?.outputSchema).toMatchObject({
        type: 'object',
      })
      expect(tools.find((t) => t.name === 'summarisePost')?.outputSchema).toBeUndefined()

      const typed = await callTool('typedSummary', {})
      expect(typed.structuredContent).toEqual({ summary: 'short' })
      expect(JSON.parse(typed.content[0].text)).toEqual({ summary: 'short' })
      expect((await callTool('summarisePost', {})).structuredContent).toBeUndefined()
    },
    BOOT,
  )

  test(
    "a custom tool's outputSchema lets a later release add a key",
    async () => {
      const body = await rpc('tools/list')
      const tools = (body.result as { tools: Array<{ name: string; outputSchema?: unknown }> })
        .tools
      const advertised = tools.find((t) => t.name === 'typedSummary')?.outputSchema
      expect(advertised).toHaveProperty('properties.summary')
      expect(advertised).not.toHaveProperty('additionalProperties')
    },
    BOOT,
  )

  test(
    'a result failing its outputSchema is a tool error with no structuredContent',
    async () => {
      const broken = await callTool('brokenSummary', {})
      expect(broken.isError).toBe(true)
      expect(broken.structuredContent).toBeUndefined()
    },
    BOOT,
  )

  test(
    'a JSON Schema outputSchema is advertised, and a non-object root is dropped',
    async () => {
      const body = await rpc('tools/list')
      const tools = (body.result as { tools: Array<{ name: string; outputSchema?: unknown }> })
        .tools
      expect(tools.find((t) => t.name === 'jsonAudit')?.outputSchema).toMatchObject({
        type: 'object',
      })
      expect(tools.find((t) => t.name === 'listAudit')?.outputSchema).toBeUndefined()
      expect((await callTool('jsonAudit', {})).structuredContent).toEqual({ audited: true })
      const list = await callTool('listAudit', {})
      expect(list.isError).toBeFalsy()
      expect(list.structuredContent).toBeUndefined()
    },
    BOOT,
  )

  test('a plugin setting a tool key the application set to another value is refused', async () => {
    const disabling: Plugin = {
      name: 'read-only',
      init: async (context) => {
        context.extendList('Post', { mcp: { tools: { update: false } } })
      },
    }
    await expect(config(appConfig([disabling]))).rejects.toThrow(
      'Plugin "read-only" tried to set "mcp.tools.update" on list "Post" to false, but the list already sets it to true.',
    )
  })
})
