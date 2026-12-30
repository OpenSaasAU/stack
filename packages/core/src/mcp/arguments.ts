import { ValidationError } from '../hooks/index.js'
import {
  RELATION_QUANTIFIERS,
  RELATION_QUANTIFIER_SET,
  SCALAR_OPERATORS,
  SCALAR_OPERATOR_SET,
} from '../secured/operators.js'
import type { McpRelation } from './relation-member.js'
import type {
  OrderBy,
  OrderDirection,
  RelationCondition,
  ScalarOperators,
  Where,
  WhereCondition,
  WhereValue,
} from '../secured/vocabulary.js'

export type WhereScope = {
  listKey: string
  relationOf: (listKey: string, name: string) => McpRelation | undefined
}

const LOGICAL_OPERATORS: ReadonlySet<string> = new Set(['AND', 'OR', 'NOT'])

function malformed(path: string, detail: string): ValidationError {
  return new ValidationError([`Cannot query "${path}" — it ${detail}.`])
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isWhereValue(value: unknown): value is WhereValue {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  )
}

function whereValues(path: string, raw: unknown): readonly WhereValue[] {
  if (!Array.isArray(raw) || !raw.every(isWhereValue)) {
    throw malformed(path, 'takes a list of values')
  }
  return raw
}

/**
 * Rewrite the nested negation agents tend to write, `{ not: { equals: v } }`
 * and `{ not: { in: [...] } }`, into the Where vocabulary's own `{ not: v }`
 * and `{ notIn: [...] }`. Any other nested `not` is left for the operator
 * parser to refuse.
 */
export function flattenNegation(entries: Record<string, unknown>): Record<string, unknown> {
  const negated = entries.not
  if (!isPlainObject(negated)) return entries
  const keys = Object.keys(negated)
  if (keys.length !== 1) return entries
  const { not: _not, ...rest } = entries
  if (keys[0] === 'equals') return { ...rest, not: negated.equals }
  if (keys[0] === 'in' && !Object.hasOwn(rest, 'notIn')) return { ...rest, notIn: negated.in }
  return entries
}

function scalarOperators(path: string, entries: Record<string, unknown>): ScalarOperators {
  const operators: ScalarOperators = {}
  for (const [operator, raw] of Object.entries(flattenNegation(entries))) {
    const at = `${path}.${operator}`
    switch (operator) {
      case 'in':
        operators.in = whereValues(at, raw)
        break
      case 'notIn':
        operators.notIn = whereValues(at, raw)
        break
      case 'contains':
        if (typeof raw !== 'string') throw malformed(at, 'takes a string')
        operators.contains = raw
        break
      default:
        if (!isWhereValue(raw)) {
          throw malformed(
            at,
            operator === 'not'
              ? 'takes a value, { equals: value } or { in: [values] }'
              : 'takes a value',
          )
        }
        if (operator === 'equals') operators.equals = raw
        else if (operator === 'not') operators.not = raw
        else if (operator === 'lt') operators.lt = raw
        else if (operator === 'lte') operators.lte = raw
        else if (operator === 'gt') operators.gt = raw
        else if (operator === 'gte') operators.gte = raw
    }
  }
  return operators
}

function relationCondition(
  path: string,
  entries: Record<string, unknown>,
  scope: WhereScope | undefined,
  relatedList: string | undefined,
): RelationCondition {
  const nestedScope =
    scope !== undefined && relatedList !== undefined
      ? { ...scope, listKey: relatedList }
      : undefined
  const condition: RelationCondition = {}
  for (const [quantifier, nested] of Object.entries(entries)) {
    const at = `${path}.${quantifier}`
    if (!isPlainObject(nested)) throw malformed(at, 'takes a predicate')
    if (quantifier === 'some') condition.some = whereArgument(nested, at, nestedScope)
    else if (quantifier === 'every') condition.every = whereArgument(nested, at, nestedScope)
    else condition.none = whereArgument(nested, at, nestedScope)
  }
  return condition
}

function quoted(names: readonly string[]): string {
  return names.map((name) => `"${name}"`).join(', ')
}

function relationHelp(name: string, relation: McpRelation, foreignKeyColumn: string): string {
  const quantifierForm = `{ ${name}: { some: { … } } }`
  const foreignKeyForm = `{ ${foreignKeyColumn}: { equals: … } }`
  return relation.ownsForeignKey && !relation.many
    ? ` "${name}" is a relation: use ${quantifierForm} or ${foreignKeyForm}.`
    : ` "${name}" is a relation: use ${quantifierForm}.`
}

const TOOL_ARGUMENTS = {
  query: ['where', 'take', 'skip', 'orderBy', 'fields'],
  create: ['data'],
  update: ['where', 'data'],
  delete: ['where'],
} as const

