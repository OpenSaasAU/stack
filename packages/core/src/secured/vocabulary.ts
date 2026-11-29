// The Where vocabulary (ADR-0055): the closed predicate grammar the secured
// surface accepts, and the resolution pass that turns a vocabulary value into
// a plan the lowering can build without asking another question. Nothing here
// imports the ORM — the same property that keeps `../filter/` unit-testable.

import type {
  FieldConfig,
  ListConfig,
  OpenSaasConfig,
  TypeInfo,
  VectorColumnDescriptor,
  VectorDistanceFunction,
} from '../config/types.js'
import type { AccessContext, PrismaFilter, Session } from '../access/types.js'
import { assertAccessFilterConstrains, checkAccess } from '../access/engine.js'
import { isFieldReadableForPredicate } from '../access/field-access.js'
import {
  resolveListMember,
  unhandledMember,
  type DeclaredFieldMember,
  type ListMember,
} from '../members/list-members.js'
import { parseListId } from '../contract/id-boundary.js'
import { ValidationError } from '../hooks/index.js'
import {
  WHERE_MAX_LIST_ELEMENTS,
  WHERE_MAX_NODES,
  WHERE_RELATION_MAX_DEPTH,
} from '../access/depth-limits.js'
import { likeContainsPattern } from '../where/like.js'
import {
  VECTOR_DISTANCE_FUNCTIONS,
  isVectorDistanceFunction,
  minScoreToDistanceBound,
} from './vector.js'
import {
  RELATION_QUANTIFIERS,
  RELATION_QUANTIFIER_SET,
  SCALAR_OPERATORS,
  SCALAR_OPERATOR_SET,
  type RelationQuantifier,
} from './operators.js'

export { RELATION_QUANTIFIERS, SCALAR_OPERATORS } from './operators.js'
export type { RelationQuantifier, ScalarOperator } from './operators.js'

/** A value a predicate compares a column against. */
export type WhereValue = string | number | boolean | bigint | Date | null

/**
 * The scalar operators, in the spelling a predicate uses. Several may appear
 * on one column and are ANDed. `equals: null` is `IS NULL` and `not: null` is
 * `IS NOT NULL`; `contains` is case-insensitive and matches its value
 * literally, per-cent signs and underscores included.
 */
export interface ScalarOperators {
  equals?: WhereValue
  not?: WhereValue
  in?: readonly WhereValue[]
  notIn?: readonly WhereValue[]
  lt?: WhereValue
  lte?: WhereValue
  gt?: WhereValue
  gte?: WhereValue
  contains?: string
}

/** One column's condition: a bare value (equality) or the operator object. */
export type WhereCondition = WhereValue | ScalarOperators

/** A relation's condition. Every relation takes the same three quantifiers. */
export interface RelationCondition {
  some?: Where
  every?: Where
  none?: Where
}

/**
 * A predicate over one list, as the engine sees it. Keys are the list's own
 * fields, `AND`/`OR`/`NOT`, or a relation carrying its quantifiers; several
 * keys in one object are ANDed.
 *
 * Loose here on purpose: the per-list shapes live in the generated bundle,
 * which instantiates `ListPredicate` from the emitted contract (ADR-0052).
 */
export interface Where {
  [key: string]: WhereCondition | RelationCondition | Where | readonly Where[] | undefined
}

/** A sort direction, as `orderBy` spells it. */
export type OrderDirection = 'asc' | 'desc'

/** What `orderBy` takes: the list's own scalar columns and a direction. */
export interface OrderBy {
  [column: string]: OrderDirection
}

const LOGICAL_OPERATORS: ReadonlySet<string> = new Set(['AND', 'OR', 'NOT'])

/**
 * A key a caller may not query, for either of the two reasons that must be
 * indistinguishable: the list does not declare it, or the session cannot read
 * it. One message for both, so the refusal is not an existence oracle
 * (ADR-0031).
 */
export function unqueryableKey(listName: string, key: string): ValidationError {
  return new ValidationError([
    `Cannot query "${listName}" — "${key}" is not a queryable field of this list.`,
  ])
}

export function unsupportedOperator(
  listName: string,
  key: string,
  operator: string,
): ValidationError {
  return new ValidationError([
    `Cannot query "${listName}" — "${key}" was given "${operator}", which is not part of the ` +
      `Where vocabulary (${SCALAR_OPERATORS.join(', ')}; ${RELATION_QUANTIFIERS.join(', ')} on a ` +
      `relation; AND, OR, NOT).`,
  ])
}

