import type { OpenSaasConfig } from '../config/types.js'
import { REFUSAL_STATUS } from './codes.js'
import type { ProcedureHostContext, ProcedureRegistry } from './procedure.js'
import { FAILURE_STATUS, failure, isReservedFailureCode, type ProcedureResult } from './result.js'
import { DEFAULT_MAX_BODY_BYTES, readBodyWithin } from './body.js'
import { guardReporter, runProcedure, type RawInput } from './run.js'
import { ProcedureHostError, snapshotProcedureRegistry } from './validate.js'
import { webProcedureOf, webSessionOf } from './web-session.js'

/** The session type an application context carries, without its `null`. */
export type SessionOf<C extends ProcedureHostContext> = Exclude<C['session'], null>

/** Options for {@link createProcedureHandler}. */
export interface ProcedureHandlerOptions<C extends ProcedureHostContext> {
  /**
   * The application's procedure registry. Only procedures exposing `'web'`
   * are reachable. Its own enumerable entries are copied and checked when the
   * host is created, and only the copy is served.
   */
  procedures: ProcedureRegistry<C>
  /**
   * The resolved config. Procedure names share one namespace with MCP tools,
   * and with the config the host refuses a procedure named like one of its
   * list custom tools or plugin-registered tools. A config with plugins is a
   * promise, so pass `await config`. Without it only the reserved
   * `list_<list>_<operation>` pattern is refused.
   */
  config?: OpenSaasConfig
  /** The generated `getContext`: called with the resolved session, or with nothing when anonymous. */
  getContext: (session?: SessionOf<C>) => Promise<C>
  /**
   * Resolve the cookie session for a request. Called only when the request
   * carries a `Cookie` header from an allowed origin, with a body-less `GET`
   * copy of the request carrying its URL and headers; a request with no
   * credential is anonymous without asking. Resolving `null` or `undefined`
   * means no session; resolving anything else that is not an object fails
   * the call with `INTERNAL` and is reported to `onUnexpectedError`.
   *
   * The host sets `session.actor` to a human actor carrying the session's
   * `userId` as given, in place of any `actor` the resolved session holds.
   * `userId` must be an own data property (not a getter) of the session holding a non-empty
   * string or a finite number; otherwise the call fails with `INTERNAL` and
   * the cause is reported to `onUnexpectedError`. The session handed to
   * `getContext` is a copy that keeps the resolved object's prototype.
   */
  getSession: (request: Request) => Promise<SessionOf<C> | null | undefined>
  /**
   * The origins a cookie-authenticated request may come from, as absolute
   * URLs (`https://app.example.com`). A request carrying a cookie from any
   * other origin, or from none, is refused.
   */
  allowedOrigins: readonly string[]
  /**
   * Whether the host answers cross-origin calls from `allowedOrigins` itself.
   * Default `false`: the host answers `OPTIONS` with 405 and sends no
   * `Access-Control-*` headers, so a page on another origin is blocked unless
   * the application answers the preflight and adds the headers itself.
   *
   * With `true`, a request whose `Origin` is in `allowedOrigins` is answered
   * with `Access-Control-Allow-Origin` naming that origin,
   * `Access-Control-Allow-Credentials: true` and `Vary: Origin`, and an
   * `OPTIONS` preflight for a procedure exposed to `'web'` is answered 204
   * with `Access-Control-Allow-Methods: POST` and
   * `Access-Control-Allow-Headers: content-type` as well. A request from any
   * other origin, or with no `Origin`, is answered exactly as with `false`,
   * and an unknown or unexposed name is still 404 on every method. Mount the
   * handler for `OPTIONS` as well as `POST`.
   */
  cors?: boolean
  /** The path the routes are mounted under; each procedure is `POST <basePath>/<name>`. Default `/api/procedures`. */
  basePath?: string
  /**
   * The largest request body accepted, in bytes. Default 1 MiB. The body is
   * read only once the access rule has admitted the call.
   */
  maxBodyBytes?: number
  /**
   * Told of every failure the operator should see, with the procedure's name:
   * every error whose message is withheld from the caller, every database
   * failure other than a unique-constraint violation or a serialization
   * failure (the driver's detail is on `error.cause`), and every engine
   * refusal of a payload the procedure itself wrote. Default `console.error`,
   * which is also the fallback when this function throws or returns a promise
   * that rejects.
   */
  onUnexpectedError?: (error: unknown, procedureName: string) => void
}

const DEFAULT_BASE_PATH = '/api/procedures'
const RESPONSE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
}

