import type * as z from 'zod'
import {
  DECLARED_FAILURE_CODE_PATTERN,
  FAILURE_STATUS,
  isRefusalStatus,
  isReservedFailureCode,
  PROCEDURE_NAME_PATTERN,
} from './codes.js'
import type { Procedure, ProcedureHostContext, ProcedureRegistry } from './procedure.js'
import type { ProcedureFailure } from './result.js'

/**
 * A call that produced no result from the procedure pipeline. Its `code` is
 * the lower-case `'transport'`, which no procedure failure code can be: those
 * are upper-case.
 *
 * - `'network'`: the request was not answered, was answered with a
 *   redirect, which the client does not follow, or its answer could not be
 *   read. The call may or may not have run.
 * - `'refused'`: the host refused the request before the pipeline ran, and
 *   `message` is its own: an unknown or unexposed name (404), a method other
 *   than `POST` (405), a body over the host's limit (413) or a content type
 *   it does not take (415).
 * - `'malformed'`: an answer arrived that is not the host's: not JSON, or
 *   JSON in neither of its shapes under its status, as a proxy's error page
 *   or a gateway's `{ "error": … }` under a 502 or 504 is. The call may or
 *   may not have run.
 * - `'unsent'`: the client sent nothing, because the input cannot be
 *   serialised as JSON (a circular value, a `bigint`, a throwing `toJSON`)
 *   or the name is not one a host can serve. The call did not run.
 */
export interface ProcedureTransportFailure {
  code: 'transport'
  reason: 'network' | 'refused' | 'malformed' | 'unsent'
  /** The HTTP status, when a response arrived. */
  status?: number
  message: string
}

/**
 * What a call through the client resolves to: the procedure's data, a failure
 * from the pipeline, or a {@link ProcedureTransportFailure}. Switching on
 * `error.code` is exhaustive over the reserved codes, the codes the procedure
 * declares and `'transport'`.
 *
 * @typeParam TData - the procedure's parsed output.
 * @typeParam TCode - the failure codes the procedure declares.
 */
export type ProcedureClientResult<TData, TCode extends string = never> =
  | { success: true; data: TData }
  | { success: false; error: ProcedureFailure<TCode> | ProcedureTransportFailure }

/** The input a caller of `TProcedure` sends: what its input schema accepts. */
export type ProcedureInputOf<TProcedure> =
  TProcedure extends Procedure<infer _C, infer TIn, infer _TOut, infer _TCode>
    ? z.input<TIn>
    : never

/** The data a successful call of `TProcedure` carries. */
export type ProcedureDataOf<TProcedure> =
  TProcedure extends Procedure<infer _C, infer _TIn, infer TOut, infer _TCode>
    ? z.output<TOut>
    : never

/** The failure codes `TProcedure` declares. */
export type ProcedureCodeOf<TProcedure> =
  TProcedure extends Procedure<infer _C, infer _TIn, infer _TOut, infer TCode> ? TCode : never

/** What the client resolves a call of `TProcedure` to. */
export type ProcedureClientResultOf<TProcedure> = ProcedureClientResult<
  ProcedureDataOf<TProcedure>,
  ProcedureCodeOf<TProcedure>
>

/**
 * The arguments after the name: the input, which may be left out only when
 * the procedure's input schema accepts `undefined`.
 */
export type ProcedureCallArgs<TProcedure> =
  undefined extends ProcedureInputOf<TProcedure>
    ? [input?: ProcedureInputOf<TProcedure>]
    : [input: ProcedureInputOf<TProcedure>]

type IsUnion<T, TAll = T> = T extends unknown ? ([TAll] extends [T] ? false : true) : never

declare const unionNameGuard: unique symbol

/**
 * What a call whose name is a union of names must be given in place of its
 * input. Nothing can be, so the call does not compile, and the compiler's
 * message names this type.
 */
export type ProcedureNameIsAUnion =
  'The name is a union of procedure names: narrow it to one procedure before the call' & {
    readonly [unionNameGuard]: never
  }

/**
 * The arguments after `TName`. A name typed as a union of names takes no
 * input that type-checks, and a call over it does not compile with or
 * without one: the input one procedure requires cannot be typed for another,
 * so narrow the name to one procedure first.
 *
 * A generic wrapper over a client constrains its name to
 * {@link ProcedureNameOf} and forwards these arguments, rather than
 * constraining it to `keyof` the registry and typing the input with
 * {@link ProcedureInputOf}, which does not compile:
 *
 * ```typescript
 * const callLogged = <N extends ProcedureNameOf<R>>(name: N, ...args: ProcedureArgsFor<R, N>) =>
 *   call(name, ...args)
 * ```
 */