function malformedCondition(listName: string, key: string, detail: string): ValidationError {
  return new ValidationError([`Cannot query "${listName}" — the predicate on "${key}" ${detail}.`])
}

/**
 * How many Access Filters deep the engine will expand before refusing. A
 * relation key inside an Access Filter re-enters access resolution, so this
 * recursion is the engine's own and ADR-0043's caller-facing depth cap does
 * not bound it. Cycles are caught by name; this is the second bound, for an
 * acyclic chain long enough that it is a configuration mistake rather than a
 * design. Ten is well past any real ownership chain and far short of a stack
 * the process cannot hold.
 */
export const ACCESS_FILTER_MAX_DEPTH = 10

/**
 * An Access Filter that expands into itself, directly or through another
 * list's filter. Refused loudly rather than truncated: a truncated Access
 * Filter is a widened read, so failing closed is the only safe answer.
 */
export class AccessFilterRecursionError extends Error {
  constructor(
    readonly listPath: readonly string[],
    reason: 'cycle' | 'depth',
  ) {
    const chain = listPath.join(' → ')
    super(
      reason === 'cycle'
        ? `The Access Filter on "${listPath[listPath.length - 1]}" is cyclic: expanding it ` +
            `re-enters the same list (${chain}). A relation key inside an Access Filter is ` +
            `expanded into the related list's own filter, so a cycle has no fixed point and the ` +
            `read is refused rather than resolved with a truncated filter. Scope the rule by a ` +
            `column, or break the cycle by returning \`true\`/\`false\` on one side.`
        : `The Access Filter on "${listPath[0]}" expands more than ${ACCESS_FILTER_MAX_DEPTH} ` +
            `lists deep (${chain}). The read is refused rather than resolved with a truncated ` +
            `filter; flatten the chain of relation-scoped access rules.`,
    )
    this.name = 'AccessFilterRecursionError'
  }
}

/**
 * An `undefined` condition is refused rather than dropped. Dropping it widens
 * the read, and the Access Filter is lowered through this same seam: a rule
 * spelled `({ session }) => ({ authorId: session?.userId })` would otherwise
 * match every row for an anonymous caller, which is fail-open (ADR-0022,
 * ADR-0055).
 */
function undefinedCondition(listName: string, key: string): ValidationError {
  return new ValidationError([
    `Cannot query "${listName}" — the predicate on "${key}" is undefined. The Where vocabulary ` +
      `is total: a predicate may only narrow, so a condition that resolved to undefined is ` +
      `refused rather than dropped. An access rule that has nothing to scope by must return ` +
      `\`false\` (deny) or \`true\` (allow) explicitly.`,
  ])
}

/** One resolved comparison on one column. */
export type ScalarStep =
  | { op: 'eq' | 'neq' | 'lt' | 'lte' | 'gt' | 'gte'; value: Exclude<WhereValue, null> }
  | { op: 'in' | 'notIn'; values: readonly WhereValue[] }
  | { op: 'contains'; pattern: string }
  | { op: 'isNull' | 'isNotNull' }

/**
 * A resolved predicate: every key checked, every relation's `query` access
 * already decided. Building the ORM expression from one asks no further
 * questions, which is what lets a relation quantifier's lambda stay
 * synchronous.
 */
export type WherePlan =
  | { kind: 'true' }
  | { kind: 'false' }
  | { kind: 'and'; nodes: readonly WherePlan[] }
  | { kind: 'or'; nodes: readonly WherePlan[] }
  | { kind: 'not'; node: WherePlan }
  | { kind: 'scalar'; listName: string; column: string; steps: readonly ScalarStep[] }
  | {
      kind: 'relation'
      listName: string
      relation: string
      relatedListName: string
      quantifier: RelationQuantifier
      node: WherePlan
    }

/** A resolved sort: one scalar column and a direction. */
export interface OrderPlan {
  listName: string
  column: string
  direction: OrderDirection
}

