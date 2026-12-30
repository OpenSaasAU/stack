import * as z from 'zod'
import type { ListConfig, OpenSaasConfig, McpCustomTool } from '../config/types.js'
import { assertNoDefaultWriteTools } from '../config/mcp-default-tools.js'
import {
  assertUniqueMcpTools,
  snapshotMcpTools,
  type McpToolSnapshot,
} from '../config/mcp-tool-names.js'
import type { AccessContext } from '../access/types.js'
import { AsyncLocalStorage } from 'node:async_hooks'
import {
  EngineContextUnavailableError,
  engineContextOf,
  type AnyStackContext,
} from '../context/engine-context.js'
import { classifyRowIndependentCreateAccess } from '../access/field-access.js'
import { pascalToCamel } from '../lib/case-utils.js'
import { isClientSafeError } from '../lib/client-safe-error.js'
import { McpToolError } from './tool-error.js'
import {
  asModernResponse,
  discoverResponse,
  legacyVersionFor,
  methodNotFound,
  protocolEraOf,
  SERVER_INFO,
} from './protocol.js'
import type { McpSession, McpSessionProvider } from './types.js'
import { agentActor, isActorClientId, type AgentActor } from '../access/actor.js'
import {
  controlFlowPredicateOf,
  decideAdvertisement,
  rethrowControlFlow,
  type ControlFlowPredicate,
} from '../access/decide-advertisement.js'
import { mcpAdvertisement } from './advertise.js'
import { outputJsonSchema } from './output-json-schema.js'
import type { ProcedureHostContext, ProcedureRegistry } from '../procedures/procedure.js'
import type { SessionOf } from '../procedures/http.js'
import { ProcedureHostError } from '../procedures/validate.js'
import { DEFAULT_MAX_BODY_BYTES, readBodyWithin } from '../procedures/body.js'
import {
  callProcedureTool,
  listedProcedureTools,
  mcpProcedureTools,
  procedureErrorReporter,
  type ListedMcpTool,
  type McpToolInputSchema,
  type McpToolResult,
} from './procedure-tools.js'
import { McpWriteRefusedError, assertWritableData, generateFieldSchemas } from './field-schema.js'
import { resolveListMembers } from '../members/list-members.js'
import { assertListMembersResolve } from '../members/list-members.js'
import { relationFieldOf, relationOf } from './relation-member.js'
import { listIdJsonSchema, parseListId } from '../contract/id-boundary.js'
import { RELATION_QUANTIFIERS, SCALAR_OPERATORS } from '../secured/operators.js'
import type { SecuredQuery } from '../secured/read.js'
import { defaultItem, nonDefaultFieldsNote } from './default-fields.js'
import { pageBound, pageBoundSchema } from './page-bounds.js'
import {
  assertKnownArguments,
  orderByArgument,
  whereArgument,
  type WhereScope,
} from './arguments.js'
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- inputSchema is user-supplied
function toolInputSchemaToJson(inputSchema: any): McpTool['inputSchema'] {
  if (isZodSchema(inputSchema)) {
    const { $schema: _$schema, ...jsonSchema } = z.toJSONSchema(inputSchema)
    return jsonSchema as McpTool['inputSchema']
  }
  return inputSchema as McpTool['inputSchema']
}

function toolOutputSchemaToJson(tool: McpCustomTool): McpToolInputSchema | undefined {
  const declared = tool.outputSchema
  if (declared === undefined) return undefined
  let json: unknown
  if (isZodSchema(declared)) {
    try {
      json = outputJsonSchema(declared)
    } catch (error) {
      console.error(
        `[opensaas] MCP tool "${tool.name}" outputSchema is not JSON-representable:`,
        error,
      )
      return undefined
    }
  } else {
    json = declared
  }
  if (typeof json !== 'object' || json === null || (json as { type?: unknown }).type !== 'object') {
    console.error(`[opensaas] MCP tool "${tool.name}" outputSchema must describe a JSON object`)
    return undefined
  }
  return json as McpToolInputSchema
}

function outputSchemaField(tool: McpCustomTool): Pick<McpTool, 'outputSchema'> {
  const outputSchema = toolOutputSchemaToJson(tool)
  return outputSchema === undefined ? {} : { outputSchema }
}

