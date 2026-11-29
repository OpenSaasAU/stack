import * as z from 'zod'
import type { ListConfig, OpenSaasConfig, McpCustomTool } from '../config/types.js'
import { getPluginData } from '../config/plugin-engine.js'
import { assertNoDefaultWriteTools } from '../config/mcp-default-tools.js'
import type { AccessContext } from '../access/types.js'
import { engineContextOf, type AnyStackContext } from '../context/engine-context.js'
import { checkAccess } from '../access/engine.js'
import { classifyRowIndependentCreateAccess } from '../access/field-access.js'
import { pascalToCamel } from '../lib/case-utils.js'
import { isClientSafeError } from '../lib/client-safe-error.js'
import { McpToolError } from './tool-error.js'
import type { McpSession, McpSessionProvider } from './types.js'
import { agentActor, isActorClientId, type AgentActor } from '../access/actor.js'
import { controlFlowPredicateOf, decideAdvertisement } from '../access/decide-advertisement.js'
import { mcpAdvertisement } from './advertise.js'
import type { ProcedureHostContext, ProcedureRegistry } from '../procedures/procedure.js'
import type { SessionOf } from '../procedures/http.js'
import { ProcedureHostError } from '../procedures/validate.js'
import { DEFAULT_MAX_BODY_BYTES, readBodyWithin } from '../procedures/body.js'
import {
  callProcedureTool,
  listedProcedureTools,
  mcpProcedureTools,
  procedureErrorReporter,
  type McpToolInputSchema,
  type McpToolResult,
} from './procedure-tools.js'
import { McpWriteRefusedError, assertWritableData, generateFieldSchemas } from './field-schema.js'
import { resolveListMembers } from '../members/list-members.js'
import { assertListMembersResolve } from '../members/list-members.js'
import { relationFieldOf } from './relation-member.js'
import { listIdJsonSchema, parseListId } from '../contract/id-boundary.js'
import { RELATION_QUANTIFIERS, SCALAR_OPERATORS } from '../secured/operators.js'
import type { SecuredQuery } from '../secured/read.js'
import { orderByArgument, whereArgument } from './arguments.js'
import {
  assertOrderByReachable,
  assertWhereReachable,
  orderByRelationTargets,
  whereRelationTargets,
} from './where-reachability.js'
import { assertWhereWithinLimits } from '../secured/vocabulary.js'
import { bindHeldScopes, holdsListScope, mcpListReachable, readableAmong } from './reachability.js'
import { coerceWhereIds, foreignKeyVisibility, idBoundaryRefusal } from './where-id-boundary.js'
import {
  McpProjectionRefusedError,
  generateFieldsProjectionSchema,
  resolveFieldsProjection,
  type ResolvedFieldsProjection,
} from './projection.js'

/**
 * Context session type accepted by the generated getContext factory.
 * userId is always present; auth adapters may pass additional session fields
 * (email, role, ...) through for access control.
 */
type ContextSession = { userId: string; [key: string]: unknown }

const UNSAFE_SESSION_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype'])

/** The session {@link mcpContextSession} builds: the user's id, the provider's custom fields and the agent actor. */
export type McpContextSession = ContextSession & { actor: AgentActor }