/** What the resolution pass needs to decide a key. */
export interface ResolveContext {
  listName: string
  listConfig: ListConfig<TypeInfo>
  config: OpenSaasConfig
  session: Session | null
  context: AccessContext
  /**
   * Whether field-level `read` access gates a key. False for the Access
   * Filter — trusted config, authored by the same person who declares the
   * fields — and false under `sudo`, which bypasses access but not the
   * vocabulary.
   */
  checkFieldRead: boolean
  /** Whether a relation quantifier carries the related list's `query` access. */
  applyRelationAccess: boolean
  /**
   * The lists whose Access Filter is currently being expanded, outermost
   * first. Bounds the engine's own recursion — see
   * {@link AccessFilterRecursionError}.
   */
  accessFilterPath: readonly string[]
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isWhereValue(value: unknown): value is WhereValue {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint' ||
    value instanceof Date
  )
}

function comparison(
  listName: string,
  key: string,
  operator: 'lt' | 'lte' | 'gt' | 'gte',
  raw: unknown,
): ScalarStep {
  if (!isWhereValue(raw) || raw === null) {
    throw malformedCondition(listName, key, `takes a value for "${operator}"`)
  }
  return { op: operator, value: raw }
}

function values(
  listName: string,
  key: string,
  operator: string,
  raw: unknown,
): readonly WhereValue[] {
  if (!Array.isArray(raw) || !raw.every(isWhereValue)) {
    throw malformedCondition(listName, key, `takes a list of values for "${operator}"`)
  }
  return raw
}

function resolveScalar(listName: string, key: string, condition: unknown): ScalarStep[] {
  if (isWhereValue(condition)) {
    return condition === null ? [{ op: 'isNull' }] : [{ op: 'eq', value: condition }]
  }
  if (!isPlainObject(condition)) {
    throw malformedCondition(listName, key, 'is neither a value nor an operator object')
  }

  const steps: ScalarStep[] = []
  for (const [operator, raw] of Object.entries(condition)) {
    if (!SCALAR_OPERATOR_SET.has(operator)) throw unsupportedOperator(listName, key, operator)
    if (raw === undefined) throw undefinedCondition(listName, `${key}.${operator}`)
    switch (operator) {
      case 'equals':
        if (raw === null) steps.push({ op: 'isNull' })
        else if (isWhereValue(raw)) steps.push({ op: 'eq', value: raw })
        else throw malformedCondition(listName, key, 'takes a value for "equals"')
        break
      case 'not':
        if (raw === null) steps.push({ op: 'isNotNull' })
        else if (isWhereValue(raw)) steps.push({ op: 'neq', value: raw })
        else throw malformedCondition(listName, key, 'takes a value for "not"')
        break
      case 'in':
        steps.push({ op: 'in', values: values(listName, key, 'in', raw) })
        break
      case 'notIn':
        steps.push({ op: 'notIn', values: values(listName, key, 'notIn', raw) })
        break
      case 'lt':
      case 'lte':
      case 'gt':
      case 'gte':
        steps.push(comparison(listName, key, operator, raw))
        break
      case 'contains':
        if (typeof raw !== 'string') {
          throw malformedCondition(listName, key, 'takes a string for "contains"')
        }
        steps.push({ op: 'contains', pattern: likeContainsPattern(raw) })
        break
    }
  }

  if (steps.length === 0) {
    throw malformedCondition(listName, key, 'names no operator, so it would constrain nothing')
  }
  return steps
}

function parseIdSteps(
  steps: readonly ScalarStep[],
  config: OpenSaasConfig,
  listKey: string,
): ScalarStep[] | null {
  const parsed: ScalarStep[] = []
  for (const step of steps) {
    if (step.op === 'in' || step.op === 'notIn') {
      const ids: WhereValue[] = []
      for (const entry of step.values) {
        const id =
          entry === null ? { ok: true as const, value: null } : parseListId(config, listKey, entry)
        if (id.ok) ids.push(id.value)
      }
      parsed.push({ op: step.op, values: ids })
    } else if ('value' in step) {
      const id = parseListId(config, listKey, step.value)
      if (id.ok) parsed.push({ ...step, value: id.value })
      else if (step.op !== 'neq') return null
    } else {
      parsed.push(step)
    }
  }
  return parsed
}

function branches(listName: string, key: string, value: unknown): readonly unknown[] {
  if (value === undefined) throw undefinedCondition(listName, key)
  if (Array.isArray(value)) return value
  if (isPlainObject(value)) return [value]
  throw malformedCondition(listName, key, 'takes a predicate or a list of predicates')
}