function structuredResultResponse(
  tool: McpCustomTool,
  result: unknown,
  id?: number | string,
): Response {
  if (toolOutputSchemaToJson(tool) === undefined) return createSuccessResponse(result, id)
  let value = result
  if (isZodSchema(tool.outputSchema)) {
    const parsed = tool.outputSchema.safeParse(result)
    if (!parsed.success) {
      console.error(
        `[opensaas] MCP tool "${tool.name}" returned a result that fails its outputSchema: ${parsed.error.message}`,
      )
      return createErrorResultResponse(`Tool "${tool.name}" returned an invalid result.`, id)
    }
    value = parsed.data
  }
  let structuredContent: unknown
  try {
    structuredContent = JSON.parse(JSON.stringify(value, mcpJsonReplacer))
  } catch {
    structuredContent = undefined
  }
  if (
    typeof structuredContent !== 'object' ||
    structuredContent === null ||
    Array.isArray(structuredContent)
  ) {
    console.error(`[opensaas] MCP tool "${tool.name}" returned a result that is not a JSON object`)
    return createErrorResultResponse(`Tool "${tool.name}" returned an invalid result.`, id)
  }
  return createToolResultResponse(
    {
      content: toToolContent(result),
      structuredContent: structuredContent as Record<string, unknown>,
    },
    id,
  )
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
   * JSON object. The handlers serve a copy of the registry's own enumerable
   * entries taken then, and of the config's plugin tools, so a procedure or
   * plugin tool added afterwards is neither listed nor callable.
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
  const requestControlFlow = new AsyncLocalStorage<{ predicate?: ControlFlowPredicate }>()
  const appContextFor = async (session?: ContextSession): Promise<AnyStackContext> => {
    const appContext = await options.getContext(session)
    const slot = requestControlFlow.getStore()
    if (slot !== undefined) slot.predicate = controlFlowPredicateOfApp(appContext, config)
    return appContext
  }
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

  const mcpTools = snapshotMcpTools(config)
  assertUniqueMcpTools(mcpTools)
  const procedureTools = mcpProcedureTools<McpProcedureContext>(
    options.procedures,
    config,
    mcpTools,
  )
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

    const protocol = protocolEraOf(req, parsed)
    if (protocol.era === 'refused') return protocol.response
    const respond =
      protocol.era === 'modern'
        ? (response: Response) => asModernResponse(response, parsed.method)
        : (response: Response) => Promise.resolve(response)

    const slot: { predicate?: ControlFlowPredicate } = {}
    try {
      return await requestControlFlow.run(slot, async () =>
        respond(await dispatch(parsed, protocol.era, session)),
      )
    } catch (error) {
      rethrowControlFlow(error, slot.predicate ?? config.isFrameworkControlFlow)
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

  const dispatch = async (
    body: RpcEnvelope,
    era: 'legacy' | 'modern',
    session: McpSession,
  ): Promise<Response> => {
    if (era === 'modern' && body.method === 'server/discover') {
      return discoverResponse(body.id, config.mcp?.instructions)
    }

    if (era === 'legacy' && body.method === 'initialize') {
      return handleInitialize(body.params, body.id, config.mcp?.instructions)
    }

    if (era === 'legacy' && body.method === 'notifications/initialized') {
      return new Response(null, { status: 202 })
    }

    if (era === 'legacy' && body.method === 'ping') {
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
      return await handleToolsList(config, context, session, mcpTools, procedureToolList, body.id)
    }

    if (body.method === 'tools/call') {
      const toolName: unknown = body.params?.name
      const procedureTool = typeof toolName === 'string' ? procedureTools.get(toolName) : undefined
      if (procedureTool !== undefined) {
        const args: unknown = body.params?.arguments
        const result = await callProcedureTool(procedureTool, args, {
          config,
          held: session.scopes ?? [],
          context: async () => procedureContextOf(await appContextFor(mcpContextSession(session))),
          report: reportProcedureError,
        })
        return createToolResultResponse(result, body.id)
      }
      return await handleToolsCall(body.params, session, config, mcpTools, getContext, body.id)
    }

    return methodNotFound(body.id, era)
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

type McpTool = ListedMcpTool

export { SUPPORTED_PROTOCOL_VERSIONS } from './protocol.js'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Initialize params are from the client
function handleInitialize(params?: any, id?: number | string, instructions?: string): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: id ?? null,
      result: {
        protocolVersion: legacyVersionFor(params?.protocolVersion),
        capabilities: {
          tools: {},
        },
        serverInfo: SERVER_INFO,
        ...(instructions ? { instructions } : {}),
      },
    }),
    {
      headers: { 'Content-Type': 'application/json' },
    },
  )
}

function whereScope(config: OpenSaasConfig, listKey: string): WhereScope {
  return { listKey, relationOf: (list, name) => relationOf(config, list, name) }
}