function json(status: number, body: object, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...RESPONSE_HEADERS, ...headers },
  })
}

const notFound = (): Response => json(REFUSAL_STATUS.NOT_FOUND, { error: 'Not found' })

function statusOf(result: ProcedureResult<unknown, string>): number {
  if (result.success) return 200
  const { code } = result.error
  return isReservedFailureCode(code) ? FAILURE_STATUS[code] : 200
}

function resultResponse(result: ProcedureResult<unknown, string>): Response {
  return json(statusOf(result), result)
}

function defaultUnexpectedError(error: unknown, procedureName: string): void {
  console.error(`Procedure "${procedureName}" failed:`, error)
}

function normaliseBasePath(basePath: string): string {
  if (!basePath.startsWith('/')) {
    throw new ProcedureHostError(
      `createProcedureHandler: basePath "${basePath}" must start with "/".`,
    )
  }
  return basePath.replace(/\/+$/, '')
}

function normaliseOrigins(origins: readonly string[]): ReadonlySet<string> {
  const normalised = new Set<string>()
  for (const origin of origins) {
    let parsed: URL
    try {
      parsed = new URL(origin)
    } catch {
      throw new ProcedureHostError(
        `createProcedureHandler: allowed origin "${origin}" is not an absolute URL.`,
      )
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new ProcedureHostError(
        `createProcedureHandler: allowed origin "${origin}" must be an http(s) origin.`,
      )
    }
    normalised.add(parsed.origin)
  }
  return normalised
}

function corsHeadersFor(origin: string): Record<string, string> {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-credentials': 'true',
    vary: 'Origin',
  }
}

const PREFLIGHT_HEADERS = {
  'access-control-allow-methods': 'POST',
  'access-control-allow-headers': 'content-type',
}

function isJsonContentType(header: string | null): boolean {
  if (header === null) return false
  const mediaType = header.split(';', 1)[0]?.trim().toLowerCase()
  return mediaType === 'application/json'
}

function parseJson(text: string): RawInput {
  if (text === '') return { ok: true, value: undefined }
  try {
    const value: unknown = JSON.parse(text)
    return { ok: true, value }
  } catch {
    return { ok: false }
  }
}

/**
 * A web-standard `Request` → `Response` handler that serves an application's
 * procedures over HTTP: `POST <basePath>/<name>`, JSON in and JSON out. It
 * runs under any framework that speaks the Fetch API.
 *
 * Identity comes from the host alone. A request with no credential is
 * anonymous and the procedure's access rule decides; a request with a cookie
 * must come from an allowed origin and is resolved by `getSession`; a request
 * carrying an `Authorization` header is refused, with or without a cookie.
 * Nothing in the body can supply a session. A resolved session carries a human
 * `actor`, which the host sets itself.
 *
 * A call that reaches the pipeline answers with the result envelope:
 * `{ success: true, data }`, or `{ success: false, error: { code, message,
 * fieldErrors? } }` with `UNAUTHENTICATED` 401, `DENIED` 403,
 * `INVALID_INPUT`/`VALIDATION` 400, `RETRY`/`CONFLICT` 409 and `INTERNAL` 500.
 * A failure the procedure declares is an expected outcome and answers 200
 * with its own code. The host never retries a call: `RETRY` reports that the
 * transaction rolled back and leaves running it again to the caller.
 * An unexpected error's message is passed to `onUnexpectedError` and never to
 * the client. An empty or missing body is `undefined` input, which the input
 * schema accepts or refuses; a body that is not JSON is `INVALID_INPUT`.
 *
 * A transport failure does not use the envelope. It answers
 * `{ error: "<message>" }`, where `error` is a string: 404 for an unknown name
 * or a procedure not exposed to `'web'` (the two are indistinguishable), 405
 * for a method other than `POST` (other than a preflight `cors` answers), 415 for a content type other than
 * `application/json`, and 413 for a body over `maxBodyBytes`. A client should
 * branch on the status before reading `success`.
 *
 * The host refuses, when it is created, a registry it cannot serve safely: a
 * schema that cannot be carried on the wire or accepts open-ended values, a
 * name that clashes with an MCP tool, and a procedure declaring a reserved
 * failure code. See {@link assertProcedureRegistry}. It serves a copy of the
 * registry's own enumerable entries taken then, so a procedure added to the
 * registry afterwards, or a non-enumerable one, answers 404.
 *
 * A page on another origin is served only with `cors: true` and its origin in
 * `allowedOrigins`; see {@link ProcedureHandlerOptions.cors}.
 *
 * @throws {ProcedureHostError} for an invalid option, name, schema or registry entry,
 *   or a procedure declaring a reserved failure code.
 *
 * @example
 * ```typescript
 * // app/api/procedures/[name]/route.ts
 * import { createProcedureHandler } from '@opensaas/stack-core/procedures'
 * import { getContext } from '@/.opensaas/context'
 * import { procedures } from '@/lib/procedures'
 * import { getSession } from '@/lib/auth'
 *
 * export const POST = createProcedureHandler({
 *   procedures,
 *   getContext,
 *   getSession: (request) => getSession(request.headers),
 *   allowedOrigins: [process.env.APP_ORIGIN ?? 'http://localhost:3000'],
 * })
 * ```
 */