async function resolveBranches(
  listName: string,
  key: string,
  value: unknown,
  ctx: ResolveContext,
): Promise<WherePlan[]> {
  const plans: WherePlan[] = []
  for (const branch of branches(listName, key, value)) {
    if (!isPlainObject(branch)) {
      throw malformedCondition(listName, key, 'takes a predicate or a list of predicates')
    }
    plans.push(await resolveWhere(branch, ctx))
  }
  return plans
}

/**
 * The related list's `query` access, as a plan to AND into whatever names it:
 * a relation quantifier's `EXISTS`, or an include refinement's `where`
 * (ADR-0044). `{ kind: 'false' }` is the never-matching predicate an outright
 * denial lowers to — the empty set, not an error and not an absent key.
 */
export async function resolveRelatedAccessPlan(
  related: { listName: string; listConfig: ListConfig<TypeInfo> },
  ctx: ResolveContext,
): Promise<WherePlan> {
  if (!ctx.applyRelationAccess) return { kind: 'true' }
  const access = await checkAccess(related.listConfig.access?.operation?.query, {
    session: ctx.session,
    context: ctx.context,
  })
  if (access === false) return { kind: 'false' }
  if (access === true) return { kind: 'true' }
  const filter: PrismaFilter = access
  assertAccessFilterConstrains(filter)
  const path = ctx.accessFilterPath
  if (path.includes(related.listName)) {
    throw new AccessFilterRecursionError([...path, related.listName], 'cycle')
  }
  if (path.length >= ACCESS_FILTER_MAX_DEPTH) {
    throw new AccessFilterRecursionError([...path, related.listName], 'depth')
  }
  return await resolveWhere(filter, {
    ...ctx,
    listName: related.listName,
    listConfig: related.listConfig,
    checkFieldRead: false,
    accessFilterPath: [...path, related.listName],
  })
}

async function resolveRelation(
  key: string,
  relatedList: string,
  condition: unknown,
  ctx: ResolveContext,
): Promise<WherePlan> {
  const related = listNamed(ctx, relatedList)
  if (!isPlainObject(condition)) {
    throw malformedCondition(ctx.listName, key, 'takes some, every or none')
  }

  const entries = Object.entries(condition)
  if (entries.length === 0) {
    throw malformedCondition(
      ctx.listName,
      key,
      'names no quantifier, so it would constrain nothing',
    )
  }

  const access = await resolveRelatedAccessPlan(related, ctx)
  const nodes: WherePlan[] = []
  for (const [quantifier, nested] of entries) {
    if (!RELATION_QUANTIFIER_SET.has(quantifier))
      throw unsupportedOperator(ctx.listName, key, quantifier)
    if (nested === undefined) throw undefinedCondition(ctx.listName, `${key}.${quantifier}`)
    if (!isPlainObject(nested)) {
      throw malformedCondition(ctx.listName, `${key}.${quantifier}`, 'takes a predicate')
    }

    // Resolved before the denied-list short circuit below, so a malformed
    // nested predicate is refused whether or not the session may query the
    // related list — otherwise the refusal itself says which lists it may.
    const caller = await resolveWhere(nested, {
      ...ctx,
      listName: related.listName,
      listConfig: related.listConfig,
    })

    // A related list the session cannot query is an empty set, not an error:
    // `some` is false, `none` and `every` are true. That keeps a relation
    // token from distinguishing parent rows by a list the session cannot see.
    if (access.kind === 'false') {
      nodes.push(quantifier === 'some' ? { kind: 'false' } : { kind: 'true' })
      continue
    }

    const scoped = (node: WherePlan): WherePlan =>
      access.kind === 'true' ? node : { kind: 'and', nodes: [node, access] }

    if (quantifier === 'every') {
      // "Every row the caller may SEE also matches", lowered as "no visible
      // row fails the predicate". ANDing the access filter into an `every`
      // body would instead mean "every related row is visible AND matches",
      // which drops a parent for owning a row the caller cannot see — a
      // positive signal about an invisible row (spec #1123, story 10).
      nodes.push({
        kind: 'relation',
        listName: ctx.listName,
        relation: key,
        relatedListName: related.listName,
        quantifier: 'none',
        node: scoped({ kind: 'not', node: caller }),
      })
      continue
    }

    nodes.push({
      kind: 'relation',
      listName: ctx.listName,
      relation: key,
      relatedListName: related.listName,
      quantifier: quantifier === 'some' ? 'some' : 'none',
      node: scoped(caller),
    })
  }
  return nodes.length === 1 ? nodes[0] : { kind: 'and', nodes }
}

