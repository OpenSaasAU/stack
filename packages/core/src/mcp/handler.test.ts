import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import * as z from 'zod'
import type { AccessContext, Session } from '../access/types.js'
import type { McpCustomTool, McpDefaultToolsConfig, OpenSaasConfig } from '../config/types.js'
import { checkbox, password, relationship, text, virtual } from '../fields/index.js'
import { createTestDatabase, ormClientFor, type TestDatabase } from '../testing/context.js'
import { getContext } from '../context/index.js'
import type { McpSessionProvider } from './types.js'
import { createMcpHandlers } from './handler.js'
import { McpToolError } from './tool-error.js'
import {
  McpProjectionRefusedError,
  generateFieldsProjectionSchema,
  resolveFieldsProjection,
} from './projection.js'
import { generateFieldSchemas } from './field-schema.js'
import { MCP_NESTED_TAKE_DEFAULT, MCP_NESTED_TAKE_MAX } from './constants.js'

const BOOT = 120_000

function unguardedSessionRule(): boolean {
  throw new TypeError("Cannot read properties of null (reading 'role')")
}

function explodesOnRealRows({ item }: { item: Record<string, unknown> }): boolean {
  if (item.title) throw new TypeError(`row explosion for ${String(item.title)}`)
  return true
}

function hasNoRows(value: unknown): boolean {
  return Array.isArray(value) && value.length === 0
}

function schemaConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    mcp: { enabled: true, basePath: '/api/mcp' },
    lists: {
      Settings: {
        isSingleton: true,
        fields: { siteName: text(), secretKey: text({ access: { read: () => false } }) },
        access: {
          operation: { query: ({ session }) => session?.userId === 'user-123', create: () => true },
        },
      },
      User: {
        fields: { name: text(), email: text() },
        access: { operation: { query: () => true, create: () => true } },
      },
      Comment: {
        fields: {
          body: text(),
          approved: checkbox(),
          internalNote: text({ access: { read: () => false } }),
          post: relationship({ ref: 'Post.comments' }),
          restrictedPost: relationship({ ref: 'Post.restrictedComments' }),
          gatedPost: relationship({ ref: 'Post.gatedComments' }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      Post: {
        fields: {
          title: text(),
          content: text(),
          author: relationship({ ref: 'User' }),
          comments: relationship({ ref: 'Comment.post', many: true }),
          restrictedComments: relationship({
            ref: 'Comment.restrictedPost',
            many: true,
            access: { read: () => false },
          }),
          gatedComments: relationship({
            ref: 'Comment.gatedPost',
            many: true,
            access: { read: ({ item }) => hasNoRows(item.gatedComments) },
          }),
          secretInfo: relationship({ ref: 'Secret' }),
          draftRef: relationship({ ref: 'Draft' }),
          unreadRef: relationship({ ref: 'Unread' }),
        },
        access: {
          operation: {
            query: () => true,
            create: () => true,
            update: () => true,
            delete: () => true,
          },
        },
      },
      Secret: {
        fields: { value: text() },
        access: { operation: { query: () => false } },
      },
      Draft: {
        fields: { title: text() },
        access: { operation: { query: () => true } },
        mcp: { enabled: false },
      },
      Unread: {
        fields: { code: text() },
        access: { operation: { query: () => true, create: () => true } },
        mcp: { tools: { read: false } },
      },
      Memo: {
        fields: {
          title: text(),
          internal: text({
            access: { read: () => false, create: () => false, update: () => false },
          }),
          adminOnly: text({
            access: {
              read: ({ session }) => session?.role === 'admin',
              create: ({ session }) => session?.role === 'admin',
              update: ({ session }) => session?.role === 'admin',
            },
          }),
          ownerNotes: text({
            access: {
              read: ({ session, item }) => item?.ownerId === session?.userId,
              update: ({ session, item }) => item?.ownerId === session?.userId,
            },
          }),
          draftedBy: text({
            access: { create: ({ inputData }) => inputData?.title !== 'forbidden' },
          }),
          ownerId: text(),
          notes: relationship({ ref: 'Memoed.memo', many: true }),
        },
        access: {
          operation: {
            query: () => true,
            create: () => true,
            update: () => true,
            delete: () => true,
          },
        },
      },
      Ledger: {
        fields: {
          entry: text({
            validation: { isRequired: true },
            access: { create: ({ session }) => session?.role === 'admin' },
          }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      Receipt: {
        fields: {
          total: text({
            db: { isNullable: false },
            access: { create: ({ session }) => session?.role === 'admin' },
          }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      Invoice: {
        fields: {
          total: text({
            db: { isNullable: false },
            defaultValue: 'unposted',
            access: { create: ({ session }) => session?.role === 'admin' },
          }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      Refund: {
        fields: {
          total: text({
            db: { isNullable: false },
            defaultValue: 'unposted',
            access: {
              create: ({ session }) => session?.role === 'admin',
              evaluateCreateWhenOmitted: true,
            },
          }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      Vault: {
        fields: { secret: text() },
        access: { operation: { query: () => true, create: () => false } },
      },
      SharedGate: {
        fields: { title: text() },
        access: {
          operation: {
            query: () => true,
            create: ({ item }) => item?.title !== 'locked',
            update: ({ item }) => item?.title !== 'locked',
          },
        },
      },
      UniqueThing: {
        fields: { slug: text({ isIndexed: 'unique' }) },
        access: { operation: { query: () => true, create: () => true } },
      },
      Memoed: {
        fields: {
          label: text(),
          hidden: text({ access: { read: () => false } }),
          memo: relationship({ ref: 'Memo.notes' }),
          reviewer: relationship({
            ref: 'User',
            access: { read: ({ item }) => item.label === 'open' },
          }),
        },
        access: { operation: { query: () => true } },
      },
      Brittle: {
        fields: {
          title: text(),
          brittle: text({
            access: {
              read: unguardedSessionRule,
              create: unguardedSessionRule,
              update: unguardedSessionRule,
            },
          }),
          landmine: text({ access: { read: explodesOnRealRows } }),
          notes: relationship({ ref: 'BrittleNote.parent', many: true }),
        },
        access: {
          operation: {
            query: () => true,
            create: () => true,
            update: () => true,
            delete: () => true,
          },
        },
      },
      BrittleNote: {
        fields: {
          label: text(),
          brittle: text({ access: { read: unguardedSessionRule } }),
          parent: relationship({ ref: 'Brittle.notes' }),
        },
        access: { operation: { query: () => true } },
      },
      CycleOne: {
        fields: {
          name: text(),
          echo: virtual({
            type: 'string',
            hooks: {
              resolveOutput: async ({ context }) => {
                await context.db.CycleTwo.all()
                return 'one'
              },
            },
          }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      CycleTwo: {
        fields: {
          name: text(),
          echo: virtual({
            type: 'string',
            hooks: {
              resolveOutput: async ({ context }) => {
                await context.db.CycleOne.all()
                return 'two'
              },
            },
          }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      Counter: {
        fields: {
          label: text(),
          parent: relationship({ ref: 'Counter.children' }),
          children: relationship({ ref: 'Counter.parent', many: true }),
        },
        db: { idField: 'int autoincrement' },
        access: {
          operation: {
            query: () => true,
            create: () => true,
            update: () => true,
            delete: () => true,
          },
        },
      },
      Tally: {
        fields: { label: text(), counter: relationship({ ref: 'Counter' }) },
        access: {
          operation: {
            query: () => true,
            create: () => true,
            update: () => true,
            delete: () => true,
          },
        },
      },
      NoTimestamps: {
        fields: { label: text() },
        db: { timestamps: false },
        access: {
          operation: {
            query: () => true,
            create: () => true,
            update: () => true,
            delete: () => true,
          },
        },
      },
      Category: {
        fields: {
          name: text(),
          parent: relationship({ ref: 'Category.children' }),
          children: relationship({ ref: 'Category.parent', many: true }),
        },
        access: { operation: { query: () => true } },
      },
    },
  }
}

function withEveryWriteTool(config: OpenSaasConfig): OpenSaasConfig {
  return {
    ...config,
    lists: Object.fromEntries(
      Object.entries(config.lists).map(([listKey, listConfig]) => [
        listKey,
        {
          ...listConfig,
          mcp: {
            ...listConfig.mcp,
            tools: { create: true, update: true, delete: true, ...listConfig.mcp?.tools },
          },
        },
      ]),
    ),
  }
}

type ToolList = Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>

describe('the MCP surface', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase(schemaConfig())
  }, BOOT)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    await database.truncate()
  })

  const session: McpSessionProvider = async () => ({
    userId: 'user-123',
    clientId: 'client-1',
    scopes: ['read', 'write'],
  })

  function contextFor(config: OpenSaasConfig): (session?: Session) => Promise<AccessContext> {
    const orm = ormClientFor(database.data, database.client.orm)
    return async (given?: Session) => ({
      ...getContext(
        config,
        orm,
        given ?? null,
        undefined,
        false,
        undefined,
        undefined,
        database.client,
      ),
      ormHandle: orm,
      _resolveOutputChain: [],
    })
  }

  function handlersFor(
    config: OpenSaasConfig = schemaConfig(),
    getSession: McpSessionProvider = session,
    extra: { resourceMetadataUrl?: string } = {},
  ) {
    return createMcpHandlers({
      config: withEveryWriteTool(config),
      getSession,
      getContext: contextFor(config),
      ...extra,
    })
  }

  async function rpc(
    method: string,
    params?: unknown,
    config?: OpenSaasConfig,
    getSession?: McpSessionProvider,
  ): Promise<{ status: number; body: Record<string, unknown> | null }> {
    const handlers = handlersFor(config, getSession)
    const response = await handlers.POST(
      new Request('http://localhost/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }),
    )
    const text = await response.text()
    return { status: response.status, body: text ? JSON.parse(text) : null }
  }

  async function listTools(config?: OpenSaasConfig): Promise<ToolList> {
    const { body } = await rpc('tools/list', undefined, config)
    return (body?.result as { tools: ToolList }).tools
  }

  async function callTool(name: string, args: Record<string, unknown>, config?: OpenSaasConfig) {
    return rpc('tools/call', { name, arguments: args }, config)
  }

  describe('a singleton list', () => {
    const payload = (body: Record<string, unknown> | null) =>
      JSON.parse(
        ((body?.result as { content: { text: string }[] }).content[0] as { text: string }).text,
      ) as { items: Record<string, unknown>[]; count: number }

    test(
      'list_settings_query returns the singleton row, honouring field access',
      async () => {
        const { body } = await callTool('list_settings_query', {})
        const result = payload(body)
        expect(result.count).toBe(1)
        expect(result.items).toHaveLength(1)
        expect(result.items[0]).not.toHaveProperty('secretKey')
      },
      BOOT,
    )

    test(
      'list_settings_query honours fields',
      async () => {
        const { body } = await callTool('list_settings_query', { fields: { siteName: true } })
        const result = payload(body)
        expect(Object.keys(result.items[0] ?? {}).sort()).toEqual(['id', 'siteName'])
      },
      BOOT,
    )

    test(
      'list_settings_query refuses a where argument',
      async () => {
        const { body } = await callTool('list_settings_query', {
          where: { siteName: { equals: 'x' } },
        })
        const result = body?.result as { isError?: boolean; content: { text: string }[] }
        expect(result.isError).toBe(true)
        expect(result.content[0]?.text).toContain('takes no "where"')
      },
      BOOT,
    )

    test(
      'a session denied query gets the empty value',
      async () => {
        const { body } = await rpc(
          'tools/call',
          { name: 'list_settings_query', arguments: {} },
          undefined,
          async () => ({ userId: 'someone-else', clientId: 'client-1', scopes: ['read'] }),
        )
        expect(body?.error).toBeDefined()
      },
      BOOT,
    )
  })

  describe('the handlers themselves', () => {
    test('all three verbs are handled', () => {
      const handlers = handlersFor()
      for (const verb of ['GET', 'POST', 'DELETE'] as const) {
        expect(typeof handlers[verb]).toBe('function')
      }
    })

    test.each(['GET', 'DELETE'] as const)(
      '%s answers 405 with Allow: POST',
      async (verb) => {
        const response = await handlersFor()[verb](
          new Request('http://localhost/api/mcp', { method: verb }),
        )

        expect(response.status).toBe(405)
        expect(response.headers.get('Allow')).toBe('POST')
      },
      BOOT,
    )

    test(
      'an unauthenticated GET keeps its 401 challenge',
      async () => {
        const response = await handlersFor(undefined, async () => null).GET(
          new Request('http://localhost/api/mcp', { method: 'GET' }),
        )

        expect(response.status).toBe(401)
      },
      BOOT,
    )

    test.each([
      ['{bad json', -32700, 'Parse error'],
      ['', -32700, 'Parse error'],
      ['null', -32600, 'Invalid Request'],
      ['42', -32600, 'Invalid Request'],
      ['[]', -32600, 'Invalid Request'],
    ])(
      'the body %j is a 400 JSON-RPC error',
      async (raw, code, message) => {
        const response = await handlersFor().POST(
          new Request('http://localhost/api/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: raw === '' ? undefined : raw,
          }),
        )

        expect(response.status).toBe(400)
        expect(await response.json()).toEqual({
          jsonrpc: '2.0',
          id: null,
          error: { code, message },
        })
      },
      BOOT,
    )

    test(
      'a config with MCP disabled answers 404 on every verb',
      async () => {
        const disabled = { ...schemaConfig(), mcp: { enabled: false } }
        const { status, body } = await rpc('tools/list', undefined, disabled)

        expect(status).toBe(404)
        expect(body).toEqual({ error: 'MCP not enabled' })
      },
      BOOT,
    )

    test(
      'no session is a 401 whose challenge is unchanged without resourceMetadataUrl',
      async () => {
        const handlers = handlersFor(schemaConfig(), async () => null)
        const response = await handlers.POST(
          new Request('http://localhost/api/mcp', { method: 'POST' }),
        )

        expect(response.headers.get('WWW-Authenticate')).toBe(
          'Bearer realm="/api/mcp", error="invalid_token"',
        )
      },
      BOOT,
    )

    test(
      'a resourceMetadataUrl that is not a plain http(s) URL is refused at creation',
      () => {
        for (const bad of ['not a url', 'javascript:alert(1)', 'https://x.test/a", evil="1']) {
          expect(() =>
            handlersFor(schemaConfig(), async () => null, { resourceMetadataUrl: bad }),
          ).toThrow(/resourceMetadataUrl/)
        }
      },
      BOOT,
    )

    test(
      'resourceMetadataUrl adds resource_metadata to the 401 challenge',
      async () => {
        const handlers = handlersFor(schemaConfig(), async () => null, {
          resourceMetadataUrl: 'http://localhost/.well-known/oauth-protected-resource',
        })
        const response = await handlers.POST(
          new Request('http://localhost/api/mcp', { method: 'POST' }),
        )

        expect(response.headers.get('WWW-Authenticate')).toBe(
          'Bearer realm="/api/mcp", error="invalid_token", resource_metadata="http://localhost/.well-known/oauth-protected-resource"',
        )
      },
      BOOT,
    )

    test(
      'no session is a 401 carrying the realm',
      async () => {
        const handlers = handlersFor(schemaConfig(), async () => null)
        const response = await handlers.POST(
          new Request('http://localhost/api/mcp', { method: 'POST' }),
        )

        expect(response.status).toBe(401)
        expect(response.headers.get('WWW-Authenticate')).toContain('realm="/api/mcp"')
      },
      BOOT,
    )

    test(
      'an unknown method is a JSON-RPC method-not-found',
      async () => {
        const { status, body } = await rpc('nope/nope')

        expect(status).toBe(400)
        expect(body?.error).toMatchObject({ code: -32601 })
      },
      BOOT,
    )

    test(
      'initialize answers with a legacy protocol version, and the notification is a bare 202',
      async () => {
        const { body } = await rpc('initialize', { protocolVersion: '2024-11-05' })
        expect(body?.result).toMatchObject({ protocolVersion: '2024-11-05' })

        const current = await rpc('initialize', { protocolVersion: '2025-11-25' })
        expect(current.body?.result).toMatchObject({ protocolVersion: '2025-11-25' })

        const unknown = await rpc('initialize', { protocolVersion: '2031-01-01' })
        expect(unknown.body?.result).toMatchObject({ protocolVersion: '2025-11-25' })

        const modern = await rpc('initialize', { protocolVersion: '2026-07-28' })
        expect(modern.body?.result).toMatchObject({ protocolVersion: '2025-11-25' })

        const handlers = handlersFor()
        const response = await handlers.POST(
          new Request('http://localhost/api/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
          }),
        )
        expect(response.status).toBe(202)
      },
      BOOT,
    )

    describe('the 2026-07-28 protocol', () => {
      const MODERN = '2026-07-28'

      function modernMeta(version = MODERN) {
        return {
          'io.modelcontextprotocol/protocolVersion': version,
          'io.modelcontextprotocol/clientInfo': { name: 'test-client', version: '1.0.0' },
          'io.modelcontextprotocol/clientCapabilities': {},
        }
      }

      async function modern(
        method: string,
        params: Record<string, unknown> = {},
        headers: Record<string, string> = {},
      ): Promise<{ status: number; body: Record<string, unknown> | null }> {
        const name = typeof params.name === 'string' ? { 'Mcp-Name': params.name } : {}
        const response = await handlersFor().POST(
          new Request('http://localhost/api/mcp', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'MCP-Protocol-Version': MODERN,
              'Mcp-Method': method,
              ...name,
              ...headers,
            },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 9,
              method,
              params: { _meta: modernMeta(), ...params },
            }),
          }),
        )
        const text = await response.text()
        return { status: response.status, body: text ? JSON.parse(text) : null }
      }

      test(
        'server/discover reports both eras, the tools capability and the server',
        async () => {
          const { status, body } = await modern('server/discover')
          expect(status).toBe(200)
          expect(body?.result).toMatchObject({
            resultType: 'complete',
            supportedVersions: [
              '2026-07-28',
              '2025-11-25',
              '2025-06-18',
              '2025-03-26',
              '2024-11-05',
            ],
            capabilities: { tools: {} },
            _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'opensaas-mcp-server' } },
            ttlMs: 0,
            cacheScope: 'private',
          })
        },
        BOOT,
      )

      test(
        'tools/list and tools/call answer with resultType and the server identity',
        async () => {
          const listed = await modern('tools/list')
          expect(listed.status).toBe(200)
          const result = listed.body?.result as Record<string, unknown>
          expect(result).toMatchObject({ resultType: 'complete', ttlMs: 0, cacheScope: 'private' })
          expect((result.tools as ToolList).map((tool) => tool.name)).toContain('list_post_query')

          const called = await modern('tools/call', { name: 'list_post_query', arguments: {} })
          expect(called.status).toBe(200)
          expect(called.body?.result).toMatchObject({
            resultType: 'complete',
            _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'opensaas-mcp-server' } },
          })
        },
        BOOT,
      )

      test(
        'an unsupported version is refused naming every supported one',
        async () => {
          const response = await handlersFor().POST(
            new Request('http://localhost/api/mcp', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'MCP-Protocol-Version': '1900-01-01',
                'Mcp-Method': 'tools/list',
              },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 3,
                method: 'tools/list',
                params: { _meta: modernMeta('1900-01-01') },
              }),
            }),
          )
          expect(response.status).toBe(400)
          expect(await response.json()).toMatchObject({
            id: 3,
            error: {
              code: -32022,
              data: { requested: '1900-01-01', supported: expect.arrayContaining([MODERN]) },
            },
          })
        },
        BOOT,
      )

      test(
        'a header that is missing or disagrees with the body is a HeaderMismatch',
        async () => {
          const versionMismatch = await modern(
            'tools/list',
            {},
            { 'MCP-Protocol-Version': '2025-11-25' },
          )
          const methodMismatch = await modern('tools/list', {}, { 'Mcp-Method': 'tools/call' })
          const nameMismatch = await modern(
            'tools/call',
            { name: 'list_post_query', arguments: {} },
            { 'Mcp-Name': 'list_user_query' },
          )
          for (const refused of [versionMismatch, methodMismatch, nameMismatch]) {
            expect(refused.status).toBe(400)
            expect(refused.body?.error).toMatchObject({ code: -32020 })
          }

          const encoded = `=?base64?${Buffer.from('list_post_query').toString('base64')}?=`
          const decoded = await modern(
            'tools/call',
            { name: 'list_post_query', arguments: {} },
            { 'Mcp-Name': encoded },
          )
          expect(decoded.status).toBe(200)
        },
        BOOT,
      )

      test(
        'a method this era removed is 404 Method not found',
        async () => {
          for (const method of ['ping', 'initialize', 'logging/setLevel']) {
            const { status, body } = await modern(method)
            expect(status).toBe(404)
            expect(body?.error).toMatchObject({ code: -32601 })
          }
        },
        BOOT,
      )

      test(
        'a request without client capabilities is Invalid params',
        async () => {
          const response = await handlersFor().POST(
            new Request('http://localhost/api/mcp', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'MCP-Protocol-Version': MODERN,
                'Mcp-Method': 'tools/list',
              },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 4,
                method: 'tools/list',
                params: { _meta: { 'io.modelcontextprotocol/protocolVersion': MODERN } },
              }),
            }),
          )
          expect(response.status).toBe(400)
          expect(await response.json()).toMatchObject({ error: { code: -32602 } })
        },
        BOOT,
      )
    })

    test(
      'initialize returns mcp.instructions, and omits the key when unset or empty',
      async () => {
        const withInstructions = (instructions?: string) => {
          const base = schemaConfig()
          return { ...base, mcp: { ...base.mcp, instructions } }
        }
        const initialize = async (instructions?: string) =>
          (await rpc('initialize', {}, withInstructions(instructions))).body?.result
        expect(await initialize('Use list_x first.')).toMatchObject({
          instructions: 'Use list_x first.',
        })
        expect(await initialize()).not.toHaveProperty('instructions')
        expect(await initialize('')).not.toHaveProperty('instructions')
      },
      BOOT,
    )

    test(
      'the provider receives the incoming request and the body stays readable',
      async () => {
        const seen: Array<{ method: string; url: string }> = []
        const handlers = handlersFor(schemaConfig(), async (req) => {
          seen.push({ method: req.method, url: req.url })
          await req.text()
          return { userId: 'user-123', clientId: 'client-1' }
        })

        const response = await handlers.POST(
          new Request('http://localhost/api/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
          }),
        )

        expect(response.status).toBe(200)
        expect(seen).toEqual([{ method: 'POST', url: 'http://localhost/api/mcp' }])
      },
      BOOT,
    )

    test(
      'the session the provider returns reaches getContext',
      async () => {
        const config = schemaConfig()
        const build = contextFor(config)
        const spy = vi.fn(build)
        const handlers = createMcpHandlers({ config, getSession: session, getContext: spy })

        await handlers.POST(
          new Request('http://localhost/api/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
          }),
        )

        expect(spy).toHaveBeenCalledTimes(1)
        expect(spy.mock.calls[0][0]).toMatchObject({ userId: 'user-123' })
      },
      BOOT,
    )

    test(
      'a __proto__ session key does not set the prototype of the session reaching getContext',
      async () => {
        const config = schemaConfig()
        const spy = vi.fn(contextFor(config))
        const poisoned: McpSessionProvider = async () => {
          const parsed: { userId: string; clientId: string; team: string } = JSON.parse(
            '{"userId":"user-123","clientId":"client-1","team":"blue","__proto__":{"role":"admin"}}',
          )
          return parsed
        }
        const handlers = createMcpHandlers({ config, getSession: poisoned, getContext: spy })

        await handlers.POST(
          new Request('http://localhost/api/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
          }),
        )

        const received = spy.mock.calls[0][0]
        expect(received).toBeDefined()
        expect(Object.getPrototypeOf(received)).toBe(Object.prototype)
        expect(received).not.toHaveProperty('role')
        expect(received).toMatchObject({ userId: 'user-123', team: 'blue' })
      },
      BOOT,
    )

    test(
      'a custom session field resolved to undefined does not reach getContext (#1397)',
      async () => {
        const withUndefinedField: McpSessionProvider = async () => ({
          userId: 'user-123',
          clientId: 'client-1',
          role: undefined,
        })

        const { status, body } = await rpc('tools/list', undefined, undefined, withUndefinedField)

        expect(status).toBe(200)
        expect(body?.error).toBeUndefined()
      },
      BOOT,
    )
  })

  describe('the context factory an application hands in', () => {
    function appFacingContextFor(config: OpenSaasConfig) {
      const orm = ormClientFor(database.data, database.client.orm)
      return async (given?: Session) =>
        getContext(
          config,
          orm,
          given ?? null,
          undefined,
          false,
          undefined,
          undefined,
          database.client,
        )
    }

    test(
      'the app-facing context carries no engine members',
      async () => {
        const context = await appFacingContextFor(schemaConfig())()

        expect('ormHandle' in context).toBe(false)
        expect('_resolveOutputChain' in context).toBe(false)
      },
      BOOT,
    )

    test(
      'tools/list and a write both work through it',
      async () => {
        const config = schemaConfig()
        const handlers = createMcpHandlers({
          config: withEveryWriteTool(config),
          getSession: session,
          getContext: appFacingContextFor(config),
        })

        const post = async (method: string, params?: unknown) => {
          const response = await handlers.POST(
            new Request('http://localhost/api/mcp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
            }),
          )
          return { status: response.status, body: JSON.parse(await response.text()) }
        }

        const listed = await post('tools/list')
        expect(
          (listed.body.result as { tools: ToolList }).tools.map((tool) => tool.name),
        ).toContain('list_post_create')

        const called = await post('tools/call', {
          name: 'list_post_create',
          arguments: { data: { title: 'through the app-facing context' } },
        })
        expect(called.status).toBe(200)
        const payload = JSON.parse(
          (called.body.result as { content: Array<{ text: string }> }).content[0].text,
        )
        expect(payload).toMatchObject({
          success: true,
          item: { title: 'through the app-facing context' },
        })

        const context = await appFacingContextFor(config)()
        expect(await context.db.Post.all()).toMatchObject([
          { title: 'through the app-facing context' },
        ])
      },
      BOOT,
    )
  })

  describe('the vocabulary tools/list publishes', () => {
    test(
      'a readable list gets its four CRUD tools',
      async () => {
        const names = (await listTools()).map((tool) => tool.name)

        for (const operation of ['query', 'create', 'update', 'delete']) {
          expect(names).toContain(`list_post_${operation}`)
        }
      },
      BOOT,
    )

    test(
      'a list the session cannot query, and an MCP-disabled list, carry no tools at all',
      async () => {
        const names = (await listTools()).map((tool) => tool.name)

        expect(names.filter((name) => name.startsWith('list_secret_'))).toEqual([])
        expect(names.filter((name) => name.startsWith('list_draft_'))).toEqual([])
      },
      BOOT,
    )

    test(
      'a per-operation mcp.tools entry drops just that tool',
      async () => {
        const config = schemaConfig()
        config.lists.User.mcp = { tools: { delete: false } }
        const names = (await listTools(config)).map((tool) => tool.name)

        expect(names).toContain('list_user_query')
        expect(names).not.toContain('list_user_delete')
      },
      BOOT,
    )

    test(
      'a custom tool is advertised beside the derived ones',
      async () => {
        const config = schemaConfig()
        config.lists.Post.mcp = {
          customTools: [
            {
              name: 'publish',
              description: 'Publish a post',
              inputSchema: z.object({ id: z.string() }),
              handler: async () => ({ published: true }),
            },
          ],
        }

        const tool = (await listTools(config)).find((entry) => entry.name === 'publish')
        expect(tool?.description).toBe('Publish a post')
      },
      BOOT,
    )

    test(
      'the fields schema advertises scalars as booleans and relations as nested selectors',
      async () => {
        const tools = await listTools()
        const query = tools.find((tool) => tool.name === 'list_post_query')
        const properties = query?.inputSchema.properties as Record<string, unknown>
        const fields = properties.fields as { properties: Record<string, unknown> }

        expect(fields.properties.title).toMatchObject({ type: 'boolean' })
        expect(fields.properties.author).toHaveProperty('properties')
        expect(fields.properties.secretInfo).toBeUndefined()
        expect(fields.properties.draftRef).toBeUndefined()
      },
      BOOT,
    )

    test(
      'the fields schema pins the exact wire shape for a scalar, a to-one and a to-many relation',
      async () => {
        const tools = await listTools()
        const query = tools.find((tool) => tool.name === 'list_post_query')
        const properties = query?.inputSchema.properties as Record<string, unknown>
        const fields = properties.fields as { properties: Record<string, unknown> }

        expect(fields.properties.title).toEqual({
          type: 'boolean',
          description: 'Include the "title" field',
        })

        expect(fields.properties.author).toEqual({
          type: 'object',
          description: 'Select fields from the related User record',
          properties: {
            fields: {
              type: 'object',
              description: 'Fields to return from User',
              properties: {
                id: {
                  type: 'boolean',
                  description: 'Include the "id" field (always returned regardless of selection)',
                },
                createdAt: { type: 'boolean', description: 'Include the "createdAt" field' },
                updatedAt: { type: 'boolean', description: 'Include the "updatedAt" field' },
                name: { type: 'boolean', description: 'Include the "name" field' },
                email: { type: 'boolean', description: 'Include the "email" field' },
              },
              additionalProperties: false,
            },
          },
          required: ['fields'],
          additionalProperties: false,
        })

        expect(fields.properties.comments).toEqual({
          type: 'object',
          description: 'Select fields from the related Comment records',
          properties: {
            fields: {
              type: 'object',
              description: 'Fields to return from Comment',
              properties: {
                id: {
                  type: 'boolean',
                  description: 'Include the "id" field (always returned regardless of selection)',
                },
                createdAt: { type: 'boolean', description: 'Include the "createdAt" field' },
                updatedAt: { type: 'boolean', description: 'Include the "updatedAt" field' },
                body: { type: 'boolean', description: 'Include the "body" field' },
                approved: { type: 'boolean', description: 'Include the "approved" field' },
                postId: { type: 'boolean', description: 'Include the "postId" field' },
                gatedPostId: { type: 'boolean', description: 'Include the "gatedPostId" field' },
                restrictedPostId: {
                  type: 'boolean',
                  description: 'Include the "restrictedPostId" field',
                },
              },
              additionalProperties: false,
            },
            where: {
              type: 'object',
              description: expect.stringContaining('Where vocabulary'),
            },
            orderBy: { type: 'object', description: expect.any(String) },
            take: { type: 'integer', minimum: 0, description: expect.any(String) },
            skip: { type: 'integer', minimum: 0, description: expect.any(String) },
            count: { type: 'boolean', description: expect.any(String) },
          },
          additionalProperties: false,
        })
        expect(fields.properties.comments).not.toHaveProperty('required')
      },
      BOOT,
    )

    test(
      "the where argument's description names the Where vocabulary, not Prisma",
      async () => {
        const tools = await listTools()
        const query = tools.find((tool) => tool.name === 'list_post_query')
        const properties = query?.inputSchema.properties as {
          where: { type: string; description: string }
        }

        expect(properties.where.description).toContain('Where vocabulary')
        expect(properties.where.description).not.toContain('Prisma')
      },
      BOOT,
    )

    test(
      'a self-referential relation terminates rather than recursing',
      async () => {
        const tools = await listTools()
        const query = tools.find((tool) => tool.name === 'list_category_query')
        const properties = query?.inputSchema.properties as Record<string, unknown>
        const serialised = JSON.stringify(properties.fields)

        expect(serialised.length).toBeLessThan(20_000)
        expect(properties.fields).toBeDefined()
      },
      BOOT,
    )

    test(
      'connect is advertised on the owning end alone, beside null',
      async () => {
        const tools = await listTools()
        const create = tools.find((tool) => tool.name === 'list_comment_create')
        const properties = create?.inputSchema.properties as Record<string, unknown>
        const data = properties.data as { properties: Record<string, unknown> }
        const post = JSON.stringify(data.properties.post)

        expect(post).toContain('connect')
        expect(post).toContain('null')

        const postCreate = tools.find((tool) => tool.name === 'list_post_create')
        const postData = (postCreate?.inputSchema.properties as Record<string, unknown>).data as {
          properties: Record<string, unknown>
        }
        expect(postData.properties.comments).toBeUndefined()
      },
      BOOT,
    )
  })

  describe('the field grain of the published vocabulary', () => {
    const anonymous: McpSessionProvider = async () => ({ userId: 'anon-1', clientId: 'client-1' })
    const author: McpSessionProvider = async () => ({
      userId: 'user-123',
      clientId: 'client-1',
      role: 'author',
    })
    const admin: McpSessionProvider = async () => ({
      userId: 'admin-1',
      clientId: 'client-1',
      role: 'admin',
    })

    async function toolsFor(getSession: McpSessionProvider): Promise<ToolList> {
      const { body } = await rpc('tools/list', undefined, schemaConfig(), getSession)
      return (body?.result as { tools: ToolList }).tools
    }

    async function fieldsSchemaFor(
      getSession: McpSessionProvider,
      toolName: string,
    ): Promise<Record<string, unknown>> {
      const tool = (await toolsFor(getSession)).find((entry) => entry.name === toolName)
      const properties = tool?.inputSchema.properties as Record<string, unknown>
      return (properties.fields as { properties: Record<string, unknown> }).properties
    }

    async function dataSchemaFor(
      getSession: McpSessionProvider,
      toolName: string,
    ): Promise<Record<string, unknown> | undefined> {
      const tool = (await toolsFor(getSession)).find((entry) => entry.name === toolName)
      if (!tool) return undefined
      const properties = tool.inputSchema.properties as Record<string, unknown>
      return (properties.data as { properties: Record<string, unknown> }).properties
    }

    async function refusalText(
      getSession: McpSessionProvider,
      fields: Record<string, unknown>,
      toolName = 'list_memo_query',
      depth: 'level-1' | 'level-2' = 'level-1',
    ): Promise<string> {
      const { body } = await rpc(
        'tools/call',
        { name: toolName, arguments: { fields } },
        schemaConfig(),
        getSession,
      )
      const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
      expect(result.isError).toBe(true)
      const text = result.content[0].text
      expect(text).toContain(depth === 'level-1' ? 'Available fields: ' : 'at this depth')
      return text
    }

    async function writeRefusalText(
      getSession: McpSessionProvider,
      toolName: string,
      args: Record<string, unknown>,
    ): Promise<string> {
      const { body } = await rpc(
        'tools/call',
        { name: toolName, arguments: args },
        schemaConfig(),
        getSession,
      )
      const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
      expect(result.isError).toBe(true)
      const text = result.content[0].text
      expect(text).toContain('Available fields: ')
      return text
    }

    test(
      'a constantly denied field leaves the read vocabulary for every session',
      async () => {
        for (const getSession of [anonymous, author, admin]) {
          const fields = await fieldsSchemaFor(getSession, 'list_memo_query')
          expect(fields.title).toBeDefined()
          expect(fields.internal).toBeUndefined()

          const posts = await fieldsSchemaFor(getSession, 'list_post_query')
          expect(posts.comments).toBeDefined()
          expect(posts.restrictedComments).toBeUndefined()
        }
      },
      BOOT,
    )

    test(
      'a session-keyed field is advertised to the admin and withheld from the others',
      async () => {
        expect((await fieldsSchemaFor(admin, 'list_memo_query')).adminOnly).toBeDefined()
        expect((await fieldsSchemaFor(author, 'list_memo_query')).adminOnly).toBeUndefined()
        expect((await fieldsSchemaFor(anonymous, 'list_memo_query')).adminOnly).toBeUndefined()
      },
      BOOT,
    )

    test(
      'a rule that reaches into the row stays advertised to every session',
      async () => {
        for (const getSession of [anonymous, author, admin]) {
          expect((await fieldsSchemaFor(getSession, 'list_memo_query')).ownerNotes).toBeDefined()
        }
      },
      BOOT,
    )

    test(
      'the second projection level is filtered by the same rule',
      async () => {
        const fields = await fieldsSchemaFor(author, 'list_memo_query')
        const nested = (fields.notes as { properties: Record<string, unknown> }).properties
        const level2 = (nested.fields as { properties: Record<string, unknown> }).properties

        expect(level2.label).toBeDefined()
        expect(level2.hidden).toBeUndefined()
      },
      BOOT,
    )

    test(
      'the second level offers a foreign key only when its relation is readable without a row',
      async () => {
        const fields = await fieldsSchemaFor(author, 'list_memo_query')
        const nested = (fields.notes as { properties: Record<string, unknown> }).properties
        const level2 = (nested.fields as { properties: Record<string, unknown> }).properties

        expect(level2.memoId).toBeDefined()
        expect(level2.reviewerId).toBeUndefined()
      },
      BOOT,
    )

    test(
      'the create and update data schemas drop what the session can never write',
      async () => {
        const authorCreate = await dataSchemaFor(author, 'list_memo_create')
        expect(authorCreate?.title).toBeDefined()
        expect(authorCreate?.internal).toBeUndefined()
        expect(authorCreate?.adminOnly).toBeUndefined()

        const adminCreate = await dataSchemaFor(admin, 'list_memo_create')
        expect(adminCreate?.adminOnly).toBeDefined()

        const authorUpdate = await dataSchemaFor(author, 'list_memo_update')
        expect(authorUpdate?.internal).toBeUndefined()
        expect(authorUpdate?.adminOnly).toBeUndefined()
        expect(authorUpdate?.ownerNotes).toBeDefined()
      },
      BOOT,
    )

    test(
      'a virtual field is left out of the create and update data schemas',
      async () => {
        for (const tool of ['list_cycleOne_create', 'list_cycleOne_update']) {
          const data = await dataSchemaFor(admin, tool)
          expect(data?.name).toBeDefined()
          expect(data?.echo).toBeUndefined()
        }
      },
      BOOT,
    )

    test(
      'a write rule that reads the payload is row-dependent, not a denial',
      async () => {
        expect((await dataSchemaFor(author, 'list_memo_create'))?.draftedBy).toBeDefined()
      },
      BOOT,
    )

    test(
      'a create naming a field the data schema withheld is refused in the same bytes as a name that never existed',
      async () => {
        const dropped = await writeRefusalText(author, 'list_memo_create', {
          data: { title: 'x', internal: 'y' },
        })
        const unknown = await writeRefusalText(author, 'list_memo_create', {
          data: { title: 'x', neverExisted: 'y' },
        })

        expect(dropped).toBe(unknown.replace('neverExisted', 'internal'))
        expect(unknown).not.toContain('internal')
        expect(unknown).not.toContain('adminOnly')

        const adminDropped = await writeRefusalText(admin, 'list_memo_create', {
          data: { title: 'x', internal: 'y' },
        })
        expect(adminDropped).toBe(
          (
            await writeRefusalText(admin, 'list_memo_create', {
              data: { title: 'x', neverExisted: 'y' },
            })
          ).replace('neverExisted', 'internal'),
        )
      },
      BOOT,
    )

    test(
      'a create naming a role-gated field withheld from THIS session is refused the same way, but not for the role it is advertised to',
      async () => {
        const dropped = await writeRefusalText(author, 'list_memo_create', {
          data: { title: 'x', adminOnly: 'y' },
        })
        const unknown = await writeRefusalText(author, 'list_memo_create', {
          data: { title: 'x', neverExisted: 'y' },
        })
        expect(dropped).toBe(unknown.replace('neverExisted', 'adminOnly'))

        const asAdmin = await rpc(
          'tools/call',
          { name: 'list_memo_create', arguments: { data: { title: 'x', adminOnly: 'y' } } },
          schemaConfig(),
          admin,
        )
        const result = asAdmin.body?.result as { isError?: boolean }
        expect(result.isError).toBeUndefined()
      },
      BOOT,
    )

    test(
      'an update naming a field the data schema withheld is refused in the same bytes as a name that never existed',
      async () => {
        const placeholderId = '00000000-0000-0000-0000-000000000000'
        const dropped = await writeRefusalText(author, 'list_memo_update', {
          where: { id: placeholderId },
          data: { internal: 'y' },
        })
        const unknown = await writeRefusalText(author, 'list_memo_update', {
          where: { id: placeholderId },
          data: { neverExisted: 'y' },
        })

        expect(dropped).toBe(unknown.replace('neverExisted', 'internal'))
      },
      BOOT,
    )

    test(
      "a row-dependent denial at write time is not masked — it reaches the caller as the write pipeline's own refusal",
      async () => {
        const created = await rpc(
          'tools/call',
          {
            name: 'list_memo_create',
            arguments: { data: { title: 'seed', ownerId: 'someone-else' } },
          },
          schemaConfig(),
          author,
        )
        const createdPayload = JSON.parse(
          (created.body?.result as { content: Array<{ text: string }> }).content[0].text,
        )
        const id = createdPayload.item.id

        const updated = await rpc(
          'tools/call',
          {
            name: 'list_memo_update',
            arguments: { where: { id }, data: { ownerNotes: 'sneaky' } },
          },
          schemaConfig(),
          author,
        )
        const result = updated.body?.result as {
          isError?: boolean
          content: Array<{ text: string }>
        }
        expect(result.isError).toBe(true)
        const text = result.content[0].text

        expect(text).toContain('field-level access denied')
        expect(text).not.toContain('Available fields: ')
      },
      BOOT,
    )

    test(
      'the available-fields tail names exactly what the create schema advertises',
      async () => {
        const advertised = Object.keys((await dataSchemaFor(author, 'list_memo_create')) ?? {})
        const refusal = await writeRefusalText(author, 'list_memo_create', {
          data: { neverExisted: 'y' },
        })
        const tail = refusal.slice(refusal.indexOf('Available fields: ') + 18, -1)

        expect(tail.split(', ')).toEqual(advertised)
      },
      BOOT,
    )

    test(
      'a required field the session cannot write removes the create tool entirely',
      async () => {
        const authorNames = (await toolsFor(author)).map((tool) => tool.name)
        expect(authorNames).toContain('list_ledger_query')
        expect(authorNames).not.toContain('list_ledger_create')

        const adminNames = (await toolsFor(admin)).map((tool) => tool.name)
        expect(adminNames).toContain('list_ledger_create')
      },
      BOOT,
    )

    test(
      'a db.isNullable: false field the session cannot write removes the create tool the same way',
      async () => {
        const authorNames = (await toolsFor(author)).map((tool) => tool.name)
        expect(authorNames).toContain('list_receipt_query')
        expect(authorNames).not.toContain('list_receipt_create')

        const adminNames = (await toolsFor(admin)).map((tool) => tool.name)
        expect(adminNames).toContain('list_receipt_create')
      },
      BOOT,
    )

    test(
      'a defaultValue keeps the create tool, without the denied field in its schema',
      async () => {
        expect(await dataSchemaFor(author, 'list_invoice_create')).toEqual({})
        expect(await dataSchemaFor(admin, 'list_invoice_create')).toHaveProperty('total')

        for (const session of [author, admin]) {
          const { body } = await rpc(
            'tools/call',
            { name: 'list_invoice_create', arguments: { data: {} } },
            schemaConfig(),
            session,
          )
          const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
          expect(result.isError).toBeUndefined()
          expect(JSON.parse(result.content[0].text)).toMatchObject({ item: { total: 'unposted' } })
        }
      },
      BOOT,
    )

    test(
      'a malformed id for a foreign key the session cannot filter on is refused as an unknown key is',
      async () => {
        const refusal = async (key: string) => {
          const { body } = await rpc(
            'tools/call',
            {
              name: 'list_memoed_query',
              arguments: { where: { [key]: { equals: 'not-a-uuid' } } },
            },
            schemaConfig(),
            author,
          )
          const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
          expect(result.isError).toBe(true)
          return result.content[0].text
        }
        const unknown = await refusal('nothingId')
        expect((await refusal('reviewerId')).replaceAll('reviewerId', 'nothingId')).toBe(unknown)
      },
      BOOT,
    )

    test(
      'a defaultValue does not keep the create tool when evaluateCreateWhenOmitted denies it',
      async () => {
        const authorNames = (await toolsFor(author)).map((tool) => tool.name)
        expect(authorNames).toContain('list_refund_query')
        expect(authorNames).not.toContain('list_refund_create')

        const adminNames = (await toolsFor(admin)).map((tool) => tool.name)
        expect(adminNames).toContain('list_refund_create')
      },
      BOOT,
    )

    test(
      'a row-independent operation-level create denial removes the create tool for every session',
      async () => {
        for (const getSession of [anonymous, author, admin]) {
          const names = (await toolsFor(getSession)).map((tool) => tool.name)
          expect(names).toContain('list_vault_query')
          expect(names).not.toContain('list_vault_create')
        }
      },
      BOOT,
    )

    test(
      'a row-dependent operation-level create rule stays advertised',
      async () => {
        for (const getSession of [anonymous, author, admin]) {
          const names = (await toolsFor(getSession)).map((tool) => tool.name)
          expect(names).toContain('list_sharedGate_create')
        }

        const { body } = await callTool('list_sharedGate_create', { data: { title: 'new' } })
        const result = body?.result as { isError?: boolean }
        expect(result.isError).toBeUndefined()
      },
      BOOT,
    )

    test(
      'a dropped field is refused in the same bytes as a name that never existed',
      async () => {
        const dropped = await refusalText(author, { internal: true })
        const unknown = await refusalText(author, { neverExisted: true })

        expect(dropped).toBe(unknown.replace('neverExisted', 'internal'))
        expect(unknown).not.toContain('internal')
        expect(unknown).not.toContain('adminOnly')

        const adminDropped = await refusalText(admin, { internal: true })
        expect(adminDropped).toBe(
          (await refusalText(admin, { neverExisted: true })).replace('neverExisted', 'internal'),
        )
      },
      BOOT,
    )

    test(
      'a relation the schema withheld is refused in the same bytes as a name that never existed',
      async () => {
        const unknown = await refusalText(author, { neverExisted: true }, 'list_post_query')

        expect(
          await refusalText(author, { secretInfo: { fields: { value: true } } }, 'list_post_query'),
        ).toBe(unknown.replace('neverExisted', 'secretInfo'))
        expect(
          await refusalText(author, { draftRef: { fields: { title: true } } }, 'list_post_query'),
        ).toBe(unknown.replace('neverExisted', 'draftRef'))
        expect(unknown).not.toContain('secretInfo')
        expect(unknown).not.toContain('draftRef')
        expect(unknown).not.toContain('restrictedComments')
      },
      BOOT,
    )

    test(
      'the available-fields tail names exactly what the schema advertises',
      async () => {
        const advertised = Object.keys(await fieldsSchemaFor(author, 'list_post_query')).filter(
          (name) => !['id', 'createdAt', 'updatedAt'].includes(name),
        )
        const refusal = await refusalText(author, { neverExisted: true }, 'list_post_query')
        const tail = refusal.slice(refusal.indexOf('Available fields: ') + 18, -1)

        expect(tail.split(', ')).toEqual(advertised)
      },
      BOOT,
    )

    test(
      'the second level refuses a relation in the same bytes as a name that never existed',
      async () => {
        const relationNamed = await refusalText(
          author,
          { notes: { fields: { memo: true } } },
          'list_memo_query',
          'level-2',
        )
        const unknown = await refusalText(
          author,
          { notes: { fields: { neverExisted: true } } },
          'list_memo_query',
          'level-2',
        )

        expect(relationNamed).toBe(unknown.replace('neverExisted', 'memo'))
        expect(unknown).not.toContain('memo"')

        const fields = await fieldsSchemaFor(author, 'list_memo_query')
        const nested = (fields.notes as { properties: Record<string, unknown> }).properties
        const level2 = (nested.fields as { properties: Record<string, unknown> }).properties
        expect(level2.memo).toBeUndefined()
      },
      BOOT,
    )

    test(
      'a field rule that throws costs that field its advertisement, not the whole listing',
      async () => {
        const names = (await toolsFor(anonymous)).map((tool) => tool.name)
        expect(names).toContain('list_brittle_query')
        expect(names).toContain('list_post_query')

        const fields = await fieldsSchemaFor(anonymous, 'list_brittle_query')
        expect(fields.title).toBeDefined()
        expect(fields.brittle).toBeUndefined()

        const nested = (fields.notes as { properties: Record<string, unknown> }).properties
        const level2 = (nested.fields as { properties: Record<string, unknown> }).properties
        expect(level2.label).toBeDefined()
        expect(level2.brittle).toBeUndefined()

        const data = await dataSchemaFor(anonymous, 'list_brittle_update')
        expect(data?.title).toBeDefined()
        expect(data?.brittle).toBeUndefined()
      },
      BOOT,
    )

    test(
      'resolveFieldsProjection contains the same rule errors the advertisement does (#1361)',
      async () => {
        const config = schemaConfig()
        const context = await contextFor(config)()

        const projection = await generateFieldsProjectionSchema(
          'Brittle',
          config.lists.Brittle,
          config,
          null,
          context,
        )
        expect(
          (projection as { properties: Record<string, unknown> }).properties.brittle,
        ).toBeUndefined()

        await expect(
          resolveFieldsProjection(
            { title: true },
            'Brittle',
            config.lists.Brittle,
            config,
            null,
            context,
          ),
        ).resolves.toBeDefined()

        await expect(
          resolveFieldsProjection(
            { brittle: true },
            'Brittle',
            config.lists.Brittle,
            config,
            null,
            context,
          ),
        ).rejects.toThrow(McpProjectionRefusedError)
      },
      BOOT,
    )

    test(
      'the fields projection omits createdAt/updatedAt for a list that opts out of them, and Post still carries them (#1316)',
      async () => {
        const config = schemaConfig()
        const context = await contextFor(config)()

        const noTimestamps = await generateFieldsProjectionSchema(
          'NoTimestamps',
          config.lists.NoTimestamps,
          config,
          null,
          context,
        )
        const noTimestampsProperties = (noTimestamps as { properties: Record<string, unknown> })
          .properties
        expect(noTimestampsProperties.id).toBeDefined()
        expect(noTimestampsProperties.createdAt).toBeUndefined()
        expect(noTimestampsProperties.updatedAt).toBeUndefined()

        const post = await generateFieldsProjectionSchema(
          'Post',
          config.lists.Post,
          config,
          null,
          context,
        )
        const postProperties = (post as { properties: Record<string, unknown> }).properties
        expect(postProperties.createdAt).toBeDefined()
        expect(postProperties.updatedAt).toBeDefined()

        await expect(
          resolveFieldsProjection(
            { createdAt: true },
            'NoTimestamps',
            config.lists.NoTimestamps,
            config,
            null,
            context,
          ),
        ).rejects.toThrow(McpProjectionRefusedError)

        await expect(
          resolveFieldsProjection(
            { label: true, updatedAt: true },
            'NoTimestamps',
            config.lists.NoTimestamps,
            config,
            null,
            context,
          ),
        ).rejects.toThrow(McpProjectionRefusedError)

        await expect(
          resolveFieldsProjection(
            { title: true, createdAt: true },
            'Post',
            config.lists.Post,
            config,
            null,
            context,
          ),
        ).resolves.toBeDefined()
      },
      BOOT,
    )

    test(
      'the same holds with no session at all, which the transport never lets past its 401',
      async () => {
        const config = schemaConfig()
        const context = await contextFor(config)()

        const projection = await generateFieldsProjectionSchema(
          'Memo',
          config.lists.Memo,
          config,
          null,
          context,
        )
        const properties = (projection as { properties: Record<string, unknown> }).properties
        expect(properties.title).toBeDefined()
        expect(properties.adminOnly).toBeUndefined()

        const brittle = await generateFieldsProjectionSchema(
          'Brittle',
          config.lists.Brittle,
          config,
          null,
          context,
        )
        expect(
          (brittle as { properties: Record<string, unknown> }).properties.brittle,
        ).toBeUndefined()

        const data = await generateFieldSchemas('Brittle', config, 'update', null, context)
        expect(data.properties.title).toBeDefined()
        expect(data.properties.brittle).toBeUndefined()
      },
      BOOT,
    )

    test(
      'the vocabulary is recomputed per session rather than cached across them',
      async () => {
        const first = await fieldsSchemaFor(author, 'list_memo_query')
        const second = await fieldsSchemaFor(admin, 'list_memo_query')
        const third = await fieldsSchemaFor(author, 'list_memo_query')

        expect(first.adminOnly).toBeUndefined()
        expect(second.adminOnly).toBeDefined()
        expect(third.adminOnly).toBeUndefined()
      },
      BOOT,
    )
  })

  describe('generated write tools are opt-in per list', () => {
    const WRITE_TOOL = /^list_[a-zA-Z0-9]+_(create|update|delete)$/

    async function rawRpc(
      config: OpenSaasConfig,
      method: string,
      params?: unknown,
      getSession: McpSessionProvider = session,
    ): Promise<Record<string, unknown>> {
      const handlers = createMcpHandlers({ config, getSession, getContext: contextFor(config) })
      const response = await handlers.POST(
        new Request('http://localhost/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        }),
      )
      return JSON.parse(await response.text())
    }

    async function toolNames(config: OpenSaasConfig, getSession?: McpSessionProvider) {
      const body = await rawRpc(config, 'tools/list', undefined, getSession)
      return (body.result as { tools: ToolList }).tools.map((tool) => tool.name)
    }

    const call = (config: OpenSaasConfig, name: string, args: Record<string, unknown>) =>
      rawRpc(config, 'tools/call', { name, arguments: args })

    test(
      'with no list opting in, no write tool is listed and the query tools still are',
      async () => {
        const names = await toolNames(schemaConfig())

        expect(names.filter((name) => WRITE_TOOL.test(name))).toEqual([])
        expect(names).toEqual(
          expect.arrayContaining(['list_post_query', 'list_user_query', 'list_comment_query']),
        )
      },
      BOOT,
    )

    test(
      'with no list opting in, every write tool answers as an unknown tool and writes nothing',
      async () => {
        const config = schemaConfig()
        const context = await contextFor(config)()
        const seeded = await context.db.Post.create({ data: { title: 'seed' } })
        if (seeded === null) throw new Error('seed denied')
        const id = String(seeded.id)

        const attempts: Array<[string, Record<string, unknown>]> = [
          ['list_post_create', { data: { title: 'agent' } }],
          ['list_post_update', { where: { id }, data: { title: 'agent' } }],
          ['list_post_delete', { where: { id } }],
        ]
        for (const [name, args] of attempts) {
          const body = await call(config, name, args)
          expect(body.result).toBeUndefined()
          expect((body.error as { message: string }).message).toBe(`Unknown tool: ${name}`)
        }

        expect(await context.db.Post.all()).toMatchObject([{ id: seeded.id, title: 'seed' }])
      },
      BOOT,
    )

    test(
      'opting in to one operation on one list enables that tool alone',
      async () => {
        const config = schemaConfig()
        config.lists.Post.mcp = { tools: { update: true } }

        const names = await toolNames(config)
        expect(names.filter((name) => WRITE_TOOL.test(name))).toEqual(['list_post_update'])

        const context = await contextFor(config)()
        const seeded = await context.db.Post.create({ data: { title: 'seed' } })
        if (seeded === null) throw new Error('seed denied')

        const updated = await call(config, 'list_post_update', {
          where: { id: seeded.id },
          data: { title: 'renamed' },
        })
        expect((updated.result as { isError?: boolean }).isError).toBeUndefined()
        expect(await context.db.Post.all()).toMatchObject([{ title: 'renamed' }])

        for (const name of ['list_post_create', 'list_post_delete', 'list_user_update']) {
          const body = await call(config, name, { where: { id: seeded.id }, data: {} })
          expect((body.error as { message: string }).message).toBe(`Unknown tool: ${name}`)
        }
      },
      BOOT,
    )

    test(
      "an enabled write tool still runs the list's access and hooks",
      async () => {
        const config = schemaConfig()
        config.lists.Post.mcp = { tools: { create: true, delete: true } }
        config.lists.Post.access = {
          operation: { query: () => true, create: () => true, delete: () => false },
        }
        config.lists.Post.hooks = {
          resolveInput: async ({ resolvedData }) => ({ ...resolvedData, content: 'from the hook' }),
        }

        const created = await call(config, 'list_post_create', { data: { title: 'agent' } })
        expect((created.result as { isError?: boolean }).isError).toBeUndefined()
        const context = await contextFor(config)()
        const rows = await context.db.Post.all()
        expect(rows).toMatchObject([{ title: 'agent', content: 'from the hook' }])

        const deleted = await call(config, 'list_post_delete', { where: { id: rows[0].id } })
        expect((deleted.result as { isError?: boolean }).isError).toBe(true)
        expect(await context.db.Post.all()).toHaveLength(1)
      },
      BOOT,
    )

    test(
      'an enabled write tool still needs the write scope',
      async () => {
        const config = schemaConfig()
        config.mcp = { enabled: true, scopes: { read: 'read', write: 'write' } }
        config.lists.Post.mcp = { tools: { create: true } }
        const readOnly: McpSessionProvider = async () => ({
          userId: 'user-123',
          clientId: 'client-1',
          scopes: ['read'],
        })

        expect(await toolNames(config)).toContain('list_post_create')
        expect(await toolNames(config, readOnly)).not.toContain('list_post_create')
      },
      BOOT,
    )

    test(
      'the app-wide read default still governs the query tools',
      async () => {
        const config = schemaConfig()
        config.mcp = { enabled: true, defaultTools: { read: false } }
        config.lists.Post.mcp = { tools: { read: true } }

        const names = await toolNames(config)
        expect(names).toContain('list_post_query')
        expect(names).not.toContain('list_user_query')
      },
      BOOT,
    )

    test(
      'a custom tool on a list with no write opt-in is listed and runs',
      async () => {
        const config = schemaConfig()
        config.lists.Post.mcp = {
          customTools: [
            {
              name: 'echo',
              description: 'Echo',
              inputSchema: z.object({ word: z.string() }),
              handler: async ({ input }: { input: { word: string } }) => ({ echoed: input.word }),
            },
          ],
        }

        expect(await toolNames(config)).toContain('echo')
        const body = await call(config, 'echo', { word: 'hi' })
        const text = (body.result as { content: Array<{ text: string }> }).content[0].text
        expect(JSON.parse(text)).toEqual({ echoed: 'hi' })
      },
      BOOT,
    )

    test.each(['create', 'update', 'delete'] as const)(
      'mcp.defaultTools.%s is refused, even set to false, naming the per-list key',
      (key) => {
        const refused: Record<typeof key, McpDefaultToolsConfig> = {
          create: {
            read: true,
            // @ts-expect-error -- a removed key
            create: false,
          },
          update: {
            read: true,
            // @ts-expect-error -- a removed key
            update: false,
          },
          delete: {
            read: true,
            // @ts-expect-error -- a removed key
            delete: false,
          },
        }
        const config = schemaConfig()
        config.mcp = { enabled: true, defaultTools: refused[key] }
        expect(() =>
          createMcpHandlers({ config, getSession: session, getContext: contextFor(config) }),
        ).toThrow(`mcp.tools.${key}: true`)
      },
    )
  })

  describe('the MCP opt-outs tools/call enforces', () => {
    const errorMessage = (body: Record<string, unknown> | null) =>
      (body?.error as { message: string } | undefined)?.message

    function withOverrides(): OpenSaasConfig {
      const base = schemaConfig()
      return {
        ...base,
        lists: {
          ...base.lists,
          User: {
            ...base.lists.User,
            access: { operation: { query: () => true, update: () => true, delete: () => true } },
            mcp: { tools: { update: false, delete: false } },
          },
          Draft: {
            ...base.lists.Draft,
            mcp: {
              enabled: false,
              customTools: [
                {
                  name: 'draftTool',
                  description: 'd',
                  inputSchema: z.object({}),
                  handler: async () => ({ ran: true }),
                },
              ],
            },
          },
          Secret: {
            ...base.lists.Secret,
            mcp: {
              customTools: [
                {
                  name: 'secretTool',
                  description: 's',
                  inputSchema: z.object({}),
                  handler: async () => ({ ran: true }),
                },
              ],
            },
          },
        },
      }
    }

    test(
      'a password() field is refused in where and orderBy as an unknown field is',
      async () => {
        const base = schemaConfig()
        const config: OpenSaasConfig = {
          ...base,
          lists: {
            ...base.lists,
            User: {
              ...base.lists.User,
              fields: { ...base.lists.User.fields, secret: password() },
            },
          },
        }
        const toolText = (body: Record<string, unknown> | null) => {
          const result = body?.result as {
            isError?: boolean
            content: Array<{ text: string }>
          }
          expect(result.isError).toBe(true)
          return result.content[0].text
        }
        const unknown = await callTool(
          'list_user_query',
          { where: { nope: { contains: '$' } } },
          config,
        )
        const expected = toolText(unknown.body).replace('nope', 'secret')
        for (const args of [
          { where: { secret: { contains: '$2' } } },
          { orderBy: { secret: 'asc' } },
        ]) {
          const { body } = await callTool('list_user_query', args, config)
          expect(toolText(body)).toBe(expected)
        }
      },
      BOOT,
    )

    describe('a refused where entry says what would work', () => {
      const refusal = async (listTool: string, where: Record<string, unknown>) => {
        const { body } = await callTool(listTool, { where }, schemaConfig())
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(result.isError).toBe(true)
        return result.content[0].text
      }

      test(
        'a bare nested predicate on an owning relation names the key and both spellings',
        async () => {
          const text = await refusal('list_post_query', { author: { id: { equals: 'x' } } })
          expect(text).toContain('"id"')
          expect(text).not.toContain('mixes')
          expect(text).toContain('{ author: { some: { … } } }')
          expect(text).toContain('{ authorId: { equals: … } }')
        },
        BOOT,
      )

      test(
        'a bare nested predicate on a to-many relation gives only the quantifier form',
        async () => {
          const text = await refusal('list_post_query', { comments: { id: { equals: 'x' } } })
          expect(text).toContain('"id"')
          expect(text).toContain('{ comments: { some: { … } } }')
          expect(text).not.toContain('Id: { equals')
        },
        BOOT,
      )

      test(
        'a malformed entry on a foreign-key column suggests equals, not a quantifier',
        async () => {
          const text = await refusal('list_post_query', { authorId: { id: { equals: 'x' } } })
          expect(text).toContain('{ authorId: { equals: … } }')
          expect(text).not.toContain('{ authorId: { some')
        },
        BOOT,
      )

      test(
        'a typo on a scalar names the key and does not mention relations',
        async () => {
          const text = await refusal('list_post_query', { title: { equal: 'x' } })
          expect(text).toContain('"equal"')
          expect(text).not.toContain('is a relation')
        },
        BOOT,
      )

      test(
        'an unknown key beside a known operator is named',
        async () => {
          const text = await refusal('list_post_query', { title: { equals: 'x', bogus: 1 } })
          expect(text).toContain('"bogus"')
          expect(text).not.toContain('is a relation')
        },
        BOOT,
      )

      test(
        'a refusal inside a quantifier is worked out against the nested list',
        async () => {
          const text = await refusal('list_post_query', {
            comments: { some: { post: { id: { equals: 'x' } } } },
          })
          expect(text).toContain('{ post: { some: { … } } }')
          expect(text).toContain('{ postId: { equals: … } }')
        },
        BOOT,
      )

      test(
        'the advertised where description shows a relation quantifier example',
        async () => {
          const tools = await listTools()
          const query = tools.find((tool) => tool.name === 'list_post_query')
          const properties = query?.inputSchema.properties as { where: { description: string } }
          expect(properties.where.description).toContain('"some"')
        },
        BOOT,
      )
    })

    test(
      'a where nested past the relation depth cap is refused',
      async () => {
        let where: Record<string, unknown> = { id: { equals: 'x' } }
        for (let level = 0; level < 6; level++) where = { posts: { some: where } }
        const { body } = await callTool('list_user_query', { where }, schemaConfig())
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('levels deep')
      },
      BOOT,
    )

    test(
      'a throwing query rule on a list the where never names does not fail the where',
      async () => {
        const base = schemaConfig()
        const config: OpenSaasConfig = {
          ...base,
          lists: {
            ...base.lists,
            Comment: {
              ...base.lists.Comment,
              access: {
                operation: {
                  query: () => {
                    throw new Error('boom')
                  },
                },
              },
            },
          },
        }
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const { body } = await callTool(
          'list_user_query',
          { where: { name: { equals: 'x' } } },
          config,
        )
        const result = body?.result as { isError?: boolean }
        expect(result.isError).not.toBe(true)
      },
      BOOT,
    )

    test(
      'a __proto__ key in where is refused as an unknown field',
      async () => {
        const { body } = await callTool(
          'list_user_query',
          { where: JSON.parse('{"__proto__":{"equals":1}}') },
          schemaConfig(),
        )
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('__proto__')
      },
      BOOT,
    )

    test(
      'an oversized in list is refused with the named cap',
      async () => {
        const ids = Array.from({ length: 10_001 }, (_, i) => `id${i}`)
        const { body } = await callTool(
          'list_user_query',
          { where: { name: { in: ids } } },
          schemaConfig(),
        )
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('in/notIn')
      },
      BOOT,
    )

    test(
      'an operation switched off is refused as an unknown tool',
      async () => {
        const config = withOverrides()
        for (const op of ['update', 'delete']) {
          const { body } = await callTool(
            `list_user_${op}`,
            { where: { id: 'x' }, data: {} },
            config,
          )
          expect(errorMessage(body)).toBe(`Unknown tool: list_user_${op}`)
        }
      },
      BOOT,
    )

    test(
      'every operation on an MCP-disabled list is refused',
      async () => {
        const config = withOverrides()
        const { body } = await callTool('list_draft_query', {}, config)
        expect(errorMessage(body)).toBe('Unknown tool: list_draft_query')
      },
      BOOT,
    )

    test(
      'an unknown list is refused byte-identically to an unreachable one',
      async () => {
        const config = withOverrides()
        for (const op of ['query', 'create', 'update', 'delete']) {
          const args = { where: { id: 'x' }, data: {} }
          const unreachable = await callTool(`list_draft_${op}`, args, config)
          const unknown = await callTool(`list_nope_${op}`, args, config)
          expect(unknown.body).toEqual({
            ...(unreachable.body as Record<string, unknown>),
            error: {
              ...(unreachable.body?.error as Record<string, unknown>),
              message: `Unknown tool: list_nope_${op}`,
            },
          })
          expect(unknown.status).toBe(unreachable.status)
        }
      },
      BOOT,
    )

    test(
      'a custom tool on a disabled or query-denied list is refused',
      async () => {
        const config = withOverrides()
        for (const name of ['draftTool', 'secretTool']) {
          const { body } = await callTool(name, {}, config)
          expect(errorMessage(body)).toBe(`Unknown tool: ${name}`)
        }
      },
      BOOT,
    )
  })

  describe('opt-in OAuth scopes', () => {
    const readOnly: McpSessionProvider = async () => ({
      userId: 'user-123',
      clientId: 'client-1',
      scopes: ['mcp:read'],
    })
    const resultText = (body: Record<string, unknown> | null) =>
      (body?.result as { content: { text: string }[]; isError?: boolean }).content[0].text

    function scoped(
      scopes: { read?: string; write?: string },
      listScopes?: { write?: string },
      tool?: McpCustomTool,
    ): OpenSaasConfig {
      const base = schemaConfig()
      return {
        ...base,
        mcp: { ...base.mcp, enabled: true, scopes },
        lists: {
          ...base.lists,
          User: {
            ...base.lists.User,
            access: { operation: { query: () => true, create: () => true } },
            mcp: { scopes: listScopes, customTools: tool ? [tool] : undefined },
          },
        },
      }
    }

    const names = async (config: OpenSaasConfig, provider: McpSessionProvider) => {
      const { body } = await rpc('tools/list', undefined, config, provider)
      return (body?.result as { tools: ToolList }).tools.map((t) => t.name)
    }

    test(
      'a read-only token queries, is refused writes naming the scope, and does not see write tools',
      async () => {
        const config = scoped({ read: 'mcp:read', write: 'mcp:write' })
        const query = await rpc(
          'tools/call',
          { name: 'list_user_query', arguments: {} },
          config,
          readOnly,
        )
        expect((query.body?.result as { isError?: boolean }).isError).toBeUndefined()

        const create = await rpc(
          'tools/call',
          { name: 'list_user_create', arguments: { data: {} } },
          config,
          readOnly,
        )
        expect((create.body?.result as { isError?: boolean }).isError).toBe(true)
        expect(resultText(create.body)).toContain('mcp:write')

        const listed = await names(config, readOnly)
        expect(listed).toContain('list_user_query')
        expect(listed).not.toContain('list_user_create')
        expect(listed).not.toContain('list_user_delete')
      },
      BOOT,
    )

    test(
      'a write returns only the id to a token without the list read scope',
      async () => {
        const config = scoped({ read: 'mcp:read', write: 'mcp:write' })
        const call = async (scopes: string[]) => {
          const { body } = await rpc(
            'tools/call',
            { name: 'list_user_create', arguments: { data: {} } },
            config,
            async () => ({ userId: 'user-123', clientId: 'client-1', scopes }),
          )
          return JSON.parse(resultText(body)) as Record<string, unknown>
        }
        const writeOnly = await call(['mcp:write'])
        expect(writeOnly).toHaveProperty('id')
        expect(writeOnly).not.toHaveProperty('item')
        const both = await call(['mcp:write', 'mcp:read'])
        expect(both).toHaveProperty('item')
      },
      BOOT,
    )

    test(
      'a write returns only the id when the list has no query tool',
      async () => {
        const { body } = await rpc('tools/call', {
          name: 'list_unread_create',
          arguments: { data: { code: 'hidden' } },
        })
        const answer = JSON.parse(resultText(body)) as Record<string, unknown>
        expect(answer).toHaveProperty('id')
        expect(answer).not.toHaveProperty('item')
      },
      BOOT,
    )

    describe('across a relation', () => {
      const base = schemaConfig()
      const config: OpenSaasConfig = {
        ...base,
        mcp: { ...base.mcp, enabled: true, scopes: { read: 'r:base', write: 'w:base' } },
        lists: {
          ...base.lists,
          User: { ...base.lists.User, mcp: { scopes: { read: 'u:read', write: 'u:write' } } },
        },
      }
      const holding =
        (...scopes: string[]): McpSessionProvider =>
        async () => ({
          userId: 'user-123',
          clientId: 'client-1',
          scopes: ['r:base', 'w:base', ...scopes],
        })
      type Schema = { properties?: Record<string, unknown> }
      const schemas = async (provider: McpSessionProvider, tool: string) => {
        const { body } = await rpc('tools/list', undefined, config, provider)
        const found = (
          body?.result as { tools: { name: string; inputSchema: Schema }[] }
        ).tools.find((t) => t.name === tool)
        return found?.inputSchema.properties ?? {}
      }
      const isError = (body: Record<string, unknown> | null) =>
        (body?.result as { isError?: boolean }).isError === true
      const query = (args: Record<string, unknown>, provider: McpSessionProvider) =>
        rpc('tools/call', { name: 'list_post_query', arguments: args }, config, provider)

      test(
        'a relation to a list whose read scope is missing is not advertised, and is refused by name',
        async () => {
          const without = holding()
          const fieldsWithout = (await schemas(without, 'list_post_query')).fields as Schema
          expect(fieldsWithout.properties).not.toHaveProperty('author')
          expect(
            isError(
              (await query({ fields: { author: { fields: { name: true } } } }, without)).body,
            ),
          ).toBe(true)

          const withRead = holding('u:read')
          const fieldsWith = (await schemas(withRead, 'list_post_query')).fields as Schema
          expect(fieldsWith.properties).toHaveProperty('author')
          expect(
            isError(
              (await query({ fields: { author: { fields: { name: true } } } }, withRead)).body,
            ),
          ).toBe(false)
        },
        BOOT,
      )

      test(
        'where and orderBy through a relation need the target read scope',
        async () => {
          const where = { author: { some: { name: { equals: 'x' } } } }
          expect(isError((await query({ where }, holding())).body)).toBe(true)
          expect(isError((await query({ where }, holding('u:read'))).body)).toBe(false)
          expect(isError((await query({ where }, holding('u:write'))).body)).toBe(true)
        },
        BOOT,
      )

      test(
        'connect needs the target write scope, independently of its read scope',
        async () => {
          const create = (provider: McpSessionProvider) =>
            schemas(provider, 'list_post_create').then((data) => data.data as Schema)
          expect((await create(holding())).properties).not.toHaveProperty('author')
          expect((await create(holding('u:read'))).properties).not.toHaveProperty('author')
          expect((await create(holding('u:write'))).properties).toHaveProperty('author')

          const refused = await rpc(
            'tools/call',
            {
              name: 'list_post_create',
              arguments: { data: { title: 't', author: { connect: { id: 'x' } } } },
            },
            config,
            holding('u:read'),
          )
          expect(isError(refused.body)).toBe(true)
        },
        BOOT,
      )
    })

    test(
      'a list override takes precedence over the config-level scope',
      async () => {
        const config = scoped({ write: 'mcp:write' }, { write: 'user:write' })
        const holder: McpSessionProvider = async () => ({
          userId: 'user-123',
          clientId: 'client-1',
          scopes: ['user:write'],
        })
        expect(await names(config, holder)).toContain('list_user_create')
        expect(await names(config, readOnly)).not.toContain('list_user_create')
      },
      BOOT,
    )

    test(
      'a custom tool with scopes is refused without them and runs with them',
      async () => {
        const tool: McpCustomTool = {
          name: 'runReport',
          description: 'r',
          inputSchema: z.object({}),
          scopes: ['reports:run'],
          handler: async () => ({ ran: true }),
        }
        const config = scoped({}, undefined, tool)
        const refused = await rpc(
          'tools/call',
          { name: 'runReport', arguments: {} },
          config,
          readOnly,
        )
        expect(resultText(refused.body)).toContain('reports:run')

        const holder: McpSessionProvider = async () => ({
          userId: 'user-123',
          clientId: 'client-1',
          scopes: ['reports:run'],
        })
        const ran = await rpc('tools/call', { name: 'runReport', arguments: {} }, config, holder)
        expect(resultText(ran.body)).toContain('ran')
        expect(await names(config, readOnly)).not.toContain('runReport')
      },
      BOOT,
    )
  })

  describe('custom tool default scope', () => {
    const asScopes =
      (scopes: string[]): McpSessionProvider =>
      async () => ({ userId: 'user-123', clientId: 'client-1', scopes })
    const tool = (scopes?: string[]): McpCustomTool => ({
      name: 'doThing',
      description: 'd',
      inputSchema: z.object({}),
      ...(scopes ? { scopes } : {}),
      handler: async () => ({ ran: true }),
    })
    const build = (mcpScopes: { read?: string; write?: string } | undefined, t: McpCustomTool) => {
      const base = schemaConfig()
      return {
        ...base,
        mcp: { ...base.mcp, enabled: true, scopes: mcpScopes },
        lists: {
          ...base.lists,
          User: {
            ...base.lists.User,
            access: { operation: { query: () => true, create: () => true } },
            mcp: { customTools: [t] },
          },
        },
      } satisfies OpenSaasConfig
    }
    const listed = async (config: OpenSaasConfig, provider: McpSessionProvider) => {
      const { body } = await rpc('tools/list', undefined, config, provider)
      return (body?.result as { tools: ToolList }).tools.map((x) => x.name)
    }
    const call = (config: OpenSaasConfig, provider: McpSessionProvider) =>
      rpc('tools/call', { name: 'doThing', arguments: {} }, config, provider)
    const text = (body: Record<string, unknown> | null) =>
      (body?.result as { content: { text: string }[] }).content[0].text
    const scopes = { read: 'mcp:read', write: 'mcp:write' }

    test(
      'a tool omitting scopes requires the write scope',
      async () => {
        const config = build(scopes, tool())
        const readOnly = asScopes(['mcp:read'])
        expect(await listed(config, readOnly)).not.toContain('doThing')
        const refused = await call(config, readOnly)
        expect(text(refused.body)).toContain('requires the OAuth scope(s): mcp:write')

        const writer = asScopes(['mcp:write'])
        expect(await listed(config, writer)).toContain('doThing')
        expect(text((await call(config, writer)).body)).toContain('ran')
      },
      BOOT,
    )

    test(
      'an explicit empty scopes list stays open to a read-only token',
      async () => {
        const config = build(scopes, tool([]))
        const readOnly = asScopes(['mcp:read'])
        expect(await listed(config, readOnly)).toContain('doThing')
        expect(text((await call(config, readOnly)).body)).toContain('ran')
      },
      BOOT,
    )

    test(
      'with mcp.scopes unset nothing is enforced',
      async () => {
        const config = build(undefined, tool())
        const none = asScopes([])
        expect(await listed(config, none)).toContain('doThing')
        expect(text((await call(config, none)).body)).toContain('ran')
      },
      BOOT,
    )
  })

  describe('a throwing query rule on tools/call', () => {
    function throwing(): OpenSaasConfig {
      const base = schemaConfig()
      return {
        ...base,
        lists: {
          ...base.lists,
          Secret: {
            ...base.lists.Secret,
            access: {
              operation: {
                query: () => {
                  throw new Error('boom internal detail')
                },
              },
            },
            mcp: {
              customTools: [
                {
                  name: 'boomTool',
                  description: 'b',
                  inputSchema: z.object({}),
                  handler: async () => ({ ran: true }),
                },
              ],
            },
          },
        },
      }
    }

    test(
      'leaves the list unadvertised: both tools answer as unknown, leaking nothing',
      async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        for (const name of ['list_secret_query', 'boomTool']) {
          const { body } = await callTool(name, {}, throwing())
          expect(JSON.stringify(body)).not.toContain('boom internal detail')
          expect((body?.error as { message: string } | undefined)?.message).toBe(
            `Unknown tool: ${name}`,
          )
        }
        vi.restoreAllMocks()
      },
      BOOT,
    )
  })

  describe('JSON-RPC envelope edges', () => {
    test(
      'a non-string tool name is -32602, not a 500',
      async () => {
        const { status, body } = await rpc('tools/call', { name: 5 })
        expect(status).toBe(400)
        expect(body?.error).toMatchObject({ code: -32602 })
      },
      BOOT,
    )

    test(
      'ping answers an empty result',
      async () => {
        const { status, body } = await rpc('ping', {})
        expect(status).toBe(200)
        expect(body?.result).toEqual({})
      },
      BOOT,
    )
  })

  describe('errors outside the CRUD tools', () => {
    function withTool(handler: () => Promise<unknown>): OpenSaasConfig {
      const base = schemaConfig()
      return {
        ...base,
        lists: {
          ...base.lists,
          User: {
            ...base.lists.User,
            mcp: {
              customTools: [{ name: 'ct', description: 'c', inputSchema: z.object({}), handler }],
            },
          },
        },
      }
    }

    test(
      'a custom tool error is redacted, and an McpToolError passes through',
      async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const leaked = await callTool(
          'ct',
          {},
          withTool(async () => {
            throw new Error('INTERNAL salary=90000')
          }),
        )
        expect(JSON.stringify(leaked.body)).not.toContain('salary=90000')
        expect(leaked.body?.result).toMatchObject({ isError: true })

        const safe = await callTool(
          'ct',
          {},
          withTool(async () => {
            throw new McpToolError('Try a smaller range')
          }),
        )
        expect(JSON.stringify(safe.body)).toContain('Try a smaller range')
        vi.restoreAllMocks()
      },
      BOOT,
    )

    test(
      'a bigint in a custom tool result is sent as its decimal text',
      async () => {
        const { body } = await callTool(
          'ct',
          {},
          withTool(async () => ({ total: 9007199254740993n })),
        )
        const result = body?.result as { content: Array<{ text: string }> }
        expect(JSON.parse(result.content[0].text)).toEqual({ total: '9007199254740993' })
      },
      BOOT,
    )

    test(
      'non-object data is refused with an MCP-specific message',
      async () => {
        const { body } = await callTool('list_user_create', { data: 'x' }, schemaConfig())
        const text = JSON.stringify(body)
        expect(text).toContain('must be an object')
        expect(text).not.toContain('sudo')
      },
      BOOT,
    )
  })

  describe('arguments a generated tool does not declare', () => {
    async function seedPost(): Promise<string> {
      const context = await contextFor(schemaConfig())()
      const created = await context.db.Post.create({ data: { title: 'seed' } })
      return String(created?.id)
    }

    const refusalOf = (body: Record<string, unknown> | null): string | undefined => {
      const result = body?.result as { isError?: boolean; content: { text: string }[] }
      return result.isError === true ? result.content[0]?.text : undefined
    }

    async function acceptedBy(tool: string, args: Record<string, unknown>) {
      const { body } = await callTool(tool, args)
      return /\(allowed: (.*)\)/
        .exec(refusalOf(body) ?? '')?.[1]
        ?.split(', ')
        .sort()
    }

    test.each(['list_post_query', 'list_settings_query'])(
      '%s refuses one, naming it and the arguments it takes',
      async (tool) => {
        const { body } = await callTool(tool, { limit: 1 })

        expect(refusalOf(body)).toContain(
          `"${tool}" does not accept "limit" (allowed: where, take, skip, orderBy, fields).`,
        )
      },
      BOOT,
    )

    test(
      'every unknown argument is named at once',
      async () => {
        const { body } = await callTool('list_post_query', { limit: 1, take: 1, filter: {} })

        expect(refusalOf(body)).toContain('does not accept "limit", "filter"')
      },
      BOOT,
    )

    test(
      'a write that carries one changes nothing',
      async () => {
        const id = await seedPost()

        const created = await callTool('list_post_create', { data: { title: 'new' }, dryRun: true })
        const updated = await callTool('list_post_update', {
          where: { id },
          data: { title: 'renamed' },
          dryRun: true,
        })
        const deleted = await callTool('list_post_delete', { where: { id }, dryRun: true })

        expect(refusalOf(created.body)).toContain(
          '"list_post_create" does not accept "dryRun" (allowed: data).',
        )
        expect(refusalOf(updated.body)).toContain(
          '"list_post_update" does not accept "dryRun" (allowed: where, data).',
        )
        expect(refusalOf(deleted.body)).toContain(
          '"list_post_delete" does not accept "dryRun" (allowed: where).',
        )
        const context = await contextFor(schemaConfig())()
        expect(await context.db.Post.all()).toMatchObject([{ title: 'seed' }])
      },
      BOOT,
    )

    test(
      'an update or delete with a condition beside the id changes nothing',
      async () => {
        const id = await seedPost()
        const where = { id, title: { equals: 'something else' } }

        const updated = await callTool('list_post_update', { where, data: { title: 'renamed' } })
        const deleted = await callTool('list_post_delete', { where })

        expect(refusalOf(updated.body)).toContain(
          '"list_post_update.where" does not accept "title" (allowed: id).',
        )
        expect(refusalOf(deleted.body)).toContain(
          '"list_post_delete.where" does not accept "title" (allowed: id).',
        )
        const context = await contextFor(schemaConfig())()
        expect(await context.db.Post.all()).toMatchObject([{ title: 'seed' }])
      },
      BOOT,
    )

    test.each(['query', 'create', 'update', 'delete'])(
      'the %s tool accepts exactly the arguments it advertises',
      async (operation) => {
        const name = `list_post_${operation}`
        const { properties } = z
          .object({ properties: z.record(z.string(), z.unknown()) })
          .parse((await listTools()).find((tool) => tool.name === name)?.inputSchema)

        expect(await acceptedBy(name, { undeclared: 1 })).toEqual(Object.keys(properties).sort())
      },
      BOOT,
    )

    test.each(['update', 'delete'])(
      'the %s tool accepts exactly the where keys it advertises',
      async (operation) => {
        const name = `list_post_${operation}`
        const { properties } = z
          .object({
            properties: z.object({
              where: z.object({ properties: z.record(z.string(), z.unknown()) }),
            }),
          })
          .parse((await listTools()).find((tool) => tool.name === name)?.inputSchema)

        expect(await acceptedBy(name, { where: { undeclared: 1 } })).toEqual(
          Object.keys(properties.where.properties).sort(),
        )
      },
      BOOT,
    )

    test(
      'the advertised schemas say so',
      async () => {
        const tools = (await listTools()).filter((tool) => tool.name.startsWith('list_post_'))

        expect(tools).toHaveLength(4)
        for (const tool of tools) {
          expect(tool.inputSchema).toMatchObject({ additionalProperties: false })
        }
        for (const name of ['list_post_update', 'list_post_delete']) {
          expect(tools.find((tool) => tool.name === name)?.inputSchema).toMatchObject({
            properties: { where: { additionalProperties: false } },
          })
        }
      },
      BOOT,
    )
  })

  describe('the writes tools/call dispatches', () => {
    async function seedPost(): Promise<string> {
      const context = await contextFor(schemaConfig())()
      const created = await context.db.Post.create({ data: { title: 'seed' } })
      return String(created?.id)
    }

    test(
      'create returns the row it wrote',
      async () => {
        const { body } = await callTool('list_post_create', { data: { title: 'from mcp' } })
        const payload = JSON.parse(
          ((body?.result as { content: Array<{ text: string }> }).content[0] as { text: string })
            .text,
        )

        expect(payload).toMatchObject({ success: true, item: { title: 'from mcp' } })

        const context = await contextFor(schemaConfig())()
        expect(await context.db.Post.all()).toMatchObject([{ title: 'from mcp' }])
      },
      BOOT,
    )

    test(
      'update and delete round-trip the same row',
      async () => {
        const id = await seedPost()

        await callTool('list_post_update', { where: { id }, data: { title: 'renamed' } })
        const context = await contextFor(schemaConfig())()
        expect(await context.db.Post.all()).toMatchObject([{ title: 'renamed' }])

        await callTool('list_post_delete', { where: { id } })
        expect(await context.db.Post.all()).toEqual([])
      },
      BOOT,
    )

    test(
      'a denied create comes back as an error result, not a null success',
      async () => {
        const denied = schemaConfig()
        denied.lists.Post.access = { operation: { query: () => true, create: () => false } }

        const { body } = await callTool('list_post_create', { data: { title: 'x' } }, denied)
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }

        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('Access denied')
      },
      BOOT,
    )

    test(
      'an unknown tool name, and a call with no name, are both errors',
      async () => {
        expect((await callTool('list_post_nope', {})).body?.error).toBeDefined()
        expect((await rpc('tools/call', { arguments: {} })).body?.error).toBeDefined()
      },
      BOOT,
    )

    test(
      'a custom tool runs, and its own refusals come back as tool results',
      async () => {
        const config = schemaConfig()
        config.lists.Post.mcp = {
          customTools: [
            {
              name: 'echo',
              description: 'Echo',
              inputSchema: z.object({ word: z.string() }),
              handler: async ({ input }: { input: { word: string } }) => ({ echoed: input.word }),
            },
            {
              name: 'boom',
              description: 'Throws',
              inputSchema: z.object({}),
              handler: async () => {
                throw new Error('handler exploded')
              },
            },
          ],
        }

        const ok = await callTool('echo', { word: 'hi' }, config)
        expect(
          JSON.parse((ok.body?.result as { content: Array<{ text: string }> }).content[0].text),
        ).toMatchObject({ echoed: 'hi' })

        const badInput = await callTool('echo', { word: 7 }, config)
        expect((badInput.body?.result as { isError?: boolean }).isError).toBe(true)

        const threw = await callTool('boom', {}, config)
        expect((threw.body?.result as { isError?: boolean }).isError).toBe(true)
      },
      BOOT,
    )

    test(
      "an integer-keyed list's update tool takes an integer id, and 404s a malformed one",
      async () => {
        const config = schemaConfig()
        const context = await contextFor(config)()
        const created = await context.db.Counter.create({ data: { label: 'seed' } })

        const ok = await callTool(
          'list_counter_update',
          { where: { id: String(created?.id) }, data: { label: 'renamed' } },
          config,
        )
        expect((ok.body?.result as { isError?: boolean }).isError).toBeUndefined()
        expect(await context.db.Counter.all()).toMatchObject([{ label: 'renamed' }])

        const malformed = await callTool(
          'list_counter_update',
          { where: { id: 'not-a-number' }, data: { label: 'nope' } },
          config,
        )
        const result = malformed.body?.result as {
          isError?: boolean
          content: Array<{ text: string }>
        }
        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('record not found')
        expect(await context.db.Counter.all()).toMatchObject([{ label: 'renamed' }])
      },
      BOOT,
    )

    test(
      "the update and delete tools advertise the id at its own list's type",
      async () => {
        const tools = await listTools()
        const idOf = (name: string) => {
          const where = (
            tools.find((tool) => tool.name === name)?.inputSchema.properties as {
              where: { properties: { id: { type: string } } }
            }
          ).where
          return where.properties.id.type
        }

        expect(idOf('list_post_update')).toBe('string')
        expect(idOf('list_counter_update')).toBe('integer')
        expect(idOf('list_counter_delete')).toBe('integer')
      },
      BOOT,
    )

    test(
      "connect.id is advertised at the related list's own id type",
      async () => {
        const tools = await listTools()
        const connectIdOf = (toolName: string, fieldName: string) => {
          const data = (
            tools.find((tool) => tool.name === toolName)?.inputSchema.properties as {
              data: {
                properties: Record<
                  string,
                  { properties: { connect: { properties: { id: { type: string } } } } }
                >
              }
            }
          ).data
          return data.properties[fieldName].properties.connect.properties.id.type
        }

        expect(connectIdOf('list_comment_create', 'post')).toBe('string')
        expect(connectIdOf('list_tally_create', 'counter')).toBe('integer')
      },
      BOOT,
    )

    test(
      "a connect.id naming the related list's own integer id type is accepted, and a malformed one is refused",
      async () => {
        const context = await contextFor(schemaConfig())()
        const counter = await context.db.Counter.create({ data: { label: 'seed' } })

        const ok = await callTool('list_tally_create', {
          data: { label: 'first', counter: { connect: { id: String(counter?.id) } } },
        })
        const okResult = ok.body?.result as { isError?: boolean; item?: { id: string } }
        expect(okResult.isError).toBeUndefined()
        expect(await context.db.Tally.all()).toMatchObject([{ label: 'first' }])

        const malformed = await callTool('list_tally_create', {
          data: { label: 'second', counter: { connect: { id: 'not-a-number' } } },
        })
        const malformedResult = malformed.body?.result as {
          isError?: boolean
          content: Array<{ text: string }>
        }
        expect(malformedResult.isError).toBe(true)
        expect(malformedResult.content[0].text).toContain('validation failed')
        expect(await context.db.Tally.all()).toMatchObject([{ label: 'first' }])
      },
      BOOT,
    )

    test(
      'a malformed uuid connect.id is refused at the boundary',
      async () => {
        const context = await contextFor(schemaConfig())()
        const malformed = await callTool('list_comment_create', {
          data: { body: 'x', post: { connect: { id: 'not-a-uuid' } } },
        })
        const result = malformed.body?.result as {
          isError?: boolean
          content: Array<{ text: string }>
        }
        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('validation failed')
        expect(await context.db.Comment.all()).toEqual([])
      },
      BOOT,
    )
  })

  describe('the fields the query tool returns', () => {
    async function seedBlog(): Promise<void> {
      const context = await contextFor(schemaConfig())()
      const post = await context.db.Post.create({ data: { title: 'seed', content: 'body' } })
      for (const body of ['alpha', 'beta', 'gamma']) {
        await context.db.Comment.create({
          data: { body, approved: body !== 'gamma', post: { connect: { id: post?.id } } },
        })
      }
    }

    async function query(args: Record<string, unknown>): Promise<Record<string, unknown>[]> {
      const { body } = await callTool('list_post_query', args)
      const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
      if (result.isError) throw new Error(result.content[0].text)
      return (JSON.parse(result.content[0].text) as { items: Record<string, unknown>[] }).items
    }

    async function refusal(args: Record<string, unknown>): Promise<string> {
      const { body } = await callTool('list_post_query', args)
      const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
      expect(result.isError).toBe(true)
      return result.content[0].text
    }

    test(
      'no fields argument returns the row at its stored width',
      async () => {
        await seedBlog()

        expect(await query({})).toMatchObject([{ title: 'seed', content: 'body' }])
      },
      BOOT,
    )

    test(
      'scalars come back with id, whether or not the caller named it',
      async () => {
        await seedBlog()
        const [item] = await query({ fields: { title: true } })

        expect(item).toMatchObject({ title: 'seed' })
        expect(item.id).toEqual(expect.any(String))
        expect(item).not.toHaveProperty('content')
      },
      BOOT,
    )

    test(
      'a to-one relation comes back with its own selection, id forced there too',
      async () => {
        const context = await contextFor(schemaConfig())()
        const author = await context.db.User.create({ data: { name: 'ada', email: 'a@b.c' } })
        await context.db.Post.create({
          data: { title: 'seed', author: { connect: { id: author?.id } } },
        })

        const [item] = await query({ fields: { author: { fields: { name: true } } } })

        expect(item.author).toMatchObject({ id: author?.id, name: 'ada' })
        expect(item.author).not.toHaveProperty('email')
      },
      BOOT,
    )

    test(
      'a to-many relation pages per parent, sorted and narrowed by its own where',
      async () => {
        await seedBlog()

        const [item] = await query({
          fields: {
            comments: {
              fields: { body: true },
              where: { approved: true },
              orderBy: { body: 'desc' },
              take: 1,
            },
          },
        })

        expect(item.comments).toMatchObject([{ body: 'beta' }])
      },
      BOOT,
    )

    test(
      'the nested page defaults to the standing cap, and a larger take is clamped to the ceiling',
      async () => {
        const context = await contextFor(schemaConfig())()
        const post = await context.db.Post.create({ data: { title: 'seed' } })
        for (let index = 0; index < MCP_NESTED_TAKE_DEFAULT + 2; index += 1) {
          await context.db.Comment.create({
            data: { body: `c${index}`, approved: true, post: { connect: { id: post?.id } } },
          })
        }

        const [defaulted] = await query({ fields: { comments: { fields: { body: true } } } })
        expect(defaulted.comments).toHaveLength(MCP_NESTED_TAKE_DEFAULT)

        const [clamped] = await query({
          fields: { comments: { fields: { body: true }, take: MCP_NESTED_TAKE_MAX + 500 } },
        })
        expect(clamped.comments).toHaveLength(MCP_NESTED_TAKE_DEFAULT + 2)
      },
      BOOT,
    )

    test(
      'count on its own is the number, and beside fields it is { items, count }',
      async () => {
        await seedBlog()

        const [only] = await query({ fields: { comments: { count: true } } })
        expect(only.comments).toBe(3)

        const [both] = await query({
          fields: { comments: { fields: { body: true }, count: true, take: 2 } },
        })
        expect(both.comments).toMatchObject({
          items: [{ body: 'alpha' }, { body: 'beta' }],
          count: 3,
        })
      },
      BOOT,
    )

    test(
      'a count-only relation whose rule reads its rows strips, never granting on an empty stand-in',
      async () => {
        const context = await contextFor(schemaConfig())()
        const withComments = await context.db.Post.create({ data: { title: 'gated' } })
        await context.db.Post.create({ data: { title: 'empty' } })
        await context.db.Comment.create({
          data: { body: 'one', approved: true, gatedPost: { connect: { id: withComments?.id } } },
        })

        const items = await query({
          orderBy: { title: 'asc' },
          fields: { title: true, gatedComments: { count: true } },
        })
        const byTitle = new Map(items.map((item) => [item.title, item]))

        expect(byTitle.get('empty')).not.toHaveProperty('gatedComments')
        expect(byTitle.get('gated')).not.toHaveProperty('gatedComments')
      },
      BOOT,
    )

    test(
      'the rows and the count of one relation are one include, not two',
      async () => {
        await seedBlog()

        const [item] = await query({
          fields: {
            comments: { fields: { body: true }, where: { approved: true }, count: true },
          },
        })

        expect(item.comments).toMatchObject({ items: [{ body: 'alpha' }, { body: 'beta' }] })
        expect((item.comments as { count: number }).count).toBe(2)
      },
      BOOT,
    )

    test(
      'the count counts the relation, not the page it was asked beside',
      async () => {
        await seedBlog()

        const [item] = await query({
          fields: { comments: { fields: { body: true }, take: 1, count: true } },
        })

        expect(item.comments).toMatchObject({ items: [{ body: 'alpha' }], count: 3 })
      },
      BOOT,
    )

    test(
      'an unrecognised count-only shape falls back to zero, never to the rows it carried',
      async () => {
        const context = await contextFor(schemaConfig())()
        const projection = await resolveFieldsProjection(
          { comments: { count: true } },
          'Post',
          schemaConfig().lists.Post,
          schemaConfig(),
          context.session,
          context,
        )

        const malformed = [
          { id: '1', comments: { items: [{ id: 'leaked', body: 'should not leak' }] } },
          { id: '2', comments: { items: [{ id: 'leaked' }], count: 'three' } },
          { id: '3', comments: [{ id: 'leaked' }] },
        ]

        for (const wired of projection.toWire(malformed)) {
          expect(wired.comments).toBe(0)
        }
      },
      BOOT,
    )

    test(
      "a nested row's field the session cannot read never reaches the wire",
      async () => {
        await seedBlog()

        const [item] = await query({ fields: { comments: { fields: { body: true } } } })

        for (const comment of item.comments as Record<string, unknown>[]) {
          expect(comment).not.toHaveProperty('internalNote')
        }
      },
      BOOT,
    )

    test(
      'the root where and orderBy lower through the Where vocabulary',
      async () => {
        const context = await contextFor(schemaConfig())()
        await context.db.Post.create({ data: { title: 'alpha' } })
        await context.db.Post.create({ data: { title: 'beta' } })

        expect(await query({ where: { title: { contains: 'lph' } } })).toMatchObject([
          { title: 'alpha' },
        ])
        expect(await query({ orderBy: { title: 'desc' }, fields: { title: true } })).toMatchObject([
          { title: 'beta' },
          { title: 'alpha' },
        ])
        expect(
          await query({ where: { comments: { none: {} } }, fields: { title: true } }),
        ).toHaveLength(2)
      },
      BOOT,
    )

    test(
      'take and skip page the root read',
      async () => {
        const context = await contextFor(schemaConfig())()
        for (const title of ['alpha', 'beta', 'gamma']) {
          await context.db.Post.create({ data: { title } })
        }

        expect(
          await query({ orderBy: { title: 'asc' }, take: 1, skip: 1, fields: { title: true } }),
        ).toMatchObject([{ title: 'beta' }])
      },
      BOOT,
    )

    test(
      'the root page is 10 rows when no take is given, and never more than 100',
      async () => {
        const context = await contextFor(schemaConfig())()
        for (let n = 0; n < 101; n++) {
          await context.db.Post.create({ data: { title: `post ${n}` } })
        }

        expect(await query({ fields: { title: true } })).toHaveLength(10)
        expect(await query({ take: 101, fields: { title: true } })).toHaveLength(100)
      },
      BOOT,
    )

    test(
      'a negative page bound is refused at the root as it is inside a relation',
      async () => {
        expect(await refusal({ take: -1 })).toContain('"Post.take" must be a whole number')
        expect(await refusal({ skip: -5 })).toContain('"Post.skip" must be a whole number')
        expect(
          await refusal({ fields: { comments: { fields: { body: true }, skip: -5 } } }),
        ).toContain('"Post.comments.skip" must be a whole number')
      },
      BOOT,
    )

    test(
      'a root take/skip is type-checked, matching the nested selector',
      async () => {
        expect(await refusal({ take: '1' })).toContain('"Post.take" must be a whole number')
        expect(await refusal({ skip: '1' })).toContain('"Post.skip" must be a whole number')
      },
      BOOT,
    )

    test(
      'take: 0 at the root is honoured as zero rows, not the default of 10',
      async () => {
        const context = await contextFor(schemaConfig())()
        await context.db.Post.create({ data: { title: 'alpha' } })

        await expect(query({ take: 0, skip: 0, fields: { title: true } })).resolves.toEqual([])
      },
      BOOT,
    )

    async function counterQuery(
      args: Record<string, unknown>,
    ): Promise<{ isError?: boolean; content: Array<{ text: string }> }> {
      const { body } = await callTool('list_counter_query', args)
      return body?.result as { isError?: boolean; content: Array<{ text: string }> }
    }

    async function counters(args: Record<string, unknown>): Promise<unknown[]> {
      const result = await counterQuery(args)
      if (result.isError) throw new Error(result.content[0].text)
      return (JSON.parse(result.content[0].text) as { items: unknown[] }).items
    }

    test(
      "a query's where.id is typed from the list's own id strategy",
      async () => {
        const context = await contextFor(schemaConfig())()
        const counter = await context.db.Counter.create({ data: { label: 'first' } })
        await context.db.Counter.create({ data: { label: 'second' } })
        const numericId = counter?.id
        expect(numericId).toEqual(expect.any(Number))

        expect(await counters({ where: { id: String(numericId) } })).toMatchObject([
          { label: 'first' },
        ])
        expect(await counters({ where: { id: { in: [String(numericId)] } } })).toMatchObject([
          { label: 'first' },
        ])
      },
      BOOT,
    )

    test(
      'a malformed id refuses the whole request at the top level, inside AND/OR, and inside nested combinators',
      async () => {
        const context = await contextFor(schemaConfig())()
        await context.db.Counter.create({ data: { label: 'first' } })

        for (const where of [
          { id: 'not-an-int' },
          { id: { in: ['not-an-int'] } },
          { AND: [{ id: 'not-an-int' }] },
          { OR: [{ label: { equals: 'first' } }, { id: 'not-an-int' }] },
          { AND: [{ OR: [{ id: 'not-an-int' }] }] },
        ]) {
          const result = await counterQuery({ where })
          expect(result.isError, JSON.stringify(where)).toBe(true)
          expect(result.content[0].text).toContain('Access denied or record not found')
        }
      },
      BOOT,
    )

    test(
      'a malformed id under NOT does not widen the result set',
      async () => {
        const context = await contextFor(schemaConfig())()
        await context.db.Counter.create({ data: { label: 'first' } })
        await context.db.Counter.create({ data: { label: 'second' } })

        const withoutNot = await counters({})
        expect(withoutNot).toHaveLength(2)

        const result = await counterQuery({ where: { NOT: { id: 'not-an-int' } } })
        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('Access denied or record not found')
      },
      BOOT,
    )

    test(
      "a malformed id inside a relation quantifier's nested where refuses against the related list",
      async () => {
        const context = await contextFor(schemaConfig())()
        const counter = await context.db.Counter.create({ data: { label: 'first' } })
        await context.db.Tally.create({
          data: { label: 'tally', counter: { connect: { id: counter?.id } } },
        })

        const { body: okBody } = await callTool('list_tally_query', {
          where: { counter: { some: { id: String(counter?.id) } } },
        })
        const ok = okBody?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(ok.isError).toBeUndefined()
        expect(JSON.parse(ok.content[0].text)).toMatchObject({ items: [{ label: 'tally' }] })

        const { body: badBody } = await callTool('list_tally_query', {
          where: { counter: { some: { id: 'not-an-int' } } },
        })
        const malformed = badBody?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(malformed.isError).toBe(true)
        expect(malformed.content[0].text).toContain('Access denied or record not found')
      },
      BOOT,
    )

    test(
      'a malformed id inside a nested relation-entry where (fields.<relation>.where) refuses the whole request',
      async () => {
        const context = await contextFor(schemaConfig())()
        const parent = await context.db.Counter.create({ data: { label: 'parent' } })
        const child = await context.db.Counter.create({
          data: { label: 'child', parent: { connect: { id: parent?.id } } },
        })

        const { body: okBody } = await callTool('list_counter_query', {
          where: { id: String(parent?.id) },
          fields: {
            label: true,
            children: { fields: { label: true }, where: { id: String(child?.id) } },
          },
        })
        const ok = okBody?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(ok.isError).toBeUndefined()
        expect(JSON.parse(ok.content[0].text)).toMatchObject({
          items: [{ label: 'parent', children: [{ label: 'child' }] }],
        })

        const { body: badBody } = await callTool('list_counter_query', {
          where: { id: String(parent?.id) },
          fields: {
            label: true,
            children: { fields: { label: true }, where: { id: 'not-an-int' } },
          },
        })
        const malformed = badBody?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(malformed.isError).toBe(true)
        expect(malformed.content[0].text).toContain('Access denied or record not found')
      },
      BOOT,
    )

    test(
      'an array-shaped nested relation-entry where is refused as a shape error, not silently passed through',
      async () => {
        const { body } = await callTool('list_counter_query', {
          fields: { label: true, children: { fields: { label: true }, where: [] } },
        })
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }
        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('must be an object')
      },
      BOOT,
    )

    test(
      'a string-keyed list keeps contains working inside AND/OR and relation quantifiers',
      async () => {
        await seedBlog()

        expect(await query({ where: { AND: [{ title: { contains: 'see' } }] } })).toMatchObject([
          { title: 'seed' },
        ])
        expect(
          await query({
            where: { comments: { some: { body: { contains: 'alph' } } } },
          }),
        ).toMatchObject([{ title: 'seed' }])
      },
      BOOT,
    )

    test(
      'query, update and delete agree on the refusal for a malformed id',
      async () => {
        const context = await contextFor(schemaConfig())()
        await context.db.Counter.create({ data: { label: 'first' } })

        const queryResult = await counterQuery({ where: { id: 'not-an-int' } })
        const { body: updateBody } = await callTool('list_counter_update', {
          where: { id: 'not-an-int' },
          data: { label: 'renamed' },
        })
        const { body: deleteBody } = await callTool('list_counter_delete', {
          where: { id: 'not-an-int' },
        })
        const updateResult = updateBody?.result as {
          isError?: boolean
          content: Array<{ text: string }>
        }
        const deleteResult = deleteBody?.result as {
          isError?: boolean
          content: Array<{ text: string }>
        }

        for (const result of [queryResult, updateResult, deleteResult]) {
          expect(result.isError).toBe(true)
          expect(result.content[0].text).toContain('Access denied or record not found')
        }
        expect(updateResult.content[0].text).toBe(
          'Failed to update record. Access denied or record not found.',
        )
        expect(deleteResult.content[0].text).toBe(
          'Failed to delete record. Access denied or record not found.',
        )
        expect(queryResult.content[0].text).toBe(
          'Failed to query records. Access denied or record not found.',
        )
      },
      BOOT,
    )

    test(
      'what is refused: an unadvertised name, a wrong selector shape, and an unreachable relation',
      async () => {
        expect(await refusal({ fields: { nope: true } })).toContain('has no field "nope"')
        expect(await refusal({ fields: { author: true } })).toContain('is a relation')
        expect(await refusal({ fields: { title: 'yes' } })).toContain('is a scalar')
        expect(await refusal({ fields: { secretInfo: { fields: { value: true } } } })).toContain(
          'has no field "secretInfo"',
        )
        expect(
          await refusal({ fields: { comments: { fields: { body: true }, take: -1 } } }),
        ).toContain('must be a whole number')
      },
      BOOT,
    )

    test(
      'a nested where or orderBy naming a field the session cannot read is refused',
      async () => {
        expect(
          await refusal({
            fields: { comments: { fields: { body: true }, where: { internalNote: 'x' } } },
          }),
        ).toContain('not a queryable field')
        expect(
          await refusal({
            fields: { comments: { fields: { body: true }, orderBy: { internalNote: 'asc' } } },
          }),
        ).toContain('not a queryable field')
      },
      BOOT,
    )

    test(
      'a where outside the vocabulary is refused rather than passed on',
      async () => {
        expect(await refusal({ where: { title: { startsWith: 'a' } } })).toContain('Post.title')
        expect(await refusal({ orderBy: { title: 'sideways' } })).toContain('"asc" or "desc"')
      },
      BOOT,
    )
  })

  describe('a throwing access rule on the read path', () => {
    async function seedBrittle(title = 'seed'): Promise<string> {
      const orm = ormClientFor(database.data, database.client.orm)
      const context = getContext(
        schemaConfig(),
        orm,
        null,
        undefined,
        false,
        undefined,
        undefined,
        database.client,
      )
      const brittle = await context.sudo().db.Brittle.create({ data: { title } })
      if (!brittle) throw new Error('seedBrittle: sudo create was denied')
      await context.sudo().db.BrittleNote.create({
        data: { label: 'note', parent: { connect: { id: brittle.id } } },
      })
      return String(brittle.id)
    }

    async function callBrittleQuery(
      args: Record<string, unknown>,
    ): Promise<{ isError?: boolean; content: Array<{ text: string }> }> {
      const { body } = await callTool('list_brittle_query', args)
      return body?.result as { isError?: boolean; content: Array<{ text: string }> }
    }

    test(
      'a query naming fields but not the brittle one succeeds, at either nesting level',
      async () => {
        await seedBrittle()

        const top = await callBrittleQuery({ fields: { title: true } })
        expect(top.isError).toBeUndefined()
        expect(JSON.parse(top.content[0].text)).toMatchObject({ items: [{ title: 'seed' }] })

        const nested = await callBrittleQuery({
          fields: { title: true, notes: { fields: { label: true } } },
        })
        expect(nested.isError).toBeUndefined()
        expect(JSON.parse(nested.content[0].text)).toMatchObject({
          items: [{ notes: [{ label: 'note' }] }],
        })
      },
      BOOT,
    )

    test(
      'naming the brittle field explicitly refuses without leaking its raw error text',
      async () => {
        const result = await callBrittleQuery({ fields: { brittle: true } })

        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('has no field "brittle"')
        expect(result.content[0].text).not.toContain('Cannot read properties of null')
        expect(result.content[0].text).not.toContain('TypeError')
      },
      BOOT,
    )

    test(
      'a rule that only throws on a real row is redacted on the wire and logged server-side',
      async () => {
        await seedBrittle('boom')
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

        const result = await callBrittleQuery({ fields: { title: true, landmine: true } })

        expect(result.isError).toBe(true)
        expect(result.content[0].text).not.toContain('row explosion')
        expect(result.content[0].text).not.toContain('TypeError')

        expect(errorSpy).toHaveBeenCalled()
        expect(String(errorSpy.mock.calls[0]?.[1])).toContain('row explosion')

        errorSpy.mockRestore()
      },
      BOOT,
    )

    test(
      'create does not leak the raw error text for a field it never wrote',
      async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

        const { body } = await callTool('list_brittle_create', { data: { title: 'boom' } })
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }

        expect(result.isError).toBe(true)
        expect(result.content[0].text).not.toContain('Cannot read properties of null')
        expect(result.content[0].text).not.toContain('TypeError')

        expect(errorSpy).toHaveBeenCalled()
        expect(String(errorSpy.mock.calls[0]?.[1])).toContain('Cannot read properties of null')

        errorSpy.mockRestore()
      },
      BOOT,
    )

    test(
      'update does not leak the raw error text for a field it never wrote',
      async () => {
        const id = await seedBrittle()
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

        const { body } = await callTool('list_brittle_update', {
          where: { id },
          data: { title: 'updated' },
        })
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }

        expect(result.isError).toBe(true)
        expect(result.content[0].text).not.toContain('Cannot read properties of null')
        expect(result.content[0].text).not.toContain('TypeError')

        expect(errorSpy).toHaveBeenCalled()
        expect(String(errorSpy.mock.calls[0]?.[1])).toContain('Cannot read properties of null')

        errorSpy.mockRestore()
      },
      BOOT,
    )
  })

  describe('a resolveOutput cycle on query and create', () => {
    async function seedCycle(): Promise<void> {
      const orm = ormClientFor(database.data, database.client.orm)
      const base = schemaConfig()
      const plainConfig: OpenSaasConfig = {
        ...base,
        lists: {
          ...base.lists,
          CycleOne: { fields: { name: text() }, access: base.lists.CycleOne.access },
          CycleTwo: { fields: { name: text() }, access: base.lists.CycleTwo.access },
        },
      }
      const context = getContext(
        plainConfig,
        orm,
        null,
        undefined,
        false,
        undefined,
        undefined,
        database.client,
      )
      await context.sudo().db.CycleOne.create({ data: { name: 'one' } })
      await context.sudo().db.CycleTwo.create({ data: { name: 'two' } })
    }

    test(
      'a query reaches the real cycle diagnostic rather than the generic redaction',
      async () => {
        await seedCycle()
        const { body } = await callTool('list_cycleOne_query', {})
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }

        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('resolveOutput cycle detected')
        expect(result.content[0].text).not.toContain('failed due to an internal error')
      },
      BOOT,
    )

    test(
      'a create reaches the real cycle diagnostic rather than the generic redaction',
      async () => {
        await seedCycle()
        const { body } = await callTool('list_cycleOne_create', { data: { name: 'x' } })
        const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }

        expect(result.isError).toBe(true)
        expect(result.content[0].text).toContain('resolveOutput cycle detected')
        expect(result.content[0].text).not.toContain('failed due to an internal error')
      },
      BOOT,
    )
  })

  test(
    'a unique constraint violation on create keeps its own safe message rather than the generic redaction',
    async () => {
      await callTool('list_uniqueThing_create', { data: { slug: 'dup' } })
      const { body } = await callTool('list_uniqueThing_create', { data: { slug: 'dup' } })
      const result = body?.result as { isError?: boolean; content: Array<{ text: string }> }

      expect(result.isError).toBe(true)
      expect(result.content[0].text.toLowerCase()).toContain('unique')
      expect(result.content[0].text).not.toContain('failed due to an internal error')
    },
    BOOT,
  )

  describe('a where relation predicate into a list MCP does not expose', () => {
    async function refusedText(where: Record<string, unknown>): Promise<string> {
      const { body } = await callTool('list_post_query', { where })
      const result = body?.result as { isError?: boolean; content: { text: string }[] }
      expect(result.isError).toBe(true)
      return result.content[0].text
    }

    const cases: Array<[string, string, Record<string, unknown>]> = [
      [
        'direct, mcp.enabled false',
        'draftRef',
        { draftRef: { some: { title: { contains: 'x' } } } },
      ],
      [
        'OR-wrapped, mcp.enabled false',
        'draftRef',
        { OR: [{ title: { equals: 'a' } }, { draftRef: { none: { title: { equals: 'x' } } } }] },
      ],
      [
        'nested through a reachable list, mcp.enabled false',
        'draftRef',
        {
          comments: {
            some: { post: { some: { draftRef: { some: { title: { equals: 'x' } } } } } },
          },
        },
      ],
      [
        'direct, tools.read false',
        'unreadRef',
        { unreadRef: { some: { code: { contains: 'S' } } } },
      ],
      [
        'OR-wrapped, tools.read false',
        'unreadRef',
        { OR: [{ unreadRef: { some: { code: { contains: 'S' } } } }] },
      ],
      ['a bare value, tools.read false', 'unreadRef', { unreadRef: null }],
      ['denied query access', 'secretInfo', { secretInfo: { some: { value: { equals: 'x' } } } }],
      [
        'nested, tools.read false',
        'unreadRef',
        {
          NOT: {
            comments: {
              some: { post: { some: { unreadRef: { some: { code: { contains: 'S' } } } } } },
            },
          },
        },
      ],
    ]

    test(
      'a relation into a reachable list still filters',
      async () => {
        const { body } = await callTool('list_post_query', {
          where: { comments: { some: { body: { contains: 'x' } } } },
        })
        const result = body?.result as { isError?: boolean }
        expect(result.isError).toBeFalsy()
      },
      BOOT,
    )

    test.each(cases)(
      '%s is refused as an unknown key',
      async (_label, key, where) => {
        const text = await refusedText(where)
        expect(text).toContain(`"${key}" is not a queryable field of this list`)
      },
      BOOT,
    )
  })

  describe('a relation into a list MCP does not expose', () => {
    const refusal = async (name: string, args: Record<string, unknown>) => {
      const { body } = await callTool(name, args)
      const result = body?.result as { isError?: boolean; content: { text: string }[] }
      expect(result.isError).toBe(true)
      return result.content[0].text
    }

    test(
      'is absent from the fields schema, and from the write schemas when mcp.enabled or tools.read is false',
      async () => {
        const tools = await listTools()
        const query = tools.find((t) => t.name === 'list_post_query')
        const fields = (query?.inputSchema.properties as Record<string, { properties: object }>)
          .fields.properties as Record<string, unknown>
        expect(fields.unreadRef).toBeUndefined()
        expect(fields.draftRef).toBeUndefined()

        for (const op of ['create', 'update']) {
          const tool = tools.find((t) => t.name === `list_post_${op}`)
          const data = (tool?.inputSchema.properties as Record<string, { properties: object }>).data
            .properties as Record<string, unknown>
          expect(data.draftRef).toBeUndefined()
          expect(data.unreadRef).toBeUndefined()
        }
      },
      BOOT,
    )

    test(
      'a fields selection through a read-off list is refused as an unknown field',
      async () => {
        const text = await refusal('list_post_query', {
          fields: { unreadRef: { fields: { code: true } } },
        })
        expect(text).toContain('unreadRef')
      },
      BOOT,
    )

    test(
      'connect into an mcp.enabled false list is refused as an unknown field',
      async () => {
        const text = await refusal('list_post_create', {
          data: { title: 't', draftRef: { connect: { id: 'x' } } },
        })
        expect(text).toContain('has no field "draftRef"')
      },
      BOOT,
    )

    test(
      'connect into a tools.read false list is refused as an unknown field',
      async () => {
        const text = await refusal('list_post_create', {
          data: { title: 't', unreadRef: { connect: { id: 'x' } } },
        })
        expect(text).toContain('has no field "unreadRef"')
      },
      BOOT,
    )

    test.each([
      ['where', { where: { draftRefId: { equals: 'x' } } }],
      ['orderBy', { orderBy: { draftRefId: 'asc' } }],
    ])(
      'its foreign-key column is refused in %s',
      async (_label, args) => {
        const text = await refusal('list_post_query', args)
        expect(text).toContain('"draftRefId" is not a queryable field of this list')
      },
      BOOT,
    )
  })
})