/** Thrown by {@link mcpContextSession} for an MCP session with no usable `clientId` or `userId`. */
export class McpSessionError extends Error {
  constructor(readonly missing: readonly ('clientId' | 'userId')[]) {
    super(
      `The MCP session has no usable ${missing.map((field) => `\`${field}\``).join(' or ')}. ` +
        'A session provider must return the user the client acts for as `userId` and the OAuth client id it verified as `clientId`.',
    )
    this.name = 'McpSessionError'
  }
}

function missingAgentFields(session: McpSession): ('clientId' | 'userId')[] {
  const missing: ('clientId' | 'userId')[] = []
  if (!isActorClientId(session.clientId)) missing.push('clientId')
  if (typeof session.userId !== 'string' || session.userId === '') missing.push('userId')
  return missing
}

/**
 * Build the context session for a verified MCP session, exactly as
 * `createMcpHandlers` does: the user's `userId`, the provider's custom fields,
 * and the agent actor `{ kind: 'agent', clientId, onBehalfOf, via: 'mcp' }`.
 * Transport fields (`clientId`, `scopes`, `accessToken`, `expiresAt`) and any
 * `actor` the session held are left out.
 *
 * Use it to build a context for a request an MCP session provider verified
 * outside `createMcpHandlers`. Pass only a session a provider verified: the
 * actor says whatever `clientId` and `userId` say.
 *
 * @throws {McpSessionError} when `clientId` or `userId` is missing or empty.
 *
 * @example
 * ```typescript
 * import { mcpContextSession, type McpSession } from '@opensaas/stack-core/mcp'
 * import { getContext } from '@/.opensaas/context'
 *
 * declare const verified: McpSession
 *
 * const context = await getContext(mcpContextSession(verified))
 * ```
 */
export function mcpContextSession(session: McpSession): McpContextSession {
  const missing = missingAgentFields(session)
  if (missing.length > 0) throw new McpSessionError(missing)
  const {
    accessToken: _accessToken,
    expiresAt: _expiresAt,
    scopes: _scopes,
    clientId,
    userId,
    actor: _actor,
    ...rest
  } = session
  const cleaned: McpContextSession = { userId, actor: agentActor(clientId, userId) }
  for (const [key, value] of Object.entries(rest)) {
    if (value === undefined || UNSAFE_SESSION_KEYS.has(key)) continue
    cleaned[key] = value
  }
  return cleaned
}

/**
 * MCP tools registered globally by plugins via `registerMcpTool`
 * (stored by the plugin engine under `_pluginData.__mcpTools`).
 */
function getPluginMcpTools(config: OpenSaasConfig): McpCustomTool[] {
  return getPluginData<McpCustomTool[]>(config, '__mcpTools') ?? []
}

type CrudOperation = 'query' | 'create' | 'update' | 'delete'

function asScopeList(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : typeof value === 'string' ? [value] : value
}

function requiredCrudScopes(
  config: OpenSaasConfig,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- List config generics vary per list
  listConfig: ListConfig<any>,
  operation: CrudOperation,
): string[] {
  const key = operation === 'query' ? 'read' : 'write'
  return asScopeList(listConfig.mcp?.scopes?.[key] ?? config.mcp?.scopes?.[key])
}

function requiredCustomToolScopes(
  config: OpenSaasConfig,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- List config generics vary per list
  listConfig: ListConfig<any>,
  customTool: McpCustomTool,
): string[] {
  return customTool.scopes ?? requiredCrudScopes(config, listConfig, 'create')
}

function missingScopes(session: McpSession, required: string[]): string[] {
  const held = session.scopes ?? []
  return required.filter((scope) => !held.includes(scope))
}

function scopeRefusal(toolName: string, missing: string[], id?: number | string): Response {
  return createErrorResultResponse(
    `Tool "${toolName}" requires the OAuth scope(s): ${missing.join(', ')}.`,
    id,
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- duck-typing across zod instances
function isZodSchema(schema: any): schema is z.ZodType {
  return !!schema && typeof schema.safeParse === 'function'
}

/** Zod schemas are converted to JSON Schema (the MCP wire format); plain objects pass through as-is. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- inputSchema is user-supplied
function toolInputSchemaToJson(inputSchema: any): McpTool['inputSchema'] {
  if (isZodSchema(inputSchema)) {
    try {
      const { $schema: _$schema, ...jsonSchema } = z.toJSONSchema(inputSchema)
      return jsonSchema as McpTool['inputSchema']
    } catch {
      // Unconvertible schema (transforms, custom types) — advertise a
      // permissive object schema; runtime validation still applies.
      return { type: 'object', properties: {} }
    }
  }
  return inputSchema as McpTool['inputSchema']
}

function assertResourceMetadataUrl(value: string): void {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error(`createMcpHandlers: resourceMetadataUrl "${value}" is not an absolute URL.`)
  }
  const hasUnsafeCharacter = Array.from(value).some((char) => {
    const code = char.charCodeAt(0)
    return char === '"' || char === '\\' || code < 0x20 || code === 0x7f
  })
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || hasUnsafeCharacter) {
    throw new Error('createMcpHandlers: resourceMetadataUrl must be a plain http(s) URL.')
  }
}

/** What {@link createMcpHandlers} returns: one handler per HTTP method. */
export interface McpHandlers {
  GET: (req: Request) => Promise<Response>
  POST: (req: Request) => Promise<Response>
  DELETE: (req: Request) => Promise<Response>
}

/** A context procedures can run in that the MCP handler can also narrow to the engine's face. */
export type McpProcedureContext = ProcedureHostContext & AnyStackContext

/** Options for {@link createMcpHandlers} without procedures. */
export interface McpHandlerOptions {
  config: OpenSaasConfig
  getSession: McpSessionProvider
  /**
   * The app's context factory — the generated `getContext` — whose return the
   * handlers narrow to the engine's face with {@link engineContextOf}. Neither
   * face is assignable to the other, so the boundary takes both and narrows
   * once, the way `AdminUI` and `createAuth` do.
   */
  getContext: (session?: ContextSession) => Promise<AnyStackContext>
  procedures?: undefined
  /**
   * The largest request body accepted, in bytes. Default 1 MiB. A body over it
   * is answered with a JSON-RPC error, whether declared by `Content-Length` or
   * only found once streamed.
   */
  maxBodyBytes?: number
  onUnexpectedProcedureError?: undefined
  /**
   * Absolute URL of the RFC 9728 protected resource metadata document. When set,
   * the 401 challenge carries it as `resource_metadata` so a spec-following MCP
   * client can discover the authorization server.
   */
  resourceMetadataUrl?: string
}

/**
 * Options for {@link createMcpHandlers} serving an application's procedures
 * beside the generated, custom and plugin tools.
 *
 * @typeParam C - the application's own context, inferred from `procedures`.
 */
export interface McpProcedureHandlerOptions<C extends McpProcedureContext> {
  config: OpenSaasConfig
  /**
   * The largest request body accepted, in bytes. Default 1 MiB. A body over it
   * is answered with a JSON-RPC error, whether declared by `Content-Length` or
   * only found once streamed.
   */
  maxBodyBytes?: number
  getSession: McpSessionProvider
  /**
   * The generated `getContext`. The handler calls it with the agent's session
   * and runs each procedure in the context it returns; a context the engine
   * did not build, or one procedures cannot run in, answers `500`.
   */
  getContext: (session?: SessionOf<C>) => Promise<C>
  /**
   * The application's procedure registry. Each procedure whose `expose`
   * includes `'mcp'` is a tool named after it, listed with its description
   * and its input schema as JSON Schema, and called through the same pipeline
   * the HTTP host runs, under the agent's session. Any other procedure is
   * neither listed nor callable and answers exactly as an unknown tool does.
   *
   * A procedure's tool is listed only when the token holds its scopes (its
   * own `scopes`, else `mcp.scopes.write`) and its access rule returns
   * `true`, and both are checked again on every call. The tool result's text
   * is the result envelope as JSON, `{ success: true, data }` or `{ success:
   * false, error: { code, message, fieldErrors? } }`, the same body the HTTP
   * host answers with; a failure also sets `isError`. A missing scope is
   * `DENIED` with the scopes named.
   *
   * The registry is checked when the handlers are created, exactly as the
   * HTTP host checks it, and an MCP-exposed procedure whose input is not a
   * JSON object at the top level is refused, since a tool's arguments are one
   * JSON object.
   */
  procedures: ProcedureRegistry<C>
  /**
   * Told of every procedure failure the operator should see, with the
   * procedure's name, exactly as the HTTP host's `onUnexpectedError` is;
   * the caller receives `INTERNAL` with no detail. Also told of an access
   * rule that throws while tools are listed. Default `console.error`.
   */
  onUnexpectedProcedureError?: (error: unknown, procedureName: string) => void
  /** As {@link McpHandlerOptions.resourceMetadataUrl}. */
  resourceMetadataUrl?: string
}

/**
 * Create MCP route handlers
 *
 * @example
 * ```typescript
 * // app/api/mcp/[[...transport]]/route.ts
 * import { createMcpHandlers } from '@opensaas/stack-core/mcp'
 * import { createBetterAuthMcpAdapter } from '@opensaas/stack-auth/mcp'
 * import config from '@/opensaas.config'
 * import { getContext } from '@/.opensaas/context'
 * import { procedures } from '@/lib/procedures'
 *
 * const { GET, POST, DELETE } = createMcpHandlers({
 *   config: await config,
 *   getSession: createBetterAuthMcpAdapter({ resource, baseURL }),
 *   getContext,
 *   procedures,
 * })
 *
 * export { GET, POST, DELETE }
 * ```
 */
export function createMcpHandlers(options: McpHandlerOptions): McpHandlers
export function createMcpHandlers<C extends McpProcedureContext>(
  options: McpProcedureHandlerOptions<C>,
): McpHandlers
export function createMcpHandlers(
  options: McpHandlerOptions | McpProcedureHandlerOptions<McpProcedureContext>,
): McpHandlers {
  const { config, getSession } = options
  const appContextFor = (session?: ContextSession): Promise<AnyStackContext> =>
    options.getContext(session)
  const getContext = async (session?: ContextSession): Promise<AccessContext> =>
    engineContextOf(await appContextFor(session))

  if (!config.mcp?.enabled) {
    const notEnabledHandler = async () =>
      new Response(JSON.stringify({ error: 'MCP not enabled' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    return { GET: notEnabledHandler, POST: notEnabledHandler, DELETE: notEnabledHandler }
  }

  assertNoDefaultWriteTools(config)
  assertListMembersResolve(config)

  const procedureTools = mcpProcedureTools<McpProcedureContext>(options.procedures, config)
  const reportProcedureError = procedureErrorReporter(options.onUnexpectedProcedureError)

  const basePath = config.mcp.basePath || '/api/mcp'

  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes <= 0) {
    throw new ProcedureHostError('createMcpHandlers: maxBodyBytes must be a positive integer.')
  }

  if (options.resourceMetadataUrl !== undefined)
    assertResourceMetadataUrl(options.resourceMetadataUrl)

  const challenge =
    `Bearer realm="${basePath}", error="invalid_token"` +
    (options.resourceMetadataUrl ? `, resource_metadata="${options.resourceMetadataUrl}"` : '')

  const handler = async (req: Request): Promise<Response> => {
    const session = await getSession(req.clone())
    if (!session) {
      return new Response(null, {
        status: 401,
        headers: { 'WWW-Authenticate': challenge },
      })
    }
    const missing = missingAgentFields(session)
    if (missing.length > 0) {
      console.error(
        `[opensaas] The MCP session provider returned a session with no usable ${missing
          .map((field) => `\`${field}\``)
          .join(' or ')}; the request was refused with 500. ` +
          'A provider must return the user the client acts for as `userId` and the OAuth client id it verified as `clientId`, each a non-empty string.',
      )
      return new Response(JSON.stringify({ error: 'MCP session provider misconfigured' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (req.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } })
    }

    const declaredLength = Number(req.headers.get('content-length') ?? '0')
    if (Number.isFinite(declaredLength) && declaredLength > maxBodyBytes) {
      return jsonRpcError(-32600, 'Request body too large', 413)
    }
    const text = await readBodyWithin(req, maxBodyBytes)
    if (text === null) return jsonRpcError(-32600, 'Request body too large', 413)

    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
      return jsonRpcError(-32700, 'Parse error')
    }

    if (!isRpcEnvelope(parsed)) return jsonRpcError(-32600, 'Invalid Request')

    try {
      const body = parsed

      if (body.method === 'initialize') {
        return handleInitialize(body.params, body.id)
      }

      if (body.method === 'notifications/initialized') {
        // Notifications don't require a response in JSON-RPC 2.0
        return new Response(null, { status: 204 })
      }

      if (body.method === 'ping') {
        return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id ?? null, result: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }

      if (body.method === 'tools/list') {
        const appContext = await appContextFor(mcpContextSession(session))
        const context = engineContextOf(appContext)
        bindHeldScopes(context, session.scopes ?? [])
        const procedureToolList =
          procedureTools.size === 0
            ? []
            : await listedProcedureTools(
                procedureTools,
                procedureContextOf(appContext),
                config,
                session.scopes ?? [],
                reportProcedureError,
              )
        return await handleToolsList(config, context, session, procedureToolList, body.id)
      }

      if (body.method === 'tools/call') {
        const toolName: unknown = body.params?.name
        const procedureTool =
          typeof toolName === 'string' ? procedureTools.get(toolName) : undefined
        if (procedureTool !== undefined) {
          const args: unknown = body.params?.arguments
          const result = await callProcedureTool(procedureTool, args, {
            config,
            held: session.scopes ?? [],
            context: async () =>
              procedureContextOf(await appContextFor(mcpContextSession(session))),
            report: reportProcedureError,
          })
          return createToolResultResponse(result, body.id)
        }
        return await handleToolsCall(body.params, session, config, getContext, body.id)
      }

      return new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: body.id ?? null,
          error: { code: -32601, message: 'Method not found' },
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    } catch (error) {
      console.error('[opensaas] MCP request handling failed:', error)
      return new Response(
        JSON.stringify({
          error: 'Request handling failed',
          message: 'Request handling failed due to an internal error.',
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    }
  }

  return {
    GET: handler,
    POST: handler,
    DELETE: handler,
  }
}

function isProcedureHostContext<T extends object>(value: T): value is T & ProcedureHostContext {
  return (
    'db' in value &&
    typeof value.db === 'object' &&
    value.db !== null &&
    'session' in value &&
    'storage' in value &&
    'plugins' in value &&
    typeof value.plugins === 'object' &&
    value.plugins !== null &&
    'transaction' in value &&
    typeof value.transaction === 'function'
  )
}

/**
 * The context a procedure runs in, on both `tools/list` and `tools/call`: one
 * the engine built and that carries every member a procedure reaches. Any
 * other is the application's misconfiguration, which the handler answers with
 * `500` as it does an unusable session.
 *
 * @throws {EngineContextUnavailableError} for a context the engine did not build.
 * @throws {ProcedureHostError} for one procedures cannot run in.
 */
function procedureContextOf(appContext: AnyStackContext): McpProcedureContext {
  engineContextOf(appContext)
  if (!isProcedureHostContext(appContext)) {
    throw new ProcedureHostError(
      'createMcpHandlers: `getContext` returned a context procedures cannot run in. Pass the generated `getContext`.',
    )
  }
  return appContext
}

function jsonRpcError(code: number, message: string, status = 400): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

type RpcEnvelope = {
  jsonrpc?: string
  id?: number | string
  method: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- MCP protocol params are dynamic and depend on tool being called
  params?: any
}

function isRpcEnvelope(value: unknown): value is RpcEnvelope {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'method' in value &&
    typeof value.method === 'string'
  )
}

/**
 * MCP tool definition following Model Context Protocol specification
 */
type McpTool = {
  name: string
  description: string
  inputSchema: McpToolInputSchema
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Initialize params are from the client
function handleInitialize(_params?: any, id?: number | string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: id ?? null,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: 'opensaas-mcp-server',
          version: '1.0.0',
        },
      },
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    },
  )
}

/**
 * The `where` argument's own description. The predicate is the Where
 * vocabulary — the same grammar every other producer compiles to (ADR-0055) —
 * so the schema says which operators that is rather than naming an ORM.
 */
function whereDescription(listKey: string): string {
  return (
    `Which ${listKey} rows to return, in the Where vocabulary: a field name against a value or ` +
    `an operator object (${SCALAR_OPERATORS.join(', ')}), a relation against ` +
    `${RELATION_QUANTIFIERS.join('/')}, and AND, OR, NOT`
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- List config generics vary per list
function enabledToolsFor(config: OpenSaasConfig, listConfig: ListConfig<any>) {
  const tools = listConfig.mcp?.tools
  return {
    query: tools?.read ?? config.mcp?.defaultTools?.read ?? true,
    create: tools?.create === true,
    update: tools?.update === true,
    delete: tools?.delete === true,
  }
}

async function handleToolsList(
  config: OpenSaasConfig,
  context: AccessContext,
  session: McpSession,
  procedureTools: readonly McpTool[],
  id?: number | string,
): Promise<Response> {
  const tools: McpTool[] = []

  for (const [listKey, listConfig] of Object.entries(config.lists)) {
    // The tool name stays camelCase: it is the identifier an assistant has
    // already bound to, and renaming it would break every registered client.
    const toolKey = pascalToCamel(listKey)
    if (!(await mcpListReachable(config, listKey, context, { requireReadTool: false }))) continue

    const enabledTools = enabledToolsFor(config, listConfig)
    const permitted = (operation: CrudOperation): boolean =>
      missingScopes(session, requiredCrudScopes(config, listConfig, operation)).length === 0

    if (enabledTools.query && permitted('query')) {
      const fieldsSchema = await generateFieldsProjectionSchema(
        listKey,
        listConfig,
        config,
        context.session,
        context,
      )
      tools.push({
        name: `list_${toolKey}_query`,
        description: `Query ${listKey} records with optional filters`,
        inputSchema: {
          type: 'object',
          properties: {
            where: { type: 'object', description: whereDescription(listKey) },
            take: {
              type: 'number',
              description: 'Number of records to return (max 100; 0 returns no rows)',
            },
            skip: { type: 'number', description: 'Number of records to skip' },
            orderBy: {
              type: 'object',
              description: `Sort order: ${listKey} column names against "asc" or "desc"`,
            },
            fields: fieldsSchema,
          },
        },
      })
    }

    if (enabledTools.create && permitted('create')) {
      // A flat, row-independent `create` denial (`access: { operation: {
      // create: () => false } }`) refuses every call before a row is even
      // considered — the same defect #1163 closed for a denied required
      // field, one level up (#1355). A row-dependent rule (most plausibly one
      // shared with `update`/`delete`) cannot be classified ahead of a real
      // request, so it still advertises the tool.
      const createOperationAccess = listConfig.access?.operation?.create
      const operationClassification = await decideAdvertisement<'allow' | 'deny' | 'row-dependent'>(
        `${listKey}.create`,
        () =>
          classifyRowIndependentCreateAccess(createOperationAccess, {
            session: context.session,
            context,
          }),
        'deny',
        mcpAdvertisement,
        controlFlowPredicateOf(context, config),
      )

      if (operationClassification !== 'deny') {
        const fieldSchemas = await generateFieldSchemas(
          listKey,
          config,
          'create',
          context.session,
          context,
        )
        if (fieldSchemas.deniedRequiredField === null) {
          tools.push({
            name: `list_${toolKey}_create`,
            description: `Create a new ${listKey} record`,
            inputSchema: {
              type: 'object',
              properties: {
                data: {
                  type: 'object',
                  description: 'Record data with the following fields',
                  properties: fieldSchemas.properties,
                  required: fieldSchemas.required,
                },
              },
              required: ['data'],
            },
          })
        }
      }
    }

    if (enabledTools.update && permitted('update')) {
      const fieldSchemas = await generateFieldSchemas(
        listKey,
        config,
        'update',
        context.session,
        context,
      )
      tools.push({
        name: `list_${toolKey}_update`,
        description: `Update an existing ${listKey} record`,
        inputSchema: {
          type: 'object',
          properties: {
            where: {
              type: 'object',
              description: 'Record identifier',
              properties: {
                id: listIdJsonSchema(config, listKey),
              },
              required: ['id'],
            },
            data: {
              type: 'object',
              description: 'Fields to update',
              properties: fieldSchemas.properties,
            },
          },
          required: ['where', 'data'],
        },
      })
    }

    if (enabledTools.delete && permitted('delete')) {
      tools.push({
        name: `list_${toolKey}_delete`,
        description: `Delete a ${listKey} record`,
        inputSchema: {
          type: 'object',
          properties: {
            where: {
              type: 'object',
              description: 'Record identifier',
              properties: {
                id: listIdJsonSchema(config, listKey),
              },
              required: ['id'],
            },
          },
          required: ['where'],
        },
      })
    }

    if (listConfig.mcp?.customTools) {
      for (const customTool of listConfig.mcp.customTools) {
        if (
          missingScopes(session, requiredCustomToolScopes(config, listConfig, customTool)).length >
          0
        )
          continue
        tools.push({
          name: customTool.name,
          description: customTool.description,
          inputSchema: toolInputSchemaToJson(customTool.inputSchema),
        })
      }
    }
  }