/** A list of the config by name, as a {@link ResolveContext} carries one. */
export function listNamed(
  ctx: Pick<ResolveContext, 'config'>,
  listName: string,
): { listName: string; listConfig: ListConfig<TypeInfo> } {
  if (!Object.hasOwn(ctx.config.lists, listName)) {
    throw new Error(`List "${listName}" is not in the config`)
  }
  return { listName, listConfig: ctx.config.lists[listName] }
}

/** The declared field `fieldKey` of the list a {@link ResolveContext} is resolving. */
export function declaredFieldOf(
  ctx: Pick<ResolveContext, 'listConfig'>,
  fieldKey: string,
): FieldConfig {
  return ctx.listConfig.fields[fieldKey]
}

/** The List member `name` on the list being resolved, refused when there is none. */
export function memberOf(name: string, ctx: ResolveContext): ListMember {
  const member = resolveListMember(ctx.config, ctx.listName, name)
  if (member === undefined) throw unqueryableKey(ctx.listName, name)
  return member
}

/** The declared field whose access rules govern a member, wherever it is named. */
export function memberGate(member: ListMember, ctx: ResolveContext): FieldConfig | undefined {
  switch (member.kind) {
    case 'field':
      return member.field
    case 'foreignKey':
    case 'partColumn':
      return declaredFieldOf(ctx, member.field)
    case 'syntheticBackRelation':
      return listNamed(ctx, member.sourceList).listConfig.fields[member.sourceField]
    case 'systemField':
      return undefined
    default:
      return unhandledMember(member)
  }
}

type ForeignKeyRef = { relation: string; relatedList: string }

type PredicateKey =
  | { kind: 'column'; foreignKey: ForeignKeyRef | undefined }
  | { kind: 'relation'; relatedList: string }

function declaredPredicateKey(member: DeclaredFieldMember, ctx: ResolveContext): PredicateKey {
  const { storage } = member
  switch (storage.kind) {
    case 'column':
      return { kind: 'column', foreignKey: undefined }
    case 'columns':
      if (!storage.parts.some((part) => part.name === member.name)) {
        throw unqueryableKey(ctx.listName, member.name)
      }
      return { kind: 'column', foreignKey: undefined }
    case 'relation':
      return { kind: 'relation', relatedList: storage.relatedList }
    case 'computed':
      throw unqueryableKey(ctx.listName, member.name)
    default:
      return unhandledMember(storage)
  }
}

function predicateKeyOf(member: ListMember, ctx: ResolveContext): PredicateKey {
  switch (member.kind) {
    case 'field':
      return declaredPredicateKey(member, ctx)
    case 'foreignKey':
      return {
        kind: 'column',
        foreignKey: { relation: member.field, relatedList: member.relatedList },
      }
    case 'partColumn':
    case 'systemField':
      return { kind: 'column', foreignKey: undefined }
    case 'syntheticBackRelation':
      throw unqueryableKey(ctx.listName, member.name)
    default:
      return unhandledMember(member)
  }
}

async function refuseUnlessReadable(
  key: string,
  gate: FieldConfig | undefined,
  ctx: ResolveContext,
): Promise<void> {
  if (gate?.isFilterable === false) throw unqueryableKey(ctx.listName, key)
  if (!ctx.checkFieldRead || gate === undefined) return
  const readable = await isFieldReadableForPredicate(gate.access, {
    session: ctx.session,
    context: ctx.context,
  })
  if (!readable) throw unqueryableKey(ctx.listName, key)
}

async function resolveKey(key: string, value: unknown, ctx: ResolveContext): Promise<WherePlan> {
  if (value === undefined) throw undefinedCondition(ctx.listName, key)

  const member = memberOf(key, ctx)
  const target = predicateKeyOf(member, ctx)
  await refuseUnlessReadable(key, memberGate(member, ctx), ctx)

  if (target.kind === 'relation') {
    return await resolveRelation(key, target.relatedList, value, ctx)
  }
  let steps = resolveScalar(ctx.listName, key, value)
  if (key === 'id') {
    const parsed = parseIdSteps(steps, ctx.config, ctx.listName)
    if (parsed === null) return { kind: 'false' }
    steps = parsed
  }
  const scalar: WherePlan = { kind: 'scalar', listName: ctx.listName, column: key, steps }
  const scope = await foreignKeyScope(target.foreignKey, ctx)
  if (scope === null) return scalar
  const visible: WherePlan =
    scope.access.kind === 'false'
      ? { kind: 'false' }
      : { kind: 'and', nodes: [scalar, scope.exists] }
  if (!matchesNull(value)) return visible
  return {
    kind: 'or',
    nodes: [visible, { kind: 'not', node: scope.exists }],
  }
}

