import { readFileSync } from 'node:fs'

const LIST_OPERATIONS = ['query', 'create', 'update', 'delete'] as const
const FIELD_OPERATIONS = ['read', 'create', 'update'] as const
const ANSWERS = ['yes', 'no', 'filter', 'no rule', 'needs data'] as const

/** What a rule guards. A list's rules have no `read`, and a field's have no `query` or `delete`. */
export type AccessOperation = (typeof LIST_OPERATIONS)[number] | (typeof FIELD_OPERATIONS)[number]

/** What a rule said: every row, no row, the rows a filter matches, nothing declared, or not known without real data. */
export type AccessAnswerKind = (typeof ANSWERS)[number]

/** One rule asked about one person. `field` is null for a list's own rule. */
export interface AccessAnswerRow {
  list: string
  field: string | null
  operation: AccessOperation
  person: string
  answer: AccessAnswerKind
  /** Set only when `answer` is `filter`. It holds the session values the rule put in it. */
  filter?: Record<string, unknown>
  /** Set only when `answer` is `needs data`. */
  reason?: string
}

/** What `opensaas graph access` writes and `opensaas graph publish --access` sends. */
export interface AccessReport {
  version: 1
  people: { name: string; description: string }[]
  answers: AccessAnswerRow[]
}

export function serialiseAccessReport(report: AccessReport): string {
  return `${JSON.stringify(report, null, 2)}\n`
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function recordWith(value: unknown, known: readonly string[], at: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${at}: must be an object`)
  const unknown = Object.keys(value).find((key) => !known.includes(key))
  if (unknown !== undefined) throw new Error(`${at}: ${unknown} is not a known field`)
  return value
}

function nonEmpty(value: unknown, at: string, field: string): string {
  if (typeof value !== 'string' || value === '') {
    throw new Error(`${at}: ${field} must be a non-empty string`)
  }
  return value
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  at: string,
  field: string,
): T {
  const found = allowed.find((entry) => entry === value)
  if (found === undefined) throw new Error(`${at}: ${field} must be one of ${allowed.join(', ')}`)
  return found
}

function parseAnswer(value: unknown, people: ReadonlySet<string>, at: string): AccessAnswerRow {
  const row = recordWith(
    value,
    ['list', 'field', 'operation', 'person', 'answer', 'filter', 'reason'],
    at,
  )
  const list = nonEmpty(row.list, at, 'list')
  const field = row.field === null ? null : nonEmpty(row.field, at, 'field')
  const operations: readonly AccessOperation[] = field === null ? LIST_OPERATIONS : FIELD_OPERATIONS
  const operation = oneOf(row.operation, operations, at, 'operation')
  const person = nonEmpty(row.person, at, 'person')
  if (!people.has(person)) throw new Error(`${at}: person must be one of the people listed`)
  const answer = oneOf(row.answer, ANSWERS, at, 'answer')
  const { filter, reason } = row
  if (answer === 'filter' ? !isRecord(filter) : filter !== undefined) {
    throw new Error(`${at}: filter must be an object when answer is filter, and absent otherwise`)
  }
  if (
    answer === 'needs data' ? typeof reason !== 'string' || reason === '' : reason !== undefined
  ) {
    throw new Error(
      `${at}: reason must be a non-empty string when answer is needs data, and absent otherwise`,
    )
  }
  return {
    list,
    field,
    operation,
    person,
    answer,
    ...(isRecord(filter) ? { filter } : {}),
    ...(typeof reason === 'string' ? { reason } : {}),
  }
}

/** Read and check a file `opensaas graph access` wrote. Throws naming the file and the entry at fault. */
export function readAccessReport(file: string): AccessReport {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    throw new Error(`${file} could not be read`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(`${file} is not valid JSON`)
  }
  if (
    !isRecord(parsed) ||
    parsed.version !== 1 ||
    !Array.isArray(parsed.people) ||
    !Array.isArray(parsed.answers)
  ) {
    throw new Error(`${file} is not a file \`opensaas graph access\` wrote`)
  }
  const people = parsed.people.map((value: unknown, index) => {
    const at = `${file} person ${index}`
    const person = recordWith(value, ['name', 'description'], at)
    return {
      name: nonEmpty(person.name, at, 'name'),
      description: nonEmpty(person.description, at, 'description'),
    }
  })
  const names = new Set(people.map(({ name }) => name))
  const answers = parsed.answers.map((value: unknown, index) =>
    parseAnswer(value, names, `${file} answer ${index}`),
  )
  return { version: 1, people, answers }
}
