import {
  checkAccess,
  checkCreateAccess,
  InvalidFieldAccessResultError,
  mergeFilters,
  UndefinedAccessFilterError,
} from '@opensaas/stack-core'
import { declaredRoutesOf } from '@opensaas/stack-core/internal'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { askRule, Unanswerable, withoutConnections, type RuleQuestion } from './access-ask.js'
import { UnwritableAnswerError, underBothClocks, writeOverClocks } from './access-clock.js'
import type { AccessPerson } from './access-people.js'
import { isRecord } from './access-report.js'
import { routesInto } from './access-routes.js'
import type { AccessAnswerRow, AccessOperation, AccessReport } from './access-report.js'

interface Question {
  list: string
  field: string | null
  operation: AccessOperation
  person: AccessPerson
  rule: RuleQuestion | undefined
  declared?: ReturnType<typeof declaredRoutesOf>
}

type Verdict = Pick<AccessAnswerRow, 'answer' | 'filter' | 'reason'>
type Routed = Pick<AccessAnswerRow, 'routes'>

const byName = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : a > b ? 1 : 0)

const ROW_OPERATIONS = ['query', 'create', 'update', 'delete'] as const

type ListRules = NonNullable<OpenSaasConfig['lists'][string]['access']>['operation']

function listRule(
  list: string,
  rules: ListRules,
  operation: (typeof ROW_OPERATIONS)[number],
): RuleQuestion | undefined {
  const rule = rules?.[operation]
  if (rule === undefined) return undefined
  if (operation === 'create') {
    return {
      ask: (args) => Reflect.apply(checkCreateAccess, undefined, [list, rule, args]),
      withholds: ['inputData'],
    }
  }
  return {
    ask: (args) => constrained(Reflect.apply(checkAccess, undefined, [rule, args])),
    withholds: operation === 'query' ? [] : ['item'],
  }
}

function assertConstrains(filter: Awaited<ReturnType<typeof checkAccess>>): void {
  try {
    mergeFilters(undefined, filter)
  } catch (error) {
    if (!(error instanceof UndefinedAccessFilterError)) throw error
    throw new Unanswerable(`returns a filter with no value at ${error.path.join('.')}`)
  }
}

async function constrained(asked: ReturnType<typeof checkAccess>): Promise<unknown> {
  const answer = await asked
  assertConstrains(answer)
  return answer
}

const FIELD_OPERATIONS = ['read', 'create', 'update'] as const

const FIELD_WITHHOLDS = {
  read: ['item'],
  create: ['inputData'],
  update: ['item', 'inputData'],
} as const

type FieldRules = OpenSaasConfig['lists'][string]['fields'][string]['access']

async function decided(
  operation: (typeof FIELD_OPERATIONS)[number],
  asked: unknown,
): Promise<boolean> {
  const answer = (await asked) ?? false
  if (typeof answer !== 'boolean') throw new InvalidFieldAccessResultError(operation, answer)
  return answer
}

function fieldRule(
  access: FieldRules,
  operation: (typeof FIELD_OPERATIONS)[number],
): RuleQuestion | undefined {
  if (access?.write === 'hooks' && operation !== 'read') return { ask: () => false, withholds: [] }
  const rule = access?.[operation]
  if (rule === undefined) return undefined
  return {
    ask: (args) => decided(operation, Reflect.apply(rule, undefined, [{ ...args, operation }])),
    withholds: FIELD_WITHHOLDS[operation],
  }
}

function questionsAbout(config: OpenSaasConfig, people: readonly AccessPerson[]): Question[] {
  return Object.entries(config.lists)
    .sort(byName)
    .flatMap(([list, { access, fields }]) => [
      ...ROW_OPERATIONS.flatMap((operation) => {
        const rule = listRule(list, access?.operation, operation)
        const declared =
          operation === 'create' ? undefined : declaredRoutesOf(access?.operation?.[operation])
        return people.map((person) => ({ list, field: null, operation, person, rule, declared }))
      }),
      ...Object.entries(fields)
        .sort(byName)
        .flatMap(([field, { access: fieldAccess }]) =>
          FIELD_OPERATIONS.flatMap((operation) => {
            const rule = fieldRule(fieldAccess, operation)
            return rule === undefined
              ? []
              : people.map((person) => ({ list, field, operation, person, rule }))
          }),
        ),
    ])
}

async function verdictOn({ rule, person }: Question): Promise<Verdict> {
  if (rule === undefined) return { answer: 'no rule' }
  const [early, late] = await underBothClocks(() => askRule(rule, person.session))
  if ('needs' in early) return { answer: 'needs data', reason: early.needs }
  if ('needs' in late) return { answer: 'needs data', reason: late.needs }
  try {
    const answer = writeOverClocks(early.answer, late.answer)
    if (answer === true) return { answer: 'yes' }
    if (answer === false) return { answer: 'no' }
    if (isRecord(answer)) return { answer: 'filter', filter: answer }
    return { answer: 'needs data', reason: 'returns neither yes, no nor a filter' }
  } catch (error) {
    if (!(error instanceof UnwritableAnswerError)) throw error
    return { answer: 'needs data', reason: error.message }
  }
}

async function filtersDeclared(
  declared: (args: { session: unknown }) => unknown,
  session: AccessPerson['session'],
): Promise<unknown[]> {
  const asked = await askRule(
    { ask: ({ session }) => declared({ session }), withholds: [] },
    session,
  )
  if ('needs' in asked) throw new Unanswerable(asked.needs)
  if (!Array.isArray(asked.answer) || !asked.answer.every(isRecord)) {
    throw new Unanswerable('must be a list of filters')
  }
  for (const filter of asked.answer) assertConstrains(filter)
  return asked.answer
}

async function routed(
  { list, operation, person, declared }: Question,
  { answer, filter }: Verdict,
  { lists }: OpenSaasConfig,
): Promise<Routed> {
  const { name, session } = person
  if (filter !== undefined) return { routes: routesInto(lists, list, [filter], session, false) }
  if (answer !== 'needs data' || declared === undefined) return {}
  try {
    const filters = await filtersDeclared(declared, session)
    return filters.length === 0 ? {} : { routes: routesInto(lists, list, filters, session, true) }
  } catch (error) {
    if (!(error instanceof Unanswerable)) throw error
    throw new Error(`The routes declared for ${list}, ${operation}, as ${name}: ${error.message}`, {
      cause: error,
    })
  }
}

/**
 * What each person can do on every list, by asking the config's access rules. A rule that
 * cannot be answered without a row, an input or the database is reported as `needs data`.
 */
export async function reportAccess(
  config: OpenSaasConfig,
  people: readonly AccessPerson[],
): Promise<AccessReport> {
  const answers = await withoutConnections(async () => {
    const rows: AccessAnswerRow[] = []
    for (const question of questionsAbout(config, people)) {
      const { list, field, operation, person } = question
      const verdict = await verdictOn(question)
      const routes = await routed(question, verdict, config)
      rows.push({ list, field, operation, person: person.name, ...verdict, ...routes })
    }
    return rows
  })
  return {
    version: 1,
    people: people.map(({ name, description }) => ({ name, description })),
    answers,
  }
}