function matchesNull(value: unknown): boolean {
  if (value === null) return true
  if (!isPlainObject(value)) return false
  if (value.equals === null) return true
  return Array.isArray(value.in) && value.in.includes(null)
}

async function foreignKeyScope(
  foreignKey: ForeignKeyRef | undefined,
  ctx: ResolveContext,
): Promise<{ access: WherePlan; exists: WherePlan } | null> {
  if (!ctx.checkFieldRead || foreignKey === undefined) return null
  const related = listNamed(ctx, foreignKey.relatedList)
  const access = await resolveRelatedAccessPlan(related, ctx)
  if (access.kind === 'true') return null
  return {
    access,
    exists: {
      kind: 'relation',
      listName: ctx.listName,
      relation: foreignKey.relation,
      relatedListName: related.listName,
      quantifier: 'some',
      node: access,
    },
  }
}

async function refuseUnlessForeignKeyVisible(
  key: string,
  foreignKey: ForeignKeyRef | undefined,
  ctx: ResolveContext,
): Promise<void> {
  if ((await foreignKeyScope(foreignKey, ctx)) !== null) throw unqueryableKey(ctx.listName, key)
}

/**
 * Refuse a caller predicate nested deeper than `WHERE_RELATION_MAX_DEPTH`
 * relation quantifiers, or holding more than `WHERE_MAX_NODES` entries.
 * Runs before any access rule is consulted.
 */
export function assertWhereWithinLimits(where: Record<string, unknown>): void {
  let nodes = 0
  let listElements = 0
  const countList = (list: unknown): void => {
    if (!Array.isArray(list)) return
    listElements += list.length
    if (listElements > WHERE_MAX_LIST_ELEMENTS) {
      throw new ValidationError([
        `The where predicate has more than ${WHERE_MAX_LIST_ELEMENTS} elements in its in/notIn lists, the most a query may carry.`,
      ])
    }
  }
  const count = (): void => {
    nodes += 1
    if (nodes > WHERE_MAX_NODES) {
      throw new ValidationError([
        `The where predicate has more than ${WHERE_MAX_NODES} entries, the most a query may carry.`,
      ])
    }
  }
  const walk = (predicate: Record<string, unknown>, depth: number): void => {
    for (const [key, value] of Object.entries(predicate)) {
      count()
      if (LOGICAL_OPERATORS.has(key)) {
        const branches = Array.isArray(value) ? value : [value]
        for (const branch of branches) if (isPlainObject(branch)) walk(branch, depth)
        continue
      }
      if (!isPlainObject(value)) continue
      countList(value.in)
      countList(value.notIn)
      for (const [quantifier, nested] of Object.entries(value)) {
        if (!RELATION_QUANTIFIER_SET.has(quantifier)) continue
        count()
        if (depth + 1 > WHERE_RELATION_MAX_DEPTH) {
          throw new ValidationError([
            `The where predicate nests relations more than ${WHERE_RELATION_MAX_DEPTH} levels deep, the most a query may carry.`,
          ])
        }
        if (isPlainObject(nested)) walk(nested, depth + 1)
      }
    }
  }
  walk(where, 0)
}

/**
 * Resolve one predicate against a list: every key checked against the config
 * and the session, every operator checked against the vocabulary, every
 * relation's `query` access decided. Total or throwing — nothing is dropped,
 * `sudo` included.
 */
