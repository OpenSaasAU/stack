export const MODERN_PROTOCOL_VERSIONS = ['2026-07-28'] as const

export const LEGACY_PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const

export const SUPPORTED_PROTOCOL_VERSIONS = [
  ...MODERN_PROTOCOL_VERSIONS,
  ...LEGACY_PROTOCOL_VERSIONS,
] as const

export const SERVER_INFO = { name: 'opensaas-mcp-server', version: '1.0.0' } as const

const PROTOCOL_VERSION_KEY = 'io.modelcontextprotocol/protocolVersion'
const CLIENT_CAPABILITIES_KEY = 'io.modelcontextprotocol/clientCapabilities'
const SERVER_INFO_KEY = 'io.modelcontextprotocol/serverInfo'

const HEADER_MISMATCH = -32020
const UNSUPPORTED_PROTOCOL_VERSION = -32022
const INVALID_PARAMS = -32602
const METHOD_NOT_FOUND = -32601

const BASE64_SENTINEL = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/

type Id = number | string | undefined

export interface ProtocolRequest {
  method: string
  id?: number | string
  params?: unknown
}

export type ProtocolEra =
  { era: 'legacy' } | { era: 'modern'; version: string } | { era: 'refused'; response: Response }

export function legacyVersionFor(requested: unknown): string {
  return (
    LEGACY_PROTOCOL_VERSIONS.find((version) => version === requested) ?? LEGACY_PROTOCOL_VERSIONS[0]
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function metaOf(params: unknown): Record<string, unknown> | undefined {
  if (!isRecord(params)) return undefined
  const meta = params._meta
  return isRecord(meta) ? meta : undefined
}

function nameOf(params: unknown): unknown {
  return typeof params === 'object' && params !== null && 'name' in params ? params.name : undefined
}

function decodeHeaderValue(value: string): string | null {
  const encoded = BASE64_SENTINEL.exec(value)
  if (encoded === null) return value
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(encoded[1], 'base64'))
  } catch {
    return null
  }
}

function rpcError(
  status: number,
  id: Id,
  code: number,
  message: string,
  data?: Record<string, unknown>,
): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: id ?? null,
      error: { code, message, ...(data === undefined ? {} : { data }) },
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  )
}

function headerMismatch(id: Id, message: string): ProtocolEra {
  return { era: 'refused', response: rpcError(400, id, HEADER_MISMATCH, message) }
}

/**
 * Which protocol era a request speaks. A request whose `_meta` names a
 * protocol version, or a `server/discover`, is modern (2026-07-28 and later)
 * and is validated against its mirrored HTTP headers; anything else is served
 * as the legacy, `initialize`-based protocol.
 */
export function protocolEraOf(request: Request, body: ProtocolRequest): ProtocolEra {
  const meta = metaOf(body.params)
  const version = meta?.[PROTOCOL_VERSION_KEY]
  if (version === undefined && body.method !== 'server/discover') return { era: 'legacy' }

  if (typeof version !== 'string') {
    return {
      era: 'refused',
      response: rpcError(
        400,
        body.id,
        INVALID_PARAMS,
        `Invalid params: _meta["${PROTOCOL_VERSION_KEY}"] is required`,
      ),
    }
  }

  const header = request.headers.get('mcp-protocol-version')
  if (header === null)
    return headerMismatch(body.id, 'Header mismatch: MCP-Protocol-Version is missing')
  if (header !== version) {
    return headerMismatch(
      body.id,
      `Header mismatch: MCP-Protocol-Version header value '${header}' does not match body value '${version}'`,
    )
  }

  if (!MODERN_PROTOCOL_VERSIONS.some((supported) => supported === version)) {
    return {
      era: 'refused',
      response: rpcError(
        400,
        body.id,
        UNSUPPORTED_PROTOCOL_VERSION,
        'Unsupported protocol version',
        {
          supported: [...SUPPORTED_PROTOCOL_VERSIONS],
          requested: version,
        },
      ),
    }
  }

  const capabilities = meta?.[CLIENT_CAPABILITIES_KEY]
  if (!isRecord(capabilities)) {
    return {
      era: 'refused',
      response: rpcError(
        400,
        body.id,
        INVALID_PARAMS,
        `Invalid params: _meta["${CLIENT_CAPABILITIES_KEY}"] is required`,
      ),
    }
  }

  const methodHeader = request.headers.get('mcp-method')
  if (methodHeader === null)
    return headerMismatch(body.id, 'Header mismatch: Mcp-Method is missing')
  if (methodHeader !== body.method) {
    return headerMismatch(
      body.id,
      `Header mismatch: Mcp-Method header value '${methodHeader}' does not match body value '${body.method}'`,
    )
  }

  if (body.method === 'tools/call') {
    const nameHeader = request.headers.get('mcp-name')
    if (nameHeader === null) return headerMismatch(body.id, 'Header mismatch: Mcp-Name is missing')
    const decoded = decodeHeaderValue(nameHeader)
    const name = nameOf(body.params)
    if (decoded === null || decoded !== name) {
      return headerMismatch(
        body.id,
        `Header mismatch: Mcp-Name header value '${nameHeader}' does not match body value '${String(name)}'`,
      )
    }
  }

  return { era: 'modern', version }
}

export function methodNotFound(id: Id, era: 'legacy' | 'modern'): Response {
  return rpcError(era === 'modern' ? 404 : 400, id, METHOD_NOT_FOUND, 'Method not found')
}

export function discoverResponse(id: Id, instructions: string | undefined): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      id: id ?? null,
      result: {
        resultType: 'complete',
        supportedVersions: [...SUPPORTED_PROTOCOL_VERSIONS],
        capabilities: { tools: {} },
        _meta: { [SERVER_INFO_KEY]: SERVER_INFO },
        ...(instructions ? { instructions } : {}),
        ttlMs: 0,
        cacheScope: 'private',
      },
    }),
    { headers: { 'Content-Type': 'application/json' } },
  )
}

/**
 * Restates a legacy-shaped response for a modern request: every result
 * carries `resultType` and the server's identity, and a `tools/list` result
 * is marked as cacheable only for this authorization context, since the tools
 * it lists depend on the session.
 */
export async function asModernResponse(response: Response, method: string): Promise<Response> {
  if (!(response.headers.get('Content-Type') ?? '').includes('application/json')) return response
  const body: unknown = await response.json()
  if (!isRecord(body) || !isRecord(body.result)) {
    return new Response(JSON.stringify(body), {
      status: response.status,
      headers: response.headers,
    })
  }
  const result = body.result
  const meta = isRecord(result._meta) ? result._meta : {}
  const restated = {
    ...body,
    result: {
      ...result,
      resultType: 'complete',
      _meta: { ...meta, [SERVER_INFO_KEY]: SERVER_INFO },
      ...(method === 'tools/list' ? { ttlMs: 0, cacheScope: 'private' } : {}),
    },
  }
  return new Response(JSON.stringify(restated), {
    status: response.status,
    headers: response.headers,
  })
}