function assertOnlyKeys(path: string, raw: unknown, allowed: readonly string[]): void {
  if (!isPlainObject(raw)) return
  const unknown = Object.keys(raw).filter((key) => !allowed.includes(key))
  if (unknown.length === 0) return
  throw new ValidationError([
    `"${path}" does not accept ${quoted(unknown)} (allowed: ${allowed.join(', ')}).`,
  ])
}

export function assertKnownArguments(
  toolName: string,
  operation: keyof typeof TOOL_ARGUMENTS,
  args: unknown,
): void {
  assertOnlyKeys(toolName, args, TOOL_ARGUMENTS[operation])
  if ((operation === 'update' || operation === 'delete') && isPlainObject(args)) {
    assertOnlyKeys(`${toolName}.where`, args.where, ['id'])
  }
}

function refusedShape(
  path: string,
  name: string,
  keys: readonly string[],
  scope: WhereScope | undefined,
): ValidationError {
  const unknown = keys.filter(
    (key) => !SCALAR_OPERATOR_SET.has(key) && !RELATION_QUANTIFIER_SET.has(key),
  )
  const sets = `(${SCALAR_OPERATORS.join(', ')}; ${RELATION_QUANTIFIERS.join(', ')} on a relation)`
  let detail: string
  if (unknown.length === 0) {
    detail = `mixes scalar operators with relation quantifiers, which cannot share one object ${sets}`
  } else if (unknown.length === keys.length) {
    detail = `has no operator or quantifier named ${quoted(unknown)} ${sets}`
  } else {
    detail = `mixes operators with ${quoted(unknown)}, which is not an operator or quantifier ${sets}`
  }
  const relation = scope?.relationOf(scope.listKey, name)
  let help = ''
  if (relation?.via === 'foreignKey') {
    help = ` "${name}" is a foreign-key column: use { ${name}: { equals: … } }.`
  } else if (relation !== undefined) {
    help = relationHelp(name, relation, `${relation.field}Id`)
  }
  return new ValidationError([`Cannot query "${path}" — it ${detail}.${help}`])
}

function condition(
  path: string,
  name: string,
  raw: unknown,
  scope: WhereScope | undefined,
): WhereCondition | RelationCondition {
  if (isWhereValue(raw)) return raw
  if (!isPlainObject(raw)) {
    throw malformed(path, 'takes a value, an operator object, or a relation quantifier')
  }
  const keys = Object.keys(raw)
  if (keys.every((key) => SCALAR_OPERATOR_SET.has(key))) return scalarOperators(path, raw)
  if (keys.every((key) => RELATION_QUANTIFIER_SET.has(key))) {
    return relationCondition(path, raw, scope, scope?.relationOf(scope.listKey, name)?.relatedList)
  }
  throw refusedShape(path, name, keys, scope)
}

function branches(path: string, raw: unknown, scope: WhereScope | undefined): readonly Where[] {
  const list = Array.isArray(raw) ? raw : [raw]
  return list.map((branch, index) => {
    if (!isPlainObject(branch)) {
      throw malformed(`${path}[${index}]`, 'takes a predicate or a list of predicates')
    }
    return whereArgument(branch, `${path}[${index}]`, scope)
  })
}

/**
 * Decode a `where` tool argument into the Where vocabulary the secured surface
 * takes. `path` names the argument in a refusal — the tool's list, or the
 * relation entry the predicate sits under.
 */
export function whereArgument(raw: unknown, path: string, scope?: WhereScope): Where {
  if (!isPlainObject(raw)) throw malformed(path, 'takes a predicate object')
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [
      key,
      LOGICAL_OPERATORS.has(key)
        ? branches(`${path}.${key}`, value, scope)
        : condition(`${path}.${key}`, key, value, scope),
    ]),
  )
}

function isDirection(value: unknown): value is OrderDirection {
  return value === 'asc' || value === 'desc'
}

/** Decode an `orderBy` tool argument: one sort object, or a list of them. */
export function orderByArgument(raw: unknown, path: string): OrderBy[] {
  const list = Array.isArray(raw) ? raw : [raw]
  return list.map((entry, index) => {
    const at = Array.isArray(raw) ? `${path}[${index}]` : path
    if (!isPlainObject(entry)) throw malformed(at, 'takes a sort object or a list of them')
    return Object.fromEntries(
      Object.entries(entry).map(([column, direction]) => {
        if (!isDirection(direction)) {
          throw malformed(`${at}.${column}`, 'takes the direction "asc" or "desc"')
        }
        return [column, direction]
      }),
    )
  })
}