export async function resolveWhere(
  where: Record<string, unknown>,
  ctx: ResolveContext,
): Promise<WherePlan> {
  const nodes: WherePlan[] = []
  for (const [key, value] of Object.entries(where)) {
    if (LOGICAL_OPERATORS.has(key)) {
      const resolved = await resolveBranches(ctx.listName, key, value, ctx)
      if (key === 'AND') nodes.push({ kind: 'and', nodes: resolved })
      else if (key === 'OR') nodes.push({ kind: 'or', nodes: resolved })
      else if (Array.isArray(value)) {
        nodes.push({ kind: 'and', nodes: resolved.map((node) => ({ kind: 'not', node })) })
      } else nodes.push({ kind: 'not', node: resolved[0] })
      continue
    }
    nodes.push(await resolveKey(key, value, ctx))
  }
  if (nodes.length === 1) return nodes[0]
  return { kind: 'and', nodes }
}

/**
 * Resolve `orderBy`. Scalar-only: Prisma 8's `orderBy` takes columns, so a
 * relation — and the to-many count that used to be sortable — is refused
 * rather than silently ignored (ADR-0055).
 */
export async function resolveOrderBy(
  orders: readonly OrderBy[],
  ctx: ResolveContext,
): Promise<OrderPlan[]> {
  const plans: OrderPlan[] = []
  for (const order of orders) {
    for (const [key, direction] of Object.entries(order)) {
      if (direction !== 'asc' && direction !== 'desc') {
        throw malformedCondition(ctx.listName, key, 'takes the direction "asc" or "desc"')
      }
      const member = memberOf(key, ctx)
      const target = predicateKeyOf(member, ctx)
      // The read gate runs before the relationship refusal, as `resolveKey`
      // does: a read-denied key must be indistinguishable from one the list
      // does not declare, and "orderBy takes scalar columns only" would
      // otherwise confirm that a read-denied relationship exists (ADR-0031).
      await refuseUnlessReadable(key, memberGate(member, ctx), ctx)
      if (target.kind === 'relation') {
        throw new ValidationError([
          `Cannot order "${ctx.listName}" by "${key}" — orderBy takes scalar columns only.`,
        ])
      }
      await refuseUnlessForeignKeyVisible(key, target.foreignKey, ctx)
      plans.push({ listName: ctx.listName, column: key, direction })
    }
  }
  return plans
}

type ColumnKey =
  | { kind: 'column'; foreignKey: ForeignKeyRef | undefined }
  | { kind: 'relation' }
  | { kind: 'unstored' }

function declaredColumnKey(member: DeclaredFieldMember): ColumnKey {
  const { storage } = member
  switch (storage.kind) {
    case 'column':
      return { kind: 'column', foreignKey: undefined }
    case 'relation':
      return { kind: 'relation' }
    case 'columns':
    case 'computed':
      return { kind: 'unstored' }
    default:
      return unhandledMember(storage)
  }
}

function columnKeyOf(member: ListMember, ctx: ResolveContext): ColumnKey {
  switch (member.kind) {
    case 'field':
      return declaredColumnKey(member)
    case 'foreignKey':
      return {
        kind: 'column',
        foreignKey: { relation: member.field, relatedList: member.relatedList },
      }
    case 'partColumn':
      return { kind: 'unstored' }
    case 'systemField':
      return { kind: 'column', foreignKey: undefined }
    case 'syntheticBackRelation':
      throw unqueryableKey(ctx.listName, member.name)
    default:
      return unhandledMember(member)
  }
}

/** One of the list's own scalar columns, resolved from a caller's key. */
export interface ColumnPlan {
  listName: string
  column: string
}

/**
 * Resolve a bare list of the caller's keys to scalar columns — what
 * `distinct`, `distinctOn` and a cursor's keys name.
 *
 * The read gate runs before the relationship refusal for the reason
 * {@link resolveOrderBy} states: a read-denied key must be indistinguishable
 * from one the list does not declare (ADR-0031).
 */
export async function resolveColumns(
  keys: readonly string[],
  ctx: ResolveContext,
  member: string,
): Promise<ColumnPlan[]> {
  if (keys.length === 0) {
    throw new ValidationError([
      `Cannot ${member} "${ctx.listName}" by no columns — name at least one.`,
    ])
  }
  const plans: ColumnPlan[] = []
  for (const key of keys) {
    const listMember = memberOf(key, ctx)
    const target = columnKeyOf(listMember, ctx)
    await refuseUnlessReadable(key, memberGate(listMember, ctx), ctx)
    if (target.kind === 'relation') {
      throw new ValidationError([
        `Cannot ${member} "${ctx.listName}" by "${key}" — ${member} takes scalar columns only.`,
      ])
    }
    if (target.kind === 'unstored') throw unqueryableKey(ctx.listName, key)
    await refuseUnlessForeignKeyVisible(key, target.foreignKey, ctx)
    plans.push({ listName: ctx.listName, column: key })
  }
  return plans
}