  // Tools registered globally by plugins (e.g. the RAG plugin's semantic search)
  for (const pluginTool of getPluginMcpTools(config)) {
    if (missingScopes(session, pluginTool.scopes ?? []).length > 0) continue
    tools.push({
      name: pluginTool.name,
      description: pluginTool.description,
      inputSchema: toolInputSchemaToJson(pluginTool.inputSchema),
    })
  }

  tools.push(...procedureTools)

  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: id ?? null,
      result: { tools },
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    },
  )
}

async function handleToolsCall(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- MCP tool params vary by tool
  params: any,
  session: McpSession,
  config: OpenSaasConfig,
  getContext: (session?: ContextSession) => Promise<AccessContext>,
  id?: number | string,
): Promise<Response> {
  const toolName = params?.name
  const toolArgs = params?.arguments || {}

  if (typeof toolName !== 'string' || !toolName) {
    return new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        id: id ?? null,
        error: { code: -32602, message: 'Invalid params: Tool name required' },
      }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }

  const match = toolName.match(/^list_([a-z][a-zA-Z0-9]*)_(query|create|update|delete)$/)

  if (match) {
    const [, toolKey, operation] = match
    return await handleCrudTool(toolKey, operation, toolArgs, session, config, getContext, id)
  }

  return await handleCustomTool(toolName, toolArgs, session, config, getContext, id)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** `{ connect: { id } }`, and nothing beside either key — the only shape {@link coerceConnectIds} parses. Any other shape is left alone for the write pipeline's own `MalformedRelationInputError` to refuse. */
