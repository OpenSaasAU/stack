import type { AnyExpression, OrderByItem } from '@prisma/orm-family-sql/relational-core'
import type { VectorDistanceFunction } from '../config/types.js'
import type { NearestPlan, OrderPlan, ScalarStep, WherePlan } from './vocabulary.js'
import { unsupportedOperator, unqueryableKey } from './vocabulary.js'

interface ComparisonMember {
  eq(value: unknown): AnyExpression
  neq(value: unknown): AnyExpression
  lt(value: unknown): AnyExpression
  lte(value: unknown): AnyExpression
  gt(value: unknown): AnyExpression
  gte(value: unknown): AnyExpression
  in(values: readonly unknown[]): AnyExpression
  notIn(values: readonly unknown[]): AnyExpression
  isNull(): AnyExpression
  isNotNull(): AnyExpression
  ilike(pattern: string): AnyExpression
  asc(options?: { nulls?: 'first' | 'last' }): OrderByItem
  desc(options?: { nulls?: 'first' | 'last' }): OrderByItem
}

type RelationPredicate = (model: PredicateAccessor) => AnyExpression

interface RelationMember {
  some(predicate: RelationPredicate): AnyExpression
  every(predicate: RelationPredicate): AnyExpression
  none(predicate: RelationPredicate): AnyExpression
}

type AccessorMember = Partial<ComparisonMember & RelationMember>

/** Prisma's model accessor, as the lowering drives it. */
export interface PredicateAccessor {
  [member: string]: AccessorMember | undefined
}

/**
 * The combinators the lowering builds `AND` and `OR` from. Prisma renders an
 * empty `AND` as `TRUE` and an empty `OR` as `FALSE`, which is where the two
 * constants come from.
 */
export interface WhereCombinators {
  and(...exprs: AnyExpression[]): AnyExpression
  or(...exprs: AnyExpression[]): AnyExpression
  not(expr: AnyExpression): AnyExpression
  all(): AnyExpression
}

function lazyImport<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined
  return () => {
    pending ??= load().catch((error: unknown) => {
      pending = undefined
      throw error
    })
    return pending
  }
}

/**
 * Load Prisma's expression combinators. Imported lazily so the package root
 * keeps its static module graph free of `@prisma/orm-postgres`; a secured read
 * cannot run without the ORM anyway, and the terminals that lower a predicate
 * are already async.
 */
export const whereCombinators = lazyImport(async (): Promise<WhereCombinators> => {
  const { and, or, not, all } = await import('@prisma/orm-postgres/orm-client')
  return { and, or, not, all }
})

export function toColumnValue<T>(value: T): T | string {
  return value instanceof Date ? value.toISOString() : value
}

function isUnknownFieldError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ORM.FIELD_UNKNOWN'
}

function memberOf(accessor: PredicateAccessor, listName: string, name: string): AccessorMember {
  try {
    const member = accessor[name]
    if (member === undefined) throw unqueryableKey(listName, name)
    return member
  } catch (error) {
    if (isUnknownFieldError(error)) throw unqueryableKey(listName, name)
    throw error
  }
}

function stepExpression(
  step: ScalarStep,
  member: AccessorMember,
  listName: string,
  column: string,
): AnyExpression {
  const refuse = (operator: string): never => {
    throw unsupportedOperator(listName, column, operator)
  }
  switch (step.op) {
    case 'eq':
      return member.eq?.(toColumnValue(step.value)) ?? refuse('equals')
    case 'neq':
      return member.neq?.(toColumnValue(step.value)) ?? refuse('not')
    case 'lt':
    case 'lte':
    case 'gt':
    case 'gte':
      return member[step.op]?.(toColumnValue(step.value)) ?? refuse(step.op)
    case 'in':
      return member.in?.(step.values.map(toColumnValue)) ?? refuse('in')
    case 'notIn':
      return member.notIn?.(step.values.map(toColumnValue)) ?? refuse('notIn')
    case 'contains':
      return member.ilike?.(step.pattern) ?? refuse('contains')
    case 'isNull':
      return member.isNull?.() ?? refuse('equals')
    case 'isNotNull':
      return member.isNotNull?.() ?? refuse('not')
  }
}

function combine(
  nodes: readonly AnyExpression[],
  empty: () => AnyExpression,
  join: (...exprs: AnyExpression[]) => AnyExpression,
): AnyExpression {
  if (nodes.length === 0) return empty()
  if (nodes.length === 1) return nodes[0]
  return join(...nodes)
}