/** What `nearest()` takes beside the field and the query vector. */
export interface NearestOptions {
  /** How many rows to return. Defaults to {@link NEAREST_DEFAULT_LIMIT}. */
  limit?: number
  /** Exclude rows scoring below this, as a bound inside the query. */
  minScore?: number
}

/** A resolved vector search: the column, the measurement and the bounds. */
export interface NearestPlan {
  listName: string
  column: string
  distanceFunction: VectorDistanceFunction
  vector: readonly number[]
  limit: number
  /** The lowered `minScore`, or `null` when it bounds nothing. */
  distanceBound: number | null
}

/** How many rows `nearest()` returns when the caller names no limit. */
export const NEAREST_DEFAULT_LIMIT = 10

function malformedSearch(listName: string, detail: string): ValidationError {
  return new ValidationError([`Cannot search "${listName}" — ${detail}.`])
}

function queryVector(
  fieldKey: string,
  descriptor: VectorColumnDescriptor,
  raw: unknown,
  ctx: ResolveContext,
): readonly number[] {
  if (
    !Array.isArray(raw) ||
    !raw.every((entry) => typeof entry === 'number' && Number.isFinite(entry))
  ) {
    throw malformedSearch(ctx.listName, `"${fieldKey}" takes a query vector of finite numbers`)
  }
  if (raw.length !== descriptor.dimensions) {
    throw malformedSearch(
      ctx.listName,
      `"${fieldKey}" is a ${descriptor.dimensions}-dimension column and the query vector has ` +
        `${raw.length}`,
    )
  }
  return raw
}

function refuseUnlessSearchable(member: ListMember, ctx: ResolveContext): void {
  switch (member.kind) {
    case 'field':
    case 'foreignKey':
    case 'partColumn':
    case 'systemField':
      return
    case 'syntheticBackRelation':
      throw unqueryableKey(ctx.listName, member.name)
    default:
      return unhandledMember(member)
  }
}

/**
 * Resolve a vector search: the field checked against the config and the
 * session, the query vector checked against the column's dimension, and
 * `minScore` lowered to a distance bound.
 *
 * The field's read gate runs before the "not a vector column" refusal, as
 * `resolveKey` and `resolveOrderBy` do: a field the session may not read is
 * refused with the message an undeclared key gets, so the refusal is not an
 * existence oracle (ADR-0031). Requiring read access is itself the leak
 * control — ordering by a vector measures its contents (ADR-0045).
 */
export async function resolveNearest(
  fieldKey: string,
  vector: unknown,
  options: NearestOptions,
  ctx: ResolveContext,
): Promise<NearestPlan> {
  const member = memberOf(fieldKey, ctx)
  refuseUnlessSearchable(member, ctx)
  const gate = memberGate(member, ctx)
  await refuseUnlessReadable(fieldKey, gate, ctx)

  const descriptor = gate?.getVectorColumn?.(fieldKey)
  if (descriptor === undefined) {
    throw malformedSearch(ctx.listName, `"${fieldKey}" is not a vector column`)
  }
  const distanceFunction: unknown = descriptor.distanceFunction
  if (!isVectorDistanceFunction(distanceFunction)) {
    throw malformedSearch(
      ctx.listName,
      `"${fieldKey}" declares the distance function "${String(distanceFunction)}", which is not ` +
        `one of ${VECTOR_DISTANCE_FUNCTIONS.join(', ')}`,
    )
  }

  const limit = options.limit ?? NEAREST_DEFAULT_LIMIT
  if (!Number.isInteger(limit) || limit < 1) {
    throw malformedSearch(ctx.listName, 'limit takes a positive whole number')
  }
  if (options.minScore !== undefined && !Number.isFinite(options.minScore)) {
    throw malformedSearch(ctx.listName, 'minScore takes a finite number')
  }

  return {
    listName: ctx.listName,
    column: descriptor.column,
    distanceFunction,
    vector: queryVector(fieldKey, descriptor, vector, ctx),
    limit,
    distanceBound:
      options.minScore === undefined
        ? null
        : minScoreToDistanceBound(descriptor.distanceFunction, options.minScore),
  }
}