function whereDescription(listKey: string): string {
  return (
    `Which ${listKey} rows to return, in the Where vocabulary: a field name against a value or ` +
    `an operator object (${SCALAR_OPERATORS.join(', ')}; not-equals is { "not": value }, ` +
    `and { "not": { "equals": value } } or { "not": { "in": [...] } } are accepted too), ` +
    `a relation against ` +
    `${RELATION_QUANTIFIERS.join('/')} wrapping the related list's predicate ` +
    `(e.g. { "author": { "some": { "id": { "equals": "…" } } } }), and AND, OR, NOT`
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
  mcpTools: McpToolSnapshot,
  procedureTools: readonly McpTool[],
  id?: number | string,
): Promise<Response> {
  const tools: McpTool[] = []

  for (const [listKey, listConfig] of Object.entries(config.lists)) {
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
        description:
          `Query ${listKey} records with optional filters` +
          nonDefaultFieldsNote(config, listKey, fieldsSchema.properties),
        inputSchema: {
          type: 'object',
          properties: {
            where: { type: 'object', description: whereDescription(listKey) },
            take: pageBoundSchema(
              'Number of records to return (default 10, at most 100 are returned; 0 returns no rows)',
            ),
            skip: pageBoundSchema('Number of records to skip'),
            orderBy: {
              type: 'object',
              description: `Sort order: ${listKey} column names against "asc" or "desc"`,
            },
            fields: fieldsSchema,
          },
          additionalProperties: false,
        },
      })
    }

    if (enabledTools.create && permitted('create')) {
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
              additionalProperties: false,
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
              additionalProperties: false,
            },
            data: {
              type: 'object',
              description: 'Fields to update',
              properties: fieldSchemas.properties,
            },
          },
          required: ['where', 'data'],
          additionalProperties: false,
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
              additionalProperties: false,
            },
          },
          required: ['where'],
          additionalProperties: false,
        },
      })
    }

    for (const customTool of mcpTools.listTools.get(listKey) ?? []) {
      if (
        missingScopes(session, requiredCustomToolScopes(config, listConfig, customTool)).length > 0
      )
        continue
      tools.push({
        name: customTool.name,
        description: customTool.description,
        inputSchema: toolInputSchemaToJson(customTool.inputSchema),
        ...outputSchemaField(customTool),
      })
    }
  }

  for (const pluginTool of mcpTools.pluginTools) {
    if (missingScopes(session, pluginTool.scopes ?? []).length > 0) continue
    tools.push({
      name: pluginTool.name,
      description: pluginTool.description,
      inputSchema: toolInputSchemaToJson(pluginTool.inputSchema),
      ...outputSchemaField(pluginTool),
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
  mcpTools: McpToolSnapshot,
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

  return await handleCustomTool(toolName, toolArgs, session, config, mcpTools, getContext, id)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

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

function isSafeMcpError(error: unknown): error is Error {
  return (
    isClientSafeError(error) ||
    error instanceof McpProjectionRefusedError ||
    error instanceof McpWriteRefusedError ||
    error instanceof McpToolError
  )
}

function controlFlowPredicateOfApp(
  appContext: AnyStackContext,
  config: OpenSaasConfig,
): ControlFlowPredicate | undefined {
  try {
    return controlFlowPredicateOf(engineContextOf(appContext), config)
  } catch (error) {
    if (error instanceof EngineContextUnavailableError) return config.isFrameworkControlFlow
    throw error
  }
}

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
      : defaultItem(config, listKey, row)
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
    if (operation !== 'query' && Object.hasOwn(args, 'hookContext')) {
      return createErrorResultResponse(
        '`hookContext` is not an argument of this tool. Only server code may send it.',
        id,
      )
    }
    const toolName = `list_${toolKey}_${operation}`
    const writeResult = (row: { id: unknown }) =>
      mayReadBack
        ? { success: true, item: defaultItem(config, listKey, row) }
        : { success: true, id: row.id }

    switch (operation) {
      case 'query': {
        assertKnownArguments(toolName, 'query', args)
        const take = pageBound(args.take, `${listKey}.take`) ?? 10
        const skip = pageBound(args.skip, `${listKey}.skip`)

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
            query = query.where(whereArgument(coercedWhere, listKey, whereScope(config, listKey)))
          } else if (args.where !== undefined) {
            query = query.where(whereArgument(args.where, listKey, whereScope(config, listKey)))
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

          if (skip !== undefined) query = query.offset(skip)
          const rows = await query.limit(Math.min(take, 100)).all()
          const items = projection
            ? projection.toWire(rows)
            : rows.map((row) => defaultItem(config, listKey, row))

          return createSuccessResponse({ items, count: items.length }, id)
        } catch (error) {
          return redactMcpError(error, listKey, 'Query', id)
        }
      }

      case 'create': {
        assertKnownArguments(toolName, 'create', args)
        if (!isPlainObject(args.data)) {
          return createErrorResultResponse('`data` must be an object of field values.', id)
        }
        await assertWritableData(args.data, listKey, config, 'create', context.session, context)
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
        assertKnownArguments(toolName, 'update', args)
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
        assertKnownArguments(toolName, 'delete', args)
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
  mcpTools: McpToolSnapshot,
  getContext: (session?: ContextSession) => Promise<AccessContext>,
  id?: number | string,
): Promise<Response> {
  const context = await getContext(mcpContextSession(session))
  bindHeldScopes(context, session.scopes ?? [])

  let customTool: McpCustomTool | undefined
  let owningList: ListConfig<any> | undefined // eslint-disable-line @typescript-eslint/no-explicit-any -- List config generics vary per list
  try {
    for (const [ownerKey, tools] of mcpTools.listTools) {
      const listConfig = config.lists[ownerKey]
      const found = tools.find((t) => t.name === toolName)
      if (
        found &&
        listConfig !== undefined &&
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
  customTool ??= mcpTools.pluginTools.find((t) => t.name === toolName)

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

    return structuredResultResponse(customTool, result, id)
  } catch (error) {
    if (error instanceof McpToolError) {
      return createErrorResultResponse(error.message, id)
    }
    return redactMcpError(error, toolName, 'Tool', id)
  }
}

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