/**
 * Build the ORM expression for a resolved plan. Synchronous by construction —
 * every access decision was made during resolution — which is what lets a
 * relation quantifier's predicate be a plain lambda.
 */
export function lowerWhere(
  plan: WherePlan,
  accessor: PredicateAccessor,
  ops: WhereCombinators,
): AnyExpression {
  switch (plan.kind) {
    case 'true':
      return ops.all()
    case 'false':
      return ops.or()
    case 'and':
      return combine(
        plan.nodes.map((node) => lowerWhere(node, accessor, ops)),
        () => ops.all(),
        ops.and,
      )
    case 'or':
      return combine(
        plan.nodes.map((node) => lowerWhere(node, accessor, ops)),
        () => ops.or(),
        ops.or,
      )
    case 'not':
      return ops.not(lowerWhere(plan.node, accessor, ops))
    case 'scalar': {
      const member = memberOf(accessor, plan.listName, plan.column)
      return combine(
        plan.steps.map((step) => stepExpression(step, member, plan.listName, plan.column)),
        () => ops.all(),
        ops.and,
      )
    }
    case 'relation': {
      const member = memberOf(accessor, plan.listName, plan.relation)
      const quantifier = member[plan.quantifier]
      if (quantifier === undefined) {
        throw unsupportedOperator(plan.listName, plan.relation, plan.quantifier)
      }
      return quantifier((related) => lowerWhere(plan.node, related, ops))
    }
  }
}

const DISTANCE_TEMPLATES: Record<VectorDistanceFunction, string> = {
  cosine: '{{self}} <=> {{arg0}}',
  l2: '{{self}} <-> {{arg0}}',
  inner_product: '{{self}} <#> {{arg0}}',
}

const FLOAT8_CODEC = 'pg/float8@1'

/** The two places a resolved vector search meets the ORM. */
export interface VectorLowering {
  /** `ORDER BY <column> <op> <vector> ASC` — the ranking. */
  order(plan: NearestPlan, accessor: PredicateAccessor): OrderByItem
  /** `<column> <op> <vector> <= bound` — `minScore`, inside the query. */
  bound(plan: NearestPlan, accessor: PredicateAccessor, distance: number): AnyExpression
}

/**
 * Load the expression builders a vector search needs, lazily, for the reason
 * {@link whereCombinators} is lazy.
 *
 * Known limits: at `8.0.0-rc.12` the pgvector pack registers `cosineDistance`
 * and `cosineSimilarity` on the model accessor and nothing else, so `l2` and
 * `inner_product` have no accessor method to call. All three are therefore
 * built through the ORM's own operation builder against pgvector's operators,
 * one path rather than two. Re-check at GA: if the pack registers the other
 * distances, these become accessor calls (ADR-0045).
 */
export const vectorLowering = lazyImport(async (): Promise<VectorLowering> => {
  const [expression, ast] = await Promise.all([
    import('@prisma/orm-family-sql/relational-core/expression'),
    import('@prisma/orm-postgres/relational-core/ast'),
  ])
  const { buildOperation, codecOf, toExpr, param } = expression
  const { BinaryExpr, OrderByItem: OrderBy } = ast

  const distance = (plan: NearestPlan, accessor: PredicateAccessor): AnyExpression => {
    const member = memberOf(accessor, plan.listName, plan.column)
    const codec = codecOf(member)
    return buildOperation({
      method: 'nearest',
      args: [toExpr(member, codec), toExpr(plan.vector, codec)],
      returns: { codecId: FLOAT8_CODEC, nullable: false },
      lowering: {
        targetFamily: 'sql',
        template: DISTANCE_TEMPLATES[plan.distanceFunction],
      },
    }).buildAst()
  }

  return {
    order: (plan, accessor) => OrderBy.asc(distance(plan, accessor)),
    bound: (plan, accessor, bound) =>
      new BinaryExpr('lte', distance(plan, accessor), param(bound, { codecId: FLOAT8_CODEC })),
  }
})

/** Build one `ORDER BY` item for a resolved sort. */
export function lowerOrder(plan: OrderPlan, accessor: PredicateAccessor): OrderByItem {
  const member = memberOf(accessor, plan.listName, plan.column)
  const options = plan.nulls === undefined ? undefined : { nulls: plan.nulls }
  const item = plan.direction === 'asc' ? member.asc?.(options) : member.desc?.(options)
  if (item === undefined) throw unsupportedOperator(plan.listName, plan.column, plan.direction)
  return item
}