function connectCriterion(value: unknown): Record<string, unknown> | undefined {
  if (!isPlainObject(value)) return undefined
  const keys = Object.keys(value)
  if (keys.length !== 1 || keys[0] !== 'connect') return undefined
  const criterion = value.connect
  if (!isPlainObject(criterion)) return undefined
  const criterionKeys = Object.keys(criterion)
  if (criterionKeys.length !== 1 || criterionKeys[0] !== 'id') return undefined
  return criterion
}

/**
 * A `data` payload's own `{ connect: { id } }` values, each at the RELATED
 * list's own id type (ADR-0048) — the write half of the same boundary
 * coercion `coerceWhereIds` applies to a `where.id`. The advertised schema
 * (`fieldToJsonSchema`) already tells a well-behaved caller which type to
 * send; this is what refuses a malformed one rather than letting it reach the
 * reachability query as a value the target column cannot hold.
 *
 * Only a field that owns its foreign key can carry `connect` at all (ADR-0050
 * refuses it everywhere else already), so every other field's value is
 * returned unchanged. `null` (clearing the edge) and a value the write
 * pipeline itself refuses (a malformed shape, a second key) both pass through
 * unchanged — this only ever narrows a well-shaped `connect.id`, never widens
 * or replaces a refusal that already exists downstream.
 *
 * Returns `null` when a `connect.id` names a value its related list's id
 * column cannot hold — the caller turns that into the same generic
 * "access denied or record not found" `where.id` already answers with.
 */