export type ProcedureArgsFor<TRegistry, TName extends keyof TRegistry> =
  true extends IsUnion<TName>
    ? [nameIsAUnion: ProcedureNameIsAUnion]
    : ProcedureCallArgs<TRegistry[TName]>

/**
 * The names a client of `TRegistry` may call. A registry type that admits any
 * string as a name, as one annotated `ProcedureRegistry<Context>` or a client
 * created without a type argument does, admits none.
 */
export type ProcedureNameOf<TRegistry> = string extends keyof TRegistry
  ? never
  : keyof TRegistry & string

/**
 * Calls a procedure of `TRegistry` by name. The name, the input and the result
 * are typed from the registry, so an unknown name or a renamed input field is
 * a compile error.
 */
export type ProcedureClient<TRegistry extends ProcedureRegistry<ProcedureHostContext>> = <
  TName extends ProcedureNameOf<TRegistry>,
>(
  name: TName,
  ...args: ProcedureArgsFor<TRegistry, TName>
) => Promise<ProcedureClientResultOf<TRegistry[TName]>>

/** Options for {@link createProcedureClient}. */
export interface ProcedureClientOptions {
  /**
   * Where the host is mounted; each call is `POST <baseUrl>/<name>`. Default
   * `/api/procedures`, the host's own default, and a host on the page's own
   * origin needs nothing more.
   *
   * A host on another origin is not reachable with the host alone. Every call
   * is a JSON `POST`, so the browser sends a CORS preflight first, and
   * `createProcedureHandler` answers `OPTIONS` with 405 and sends no
   * `Access-Control-*` headers: the browser blocks the call and it resolves to
   * `'network'`. The application must answer the preflight and add the CORS
   * headers itself (`Access-Control-Allow-Origin` naming this page's origin,
   * `Access-Control-Allow-Credentials: true`, and for the preflight the
   * method and `Content-Type`), in addition to listing this page's origin in
   * the host's `allowedOrigins` and passing `credentials: 'include'`.
   */
  baseUrl?: string
  /**
   * Whether the session cookie is sent. Default `'same-origin'`. `'include'`
   * sends it to another origin, which also needs the CORS headers described
   * under `baseUrl`.
   */
  credentials?: 'same-origin' | 'include'
  /**
   * Sends the request. Default the global `fetch`. It is handed a `Request`
   * whose `redirect` is `'error'`; pass that `Request` on, rather than its URL
   * and options, to keep a redirect from being followed.
   */
  fetch?: (request: Request) => Promise<Response>
}

const DEFAULT_BASE_URL = '/api/procedures'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFieldErrors(value: unknown): boolean {
  if (value === undefined) return true
  return isRecord(value) && Object.values(value).every((message) => typeof message === 'string')
}

function isSuccess<TData>(status: number, body: unknown): body is { success: true; data: TData } {
  return status === 200 && isRecord(body) && body.success === true
}

function isFailure<TCode extends string>(
  status: number,
  body: unknown,
): body is { success: false; error: ProcedureFailure<TCode> } {
  if (!isRecord(body) || body.success !== false) return false
  const { error } = body
  if (!isRecord(error) || typeof error.code !== 'string' || typeof error.message !== 'string') {
    return false
  }
  if (!isFieldErrors(error.fieldErrors)) return false
  if (isReservedFailureCode(error.code)) return status === FAILURE_STATUS[error.code]
  return status === 200 && DECLARED_FAILURE_CODE_PATTERN.test(error.code)
}

function isRefusal(status: number, body: unknown): body is { error: string } {
  return isRefusalStatus(status) && isRecord(body) && typeof body.error === 'string'
}

function transport(
  reason: ProcedureTransportFailure['reason'],
  message: string,
  status?: number,
): { success: false; error: ProcedureTransportFailure } {
  const error: ProcedureTransportFailure = { code: 'transport', reason, message }
  if (status !== undefined) error.status = status
  return { success: false, error }
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== '' ? error.message : fallback
}

