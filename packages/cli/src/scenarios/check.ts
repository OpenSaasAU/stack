import { isRecord } from '../graph/access-report.js'
import { fetchErrorCode } from '../graph/store-request.js'
import type { ScenarioTableRecord } from './tables.js'

const TIMEOUT_MS = 30_000
const ANSWERS = ['unchanged', 'accepted', 'waiting', 'refused'] as const

/** What `opensaas scenarios check` posts. `tables` is empty when `state` is `closed`. */
export interface ScenarioCheckRequest {
  version: 1
  repository: string
  pullRequest: number
  commit: string
  state: 'open' | 'closed'
  tables: ScenarioTableRecord[]
}

/**
 * How a table compares with what was accepted. `unchanged` also covers a table nobody accepted.
 * `accepted`, `waiting` and `refused` are for one that differs, or is gone.
 */
export type ScenarioCheckAnswer = (typeof ANSWERS)[number]

/** One case whose outcome differs. `before` is null when the case is new, `after` when it is gone. */
export interface ScenarioChange {
  /** The case in words, such as `Member, today`. */
  case: string
  before: string | null
  after: string | null
}

/** A store's answer about one table. */
export interface ScenarioTableAnswer {
  name: string
  answer: ScenarioCheckAnswer
  /** Where to accept or refuse the table. Required unless the answer is `unchanged`. */
  link?: string | null
  /** Why it was refused. */
  note?: string | null
  /** Empty or absent when only the wording differs. */
  changes?: ScenarioChange[]
}

/** What a store answers: every table that was sent, and every accepted table that was not. */
export interface ScenarioCheckResponse {
  version: 1
  tables: ScenarioTableAnswer[]
}

/** The store gave no usable answer, so nothing is known about the change. */
export class StoreUnavailableError extends Error {}

function isOutcome(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isChange(value: unknown): value is ScenarioChange {
  return (
    isRecord(value) &&
    typeof value.case === 'string' &&
    isOutcome(value.before) &&
    isOutcome(value.after)
  )
}

function isWebAddress(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  return ['http:', 'https:'].includes(new URL(value).protocol)
}

function isTableAnswer(value: unknown): value is ScenarioTableAnswer {
  if (!isRecord(value) || typeof value.name !== 'string') return false
  const { answer, link, note, changes } = value
  return (
    ANSWERS.some((known) => known === answer) &&
    (answer === 'unchanged' || isWebAddress(link)) &&
    (note === undefined || note === null || typeof note === 'string') &&
    (changes === undefined || (Array.isArray(changes) && changes.every(isChange)))
  )
}

function isResponse(value: unknown): value is ScenarioCheckResponse {
  return (
    isRecord(value) &&
    value.version === 1 &&
    Array.isArray(value.tables) &&
    value.tables.every(isTableAnswer)
  )
}

/** POST a request to the store. Throws a {@link StoreUnavailableError} unless it answers 2xx. */
export async function postCheck(
  url: string,
  token: string,
  request: ScenarioCheckRequest,
): Promise<string> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const body = await response.text()
    if (response.ok) return body
    throw new StoreUnavailableError(`the store answered ${response.status}`)
  } catch (error) {
    if (error instanceof StoreUnavailableError) throw error
    const reason = fetchErrorCode(error) ?? 'the request could not be sent or took too long'
    throw new StoreUnavailableError(reason)
  }
}

/** The answers in a store's reply. Throws unless it answers every table in `sent`. */
export function readAnswers(body: string, sent: readonly string[]): ScenarioTableAnswer[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    parsed = null
  }
  if (!isResponse(parsed)) throw new StoreUnavailableError('its answer could not be read')
  const answered = new Set(parsed.tables.map(({ name }) => name))
  const missing = sent.find((name) => !answered.has(name))
  if (missing !== undefined) {
    throw new StoreUnavailableError(`its answer could not be read: it has none for "${missing}"`)
  }
  return parsed.tables
}