function coerceConnectIds(
  data: Record<string, unknown>,
  listKey: string,
  config: OpenSaasConfig,
): Record<string, unknown> | null {
  let coerced: Record<string, unknown> | undefined

  for (const fieldName of Object.keys(data)) {
    const relation = relationFieldOf(config, listKey, fieldName)
    if (relation === undefined || !relation.ownsForeignKey) continue

    const criterion = connectCriterion(data[fieldName])
    if (criterion === undefined) continue

    const parsed = parseListId(config, relation.relatedList, criterion.id)
    if (!parsed.ok) return null

    coerced ??= { ...data }
    coerced[fieldName] = { connect: { id: parsed.value } }
  }

  return coerced ?? data
}

/**
 * Framework-authored errors safe to hand an MCP client verbatim — everything
 * else is an application rule's own internal detail (#1361, #1456).
 * `DatabaseError` (and its `UniqueConstraintViolation`/`SerializationFailure`
 * subclasses) is explicitly documented as carrying a message "safe to show a
 * user" (ADR-0042) — the driver's own text stays on `cause`, never here.
 */
function isSafeMcpError(error: unknown): error is Error {
  return (
    isClientSafeError(error) ||
    error instanceof McpProjectionRefusedError ||
    error instanceof McpWriteRefusedError ||
    error instanceof McpToolError
  )
}

