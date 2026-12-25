import {
  checkAccess,
  checkCreateAccess,
  InvalidFieldAccessResultError,
  mergeFilters,
  UndefinedAccessFilterError,
} from '@opensaas/stack-core'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { askRule, Unanswerable, withoutConnections, type RuleQuestion } from './access-ask.js'
import { UnwritableAnswerError, underBothClocks, writeOverClocks } from './access-clock.js'
import type { AccessPerson } from './access-people.js'
import { isRecord } from './access-report.js'
import type { AccessAnswerRow, AccessOperation, AccessReport } from './access-report.js'

interface Question {
  list: string
  field: string | null
  operation: AccessOperation
  person: AccessPerson
  rule: RuleQuestion | undefined
}

type Verdict = Pick<AccessAnswerRow, 'answer' | 'filter' | 'reason'>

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

async function constrained(asked: ReturnType<typeof checkAccess>): Promise<unknown> {
  const answer = await asked
  try {
    mergeFilters(undefined, answer)
  } catch (error) {
    if (!(error instanceof UndefinedAccessFilterError)) throw error
    throw new Unanswerable(`returns a filter with no value at ${error.path.join('.')}`)
  }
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
        return people.map((person) => ({ list, field: null, operation, person, rule }))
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
      rows.push({ list, field, operation, person: person.name, ...(await verdictOn(question)) })
    }
    return rows
  })
  return {
    version: 1,
    people: people.map(({ name, description }) => ({ name, description })),
    answers,
  }
}