async function exchange<TData, TCode extends string>(
  send: (request: Request) => Promise<Response>,
  baseUrl: string,
  name: unknown,
  credentials: 'same-origin' | 'include',
  input: unknown,
): Promise<ProcedureClientResult<TData, TCode>> {
  if (typeof name !== 'string') {
    return transport('unsent', `A ${typeof name} is not a procedure name`)
  }
  if (!PROCEDURE_NAME_PATTERN.test(name)) {
    return transport('unsent', `${JSON.stringify(name)} is not a procedure name`)
  }

  let body: string | undefined
  try {
    body = input === undefined ? undefined : JSON.stringify(input)
  } catch (error) {
    return transport('unsent', messageOf(error, 'The input cannot be serialised as JSON'))
  }

  let response: Response
  let status: number
  try {
    response = await send(
      new Request(`${baseUrl}/${name}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials,
        redirect: 'error',
        body,
      }),
    )
    status = response.status
  } catch (error) {
    return transport('network', messageOf(error, 'The request was not answered'))
  }

  let text: string
  try {
    text = await response.text()
  } catch (error) {
    return transport('network', messageOf(error, 'The response could not be read'), status)
  }

  let answer: unknown
  try {
    answer = JSON.parse(text)
  } catch {
    return transport('malformed', 'The response is not JSON', status)
  }

  if (isSuccess<TData>(status, answer)) return { success: true, data: answer.data }
  if (isFailure<TCode>(status, answer)) return { success: false, error: answer.error }
  if (isRefusal(status, answer)) return transport('refused', answer.error, status)
  return transport('malformed', 'The response is not a procedure result', status)
}

/**
 * A typed client for an application's procedures, for browser code. Give it
 * the **type** of the registry: the import is erased, so the registry, its
 * schemas and everything `run` reaches stay on the server.
 *
 * A call POSTs JSON to the HTTP host and resolves, without throwing, to one of
 * three outcomes: `{ success: true, data }`, a failure from the pipeline
 * (`error.code` a reserved code or one the procedure declares), or a
 * {@link ProcedureTransportFailure} (`error.code` `'transport'`) when the
 * request was not sent or not answered, the host refused it before the
 * pipeline ran, or the answer is not the host's. The status and the shape are
 * checked together: an answer is read as a result only when it has the
 * result's shape under the status the host gives that result, and a refusal
 * only under one of the host's own refusal statuses (404, 405, 413, 415).
 *
 * The request is sent with `redirect: 'error'`, so a redirect is never
 * followed: the platform `fetch` rejects it, and the call resolves to a
 * `'network'` transport failure rather than sending the `POST` again (a 307
 * or 308) or turning it into a `GET` (a 301, 302 or 303). A host behind a
 * redirect needs `baseUrl` set to where it answers.
 *
 * Identity is the session cookie alone. The client sends no `Authorization`
 * header, which the host refuses, and takes no session argument. It sends the
 * input exactly as given: no input is an empty body, which the host reads as
 * `undefined`, so a procedure whose schema requires an object is called with
 * `{}`.
 *
 * The client never retries, `RETRY` included: that code says the transaction
 * rolled back, not that work outside it was undone, and after a `'network'`
 * failure the call may have run. Whether running it again is safe is the
 * caller's decision.
 *
 * The data is typed from the output schema and is not parsed again in the
 * browser; the host has already parsed it. A procedure not exposed to `'web'`
 * is callable in the type and answers as a `'refused'` 404.
 *
 * @typeParam TRegistry - `typeof` the registry object. Declare the registry
 *   with `satisfies ProcedureRegistry<Context>` rather than annotating it, so
 *   each name keeps its own procedure type. A registry type whose names are
 *   any string, an annotated one or none given, leaves no name callable.
 *
 * @example
 * ```typescript
 * 'use client'
 *
 * import { createProcedureClient } from '@opensaas/stack-core/procedures/client'
 * import type { procedures } from '@/lib/procedures'
 *
 * const call = createProcedureClient<typeof procedures>()
 *
 * export async function createPost(title: string): Promise<string> {
 *   const result = await call('createPost', { title })
 *   if (result.success) return result.data.id
 *   if (result.error.code === 'transport') throw new Error('Could not reach the server')
 *   throw new Error(result.error.message)
 * }
 * ```
 */
export function createProcedureClient<TRegistry extends ProcedureRegistry<ProcedureHostContext>>(
  options: ProcedureClientOptions = {},
): ProcedureClient<TRegistry> {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
  const credentials = options.credentials ?? 'same-origin'
  const send = options.fetch ?? ((request: Request) => globalThis.fetch(request))

  return <TName extends ProcedureNameOf<TRegistry>>(
    name: TName,
    ...args: ProcedureArgsFor<TRegistry, TName>
  ) =>
    exchange<ProcedureDataOf<TRegistry[TName]>, ProcedureCodeOf<TRegistry[TName]>>(
      send,
      baseUrl,
      name,
      credentials,
      args[0],
    )
}