/**
 * Redacts an error raised while serving a CRUD tool behind a generic refusal,
 * logging the real error server-side, unless it's one of the known-safe
 * types. Shared by `query` (whose caller-named `fields` can throw while
 * resolving the projection), `create`/`update` (whose own result runs Field
 * Visibility over the full row exactly like a read does, so the same
 * throwing rule reaches the same code path there too), and `delete` (which
 * skips Field Visibility but shares this same outer catch for whatever else
 * a hook or the database raises).
 */
function redactMcpError(
  error: unknown,
  listKey: string,
  operationLabel: string,
  id?: number | string,
): Response {
  if (isSafeMcpError(error)) {
    return createErrorResultResponse(error.message, id)
  }
  console.error(`[opensaas] MCP ${operationLabel} "${listKey}" failed:`, error)
  return createErrorResultResponse(
    `${operationLabel} on "${listKey}" failed due to an internal error.`,
    id,
  )
}

async function querySingleton(
  listKey: string,
  listConfig: OpenSaasConfig['lists'][string],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Tool arguments vary by operation
  args: any,
  config: OpenSaasConfig,
  context: AccessContext,
  id?: number | string,
): Promise<Response> {
  try {
    const get: unknown = Reflect.get(context.db[listKey] ?? {}, 'get')
    if (typeof get !== 'function') {
      return createSuccessResponse({ items: [], count: 0 }, id)
    }
    let picked: readonly string[] | undefined
    if (args.fields !== undefined) {
      const projection = await resolveFieldsProjection(
        args.fields,
        listKey,
        listConfig,
        config,
        context.session,
        context,
      )
      if (projection.relationNames.length > 0) {
        return createErrorResultResponse(
          `"${listKey}" is a singleton; its relations cannot be selected through "fields".`,
          id,
        )
      }
      picked = projection.selected
    }
    const row: unknown = await get.call(context.db[listKey])
    if (!isPlainObject(row)) return createSuccessResponse({ items: [], count: 0 }, id)
    const item = picked
      ? Object.fromEntries(Object.entries(row).filter(([key]) => picked.includes(key)))
      : row
    return createSuccessResponse({ items: [item], count: 1 }, id)
  } catch (error) {
    return redactMcpError(error, listKey, 'Query', id)
  }
}