export function createProcedureHandler<C extends ProcedureHostContext>(
  options: ProcedureHandlerOptions<C>,
): (request: Request) => Promise<Response> {
  const { getContext, getSession } = options
  const basePath = normaliseBasePath(options.basePath ?? DEFAULT_BASE_PATH)
  const allowedOrigins = normaliseOrigins(options.allowedOrigins)
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
  const onUnexpectedError = guardReporter(options.onUnexpectedError ?? defaultUnexpectedError)
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes <= 0) {
    throw new ProcedureHostError('createProcedureHandler: maxBodyBytes must be a positive integer.')
  }
  const procedures = snapshotProcedureRegistry(options.procedures, { config: options.config })
  const cors = options.cors === true

  const corsOriginOf = (request: Request): string | null => {
    if (!cors) return null
    const origin = request.headers.get('origin')
    return origin !== null && allowedOrigins.has(origin) ? origin : null
  }

  const answer = async (request: Request, corsOrigin: string | null): Promise<Response> => {
    const prefix = `${basePath}/`
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith(prefix)) return notFound()
    const name = pathname.slice(prefix.length, pathname.endsWith('/') ? -1 : undefined)
    const procedure = webProcedureOf(procedures, name)
    if (procedure === undefined) return notFound()

    if (request.method === 'OPTIONS' && corsOrigin !== null) {
      return new Response(null, { status: 204, headers: PREFLIGHT_HEADERS })
    }

    if (request.method !== 'POST')
      return json(
        REFUSAL_STATUS.METHOD_NOT_ALLOWED,
        { error: 'Method not allowed' },
        { allow: 'POST' },
      )

    if (request.headers.has('authorization')) return resultResponse(failure('UNAUTHENTICATED'))

    if (!isJsonContentType(request.headers.get('content-type'))) {
      return json(REFUSAL_STATUS.UNSUPPORTED_MEDIA_TYPE, {
        error: 'Content-Type must be application/json',
      })
    }

    const declaredLength = Number(request.headers.get('content-length') ?? '0')
    if (Number.isFinite(declaredLength) && declaredLength > maxBodyBytes) {
      return json(REFUSAL_STATUS.BODY_TOO_LARGE, { error: 'Request body too large' })
    }

    let session: SessionOf<C> | null = null
    if (request.headers.has('cookie')) {
      const origin = request.headers.get('origin')
      if (origin === null || !allowedOrigins.has(origin)) {
        return resultResponse(failure('DENIED'))
      }
      try {
        session = webSessionOf(
          await getSession(new Request(request.url, { headers: request.headers })),
        )
      } catch (error) {
        onUnexpectedError(error, name)
        return resultResponse(failure('INTERNAL'))
      }
    }

    const transport: { bodyTooLarge?: true } = {}
    const result = await runProcedure<C>({
      name,
      procedure,
      context: () => (session === null ? getContext() : getContext(session)),
      readInput: async () => {
        const body = await readBodyWithin(request, maxBodyBytes)
        if (body === null) {
          transport.bodyTooLarge = true
          return { ok: false }
        }
        return parseJson(body)
      },
      onUnexpectedError,
    })
    if (transport.bodyTooLarge === true) {
      return json(REFUSAL_STATUS.BODY_TOO_LARGE, { error: 'Request body too large' })
    }

    try {
      return resultResponse(result)
    } catch (error) {
      onUnexpectedError(error, name)
      return resultResponse(failure('INTERNAL'))
    }
  }

  return async (request: Request): Promise<Response> => {
    const corsOrigin = corsOriginOf(request)
    const response = await answer(request, corsOrigin)
    if (corsOrigin === null) return response
    for (const [header, value] of Object.entries(corsHeadersFor(corsOrigin))) {
      response.headers.set(header, value)
    }
    return response
  }
}