async function handleCrudTool(
  toolKey: string,
  operation: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Tool arguments vary by operation
  args: any,
  session: McpSession,
  config: OpenSaasConfig,
  getContext: (session?: ContextSession) => Promise<AccessContext>,
  id?: number | string,
): Promise<Response> {
  const context = await getContext(mcpContextSession(session))
  bindHeldScopes(context, session.scopes ?? [])

  const listEntry = Object.entries(config.lists).find(
    ([candidate]) => pascalToCamel(candidate) === toolKey,
  )
  if (!listEntry) {
    return createErrorResponse(`Unknown tool: list_${toolKey}_${operation}`, id)
  }
  const [listKey, listConfig] = listEntry

  try {
    if (
      !enabledToolsFor(config, listConfig)[operation as 'query' | 'create' | 'update' | 'delete'] ||
      !(await mcpListReachable(config, listKey, context, { requireReadTool: false }))
    ) {
      return createErrorResponse(`Unknown tool: list_${toolKey}_${operation}`, id)
    }
    const missing = missingScopes(
      session,
      requiredCrudScopes(config, listConfig, operation as CrudOperation),
    )
    if (missing.length > 0) {
      return scopeRefusal(`list_${toolKey}_${operation}`, missing, id)
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Result type varies by Prisma operation
    let result: any
    const mayReadBack =
      enabledToolsFor(config, listConfig).query && holdsListScope(config, listKey, context, 'read')
    const writeResult = (row: { id: unknown }) =>
      mayReadBack ? { success: true, item: row } : { success: true, id: row.id }

    switch (operation) {
      case 'query': {
        if (args.take !== undefined && typeof args.take !== 'number') {
          return createErrorResultResponse(`"${listKey}.take" must be a number.`, id)
        }
        if (typeof args.take === 'number' && args.take < 0) {
          return createErrorResultResponse(
            `"${listKey}.take" must not be negative (reverse pagination isn't supported).`,
            id,
          )
        }
        if (args.skip !== undefined && typeof args.skip !== 'number') {
          return createErrorResultResponse(`"${listKey}.skip" must be a number.`, id)
        }
        if (typeof args.skip === 'number' && args.skip < 0) {
          return createErrorResultResponse(`"${listKey}.skip" must not be negative.`, id)
        }

        if (resolveListMembers(config, listKey).singleton) {
          if (isPlainObject(args.where) && Object.keys(args.where).length > 0) {
            return createErrorResultResponse(
              `"${listKey}" is a singleton; it takes no "where".`,
              id,
            )
          }
          return await querySingleton(listKey, listConfig, args, config, context, id)
        }

        let query: SecuredQuery = context.db[listKey]
        let projection: ResolvedFieldsProjection | undefined
        try {
          if (isPlainObject(args.where)) {
            assertWhereWithinLimits(args.where)
            assertWhereReachable(
              args.where,
              config,
              listKey,
              await readableAmong(
                config,
                context,
                whereRelationTargets(args.where, config, listKey),
              ),
            )
            const coercedWhere = coerceWhereIds(
              args.where,
              config,
              listKey,
              await foreignKeyVisibility(config, context.session, context),
            )
            if (coercedWhere === null) {
              return createErrorResultResponse(idBoundaryRefusal('query records'), id)
            }
            query = query.where(whereArgument(coercedWhere, listKey))
          } else if (args.where !== undefined) {
            query = query.where(whereArgument(args.where, listKey))
          }
          if (args.orderBy !== undefined) {
            assertOrderByReachable(
              args.orderBy,
              config,
              listKey,
              await readableAmong(
                config,
                context,
                orderByRelationTargets(args.orderBy, config, listKey),
              ),
            )
            query = query.orderBy(orderByArgument(args.orderBy, listKey))
          }
          if (args.fields !== undefined) {
            projection = await resolveFieldsProjection(
              args.fields,
              listKey,
              listConfig,
              config,
              context.session,
              context,
            )
            query = projection.apply(query)
          }

          if (args.skip !== undefined) query = query.offset(args.skip)
          const rows = await query.limit(Math.min(args.take ?? 10, 100)).all()
          const items = projection ? projection.toWire(rows) : rows

          return createSuccessResponse({ items, count: items.length }, id)
        } catch (error) {
          // A caller-named field's access rule can still throw here — a
          // row-dependent rule cannot be classified ahead of the read
          // (`resolveFieldsProjection` only contains rules for fields the
          // caller did NOT ask for) — and whatever it threw is an internal
          // detail of the application's own rule, not something to hand an
          // external MCP client (#1361).
          return redactMcpError(error, listKey, 'Query', id)
        }
      }

      case 'create': {
        if (!isPlainObject(args.data)) {
          return createErrorResultResponse('`data` must be an object of field values.', id)
        }
        await assertWritableData(args.data, listKey, config, 'create', context.session, context)
        // A `connect.id` naming a value its related list's id column cannot
        // hold answers exactly as a missing row does — the same boundary
        // coercion `where.id` gets below, applied to the write's own edges
        // (ADR-0048, Silent failure).
        const data = coerceConnectIds(args.data, listKey, config)
        if (data === null) {
          return createErrorResultResponse(
            'Failed to create record. Access denied or validation failed.',
            id,
          )
        }
        result = await context.db[listKey].create({ data })
        if (!result) {
          return createErrorResultResponse(
            'Failed to create record. Access denied or validation failed.',
            id,
          )
        }
        return createSuccessResponse(writeResult(result), id)
      }

      case 'update': {
        // A malformed id answers exactly as a missing row does: shape is all
        // the boundary can check, and "no such id" and "not yours" are the
        // same answer everywhere else (ADR-0048, Silent failure).
        const parsed = parseListId(config, listKey, args.where?.id)
        if (!parsed.ok) {
          return createErrorResultResponse(idBoundaryRefusal('update record'), id)
        }
        if (!isPlainObject(args.data)) {
          return createErrorResultResponse('`data` must be an object of field values.', id)
        }
        await assertWritableData(args.data, listKey, config, 'update', context.session, context)
        const data = coerceConnectIds(args.data, listKey, config)
        if (data === null) {
          return createErrorResultResponse(idBoundaryRefusal('update record'), id)
        }
        result = await context.db[listKey].update({
          where: { id: parsed.value },
          data,
        })
        if (!result) {
          return createErrorResultResponse(idBoundaryRefusal('update record'), id)
        }
        return createSuccessResponse(writeResult(result), id)
      }

      case 'delete': {
        const parsed = parseListId(config, listKey, args.where?.id)
        if (!parsed.ok) {
          return createErrorResultResponse(idBoundaryRefusal('delete record'), id)
        }
        result = await context.db[listKey].delete({ where: { id: parsed.value } })
        if (!result) {
          return createErrorResultResponse(idBoundaryRefusal('delete record'), id)
        }
        return createSuccessResponse({ success: true, deletedId: parsed.value }, id)
      }

      default:
        return createErrorResponse(`Unknown operation: ${operation}`, id)
    }
  } catch (error) {
    // A create/update's own returned row runs through Field Visibility
    // exactly like a read does (no `fields`/`.select()` narrows a write's
    // result), so a field whose `read` rule throws reaches here the same way
    // it reaches the query path's own catch above (#1456).
    const operationLabel = operation.charAt(0).toUpperCase() + operation.slice(1)
    return redactMcpError(error, listKey, operationLabel, id)
  }
}

async function handleCustomTool(
  toolName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Custom tool arguments are user-defined
  args: any,
  session: McpSession,
  config: OpenSaasConfig,
  getContext: (session?: ContextSession) => Promise<AccessContext>,
  id?: number | string,
): Promise<Response> {
  // Find the tool: list-level custom tools first, then plugin-registered tools
  const context = await getContext(mcpContextSession(session))
  bindHeldScopes(context, session.scopes ?? [])

  let customTool: McpCustomTool | undefined
  let owningList: ListConfig<any> | undefined // eslint-disable-line @typescript-eslint/no-explicit-any -- List config generics vary per list
  try {
    for (const [ownerKey, listConfig] of Object.entries(config.lists)) {
      const found = listConfig.mcp?.customTools?.find((t) => t.name === toolName)
      if (
        found &&
        (await mcpListReachable(config, ownerKey, context, { requireReadTool: false }))
      ) {
        customTool = found
        owningList = listConfig
        break
      }
    }
  } catch (error) {
    console.error(`[opensaas] MCP custom tool "${toolName}" access check failed:`, error)
    return createErrorResultResponse(
      `Custom tool "${toolName}" failed due to an internal error.`,
      id,
    )
  }
  customTool ??= getPluginMcpTools(config).find((t) => t.name === toolName)

  if (!customTool) {
    return createErrorResponse(`Unknown tool: ${toolName}`, id)
  }

  const missing = missingScopes(
    session,
    owningList
      ? requiredCustomToolScopes(config, owningList, customTool)
      : (customTool.scopes ?? []),
  )
  if (missing.length > 0) return scopeRefusal(toolName, missing, id)

  let input = args
  if (isZodSchema(customTool.inputSchema)) {
    const parsed = customTool.inputSchema.safeParse(args)
    if (!parsed.success) {
      return createErrorResultResponse(`Invalid params: ${parsed.error.message}`, id)
    }
    input = parsed.data
  }

  try {
    const result = await customTool.handler({
      input,
      context,
    })

    return createSuccessResponse(result, id)
  } catch (error) {
    if (error instanceof McpToolError) {
      return createErrorResultResponse(error.message, id)
    }
    return redactMcpError(error, toolName, 'Tool', id)
  }
}

/**
 * `JSON.stringify` replacer rendering a `bigint` (e.g. a `bigInt()` field's
 * value) as a decimal string instead of throwing
 * (`TypeError: Do not know how to serialize a BigInt`). A decimal string is
 * the conventional JSON encoding of a 64-bit integer and is what an MCP
 * client can consume — the field's TypeScript type stays `bigint` in
 * application code (ADR-0029).
 */
function mcpJsonReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value
}

function toToolContent(data: unknown): { type: 'text'; text: string }[] {
  const text = typeof data === 'string' ? data : JSON.stringify(data, mcpJsonReplacer, 2)
  return [{ type: 'text', text }]
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Response data structure is flexible per MCP protocol
function createSuccessResponse(data: any, id?: number | string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: id ?? null,
      result: { content: toToolContent(data) },
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    },
  )
}

/**
 * A dispatched tool that failed — access denial, a thrown engine/database
 * error, or custom-tool input validation. This is a successful JSON-RPC
 * response (HTTP 200, no `error` member): the model that called the tool
 * needs to see the failure in `result` to have any chance of correcting its
 * request, whereas a JSON-RPC `error` object is a protocol-level failure a
 * host may never surface back to it.
 */
function createErrorResultResponse(message: string, id?: number | string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: id ?? null,
      result: { content: toToolContent(message), isError: true },
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    },
  )
}

function createToolResultResponse(result: McpToolResult, id?: number | string): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: id ?? null, result }), {
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Genuine JSON-RPC protocol failures — unknown method, malformed request, unknown tool name. */
function createErrorResponse(message: string, id?: number | string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: id ?? null,
      error: {
        code: -32603,
        message,
      },
    }),
    {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    },
  )
}
