import type { AccessContext, OrmRow, PrismaFilter, Session } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import { assertAccessFilterConstrains, checkAccess } from '../access/index.js'
import { withOrigin } from '../origin.js'
import {
  lowerOrder,
  lowerWhere,
  vectorLowering,
  whereCombinators,
  type PredicateAccessor,
  type WhereCombinators,
} from './lower.js'
import {
  resolveColumns,
  resolveNearest,
  resolveOrderBy,
  assertWhereWithinLimits,
  resolveWhere,
  unqueryableKey,
  type ColumnPlan,
  type NearestOptions,
  type NearestPlan,
  type NearestVector,
  type OrderBy,
  type OrderPlan,
  type ResolveContext,
  type Where,
  type WherePlan,
} from './vocabulary.js'
import {
  buildIncludeRequest,
  DECLARED_COUNT_BRANCH_KEY,
  DECLARED_ROWS_BRANCH_KEY,
  declaredRelations,
  orderList,
  planLevel,
  resolveIncludes,
  type CombineBranchPlan,
  type IncludePlan,
  type IncludeRequest,
  type PlanLevel,
  type Refinement,
} from './include.js'
import { resolveProjection, type ProjectionPlan } from './select.js'
import {
  collectionFor,
  engineRead,
  identityIn,
  type IncludeBranch,
  type ReadableCollection,
  type ReadBinding,
  type RefinableCollection,
} from './binding.js'
import { declaredBranch } from './declared-branch.js'
import { visibleRows, type VisibleRow, type WrittenRowRead } from './field-visibility.js'
import { aggregations, checkSpec, specKeys, zeroed, type AggregateBuild } from './aggregate.js'
import { distanceToScore, requireVector, vectorDistance } from './vector.js'
import {
  ROW_LOCK_MAX_KEYS,
  RowLockIdentityError,
  RowLockKeyLimitExceededError,
  RowLockUnavailableError,
  type RowLockIdentity,
  type RowLockKey,
  type RowLockLane,
} from './lock.js'
import { ValidationError } from '../hooks/index.js'
import { normalizeDatabaseError } from '../lib/prisma-errors.js'

export { SecuredCollectionMissingError } from './binding.js'
export { AccessFilterRecursionError, ACCESS_FILTER_MAX_DEPTH } from './vocabulary.js'
export { NEAREST_DEFAULT_LIMIT } from './vocabulary.js'
export {
  DuplicateIncludeError,
  InvalidCombineBranchError,
  InvalidRefinementError,
  MultipleCombineRowBranchesError,
  ReducedToOneIncludeError,
  ReservedCombineKeyError,
  UnreducibleRefinementError,
} from './include.js'
export type {
  Refinement,
  RefinementResult,
  SecuredRefinement,
  SecuredReduction,
} from './include.js'
export { RelationSelectError } from './select.js'
export {
  ROW_LOCK_MAX_KEYS,
  RowLockIdentityError,
  RowLockKeyLimitExceededError,
  RowLockLaneUnavailableError,
  RowLockUnavailableError,
} from './lock.js'
export type { RowLockIdentity, RowLockKey, RowLockLane } from './lock.js'
export type { AggregateBuild, AggregateSpec, Aggregations, CountReduction } from './aggregate.js'
export type {
  NearestOptions,
  NearestVector,
  OrderBy,
  OrderDirection,
  OrderNulls,
  OrderSpec,
  RelationCondition,
  ScalarOperators,
  Where,
  WhereCondition,
  WhereValue,
} from './vocabulary.js'
export type { VectorColumnDescriptor, VectorDistanceFunction } from './vector.js'
export { VectorDecodeError } from './vector.js'

/**
 * A composed read: an immutable value carrying the list, the predicates and
 * nothing that can execute unscoped. `where` and `orderBy` return a new value;
 * the terminals are the only way to reach the database.
 *
 * Rows are untyped here for the same reason the rest of the engine's own view
 * is: the per-list shapes live in the generated bundle, which instantiates
 * `SecuredList` from the emitted contract (ADR-0052).
 */
export interface SecuredQuery<TRow = OrmRow> {
  /** Narrow the read. Composes; nothing is enforced until a terminal runs. */
  where(predicate: Where): SecuredQuery<TRow>
  /** Sort the read by the list's own scalar columns. */
  orderBy(order: OrderBy | readonly OrderBy[]): SecuredQuery<TRow>
  /**
   * Reach one hop into a relation, optionally refining the related read. The
   * related list's `query` access rides in as a refinement `where`, so a
   * scoped-away to-one comes back `null` and a to-many `[]` with the key
   * present and the parent row kept.
   */
  include(name: string, refine?: Refinement): SecuredQuery<TRow>
  /**
   * Return exactly these of the list's own fields — including a computed one,
   * which is produced whether or not the columns it reads were named.
   *
   * Replaces any previous call rather than accumulating, and leaves relations
   * this read includes on the row: `select()` narrows this list's columns and
   * `include()` reaches the next list, so the two compose. The engine widens
   * the query behind it — for the declared dependency sets of the computed
   * fields it will return, and for a `read` rule that has to see a row to
   * answer — and strips the difference back out, so the result matches what
   * was named here exactly (ADR-0041, ADR-0051).
   */
  select(...fields: readonly string[]): SecuredQuery<TRow>
  /**
   * At most this many rows. Replaces any previous call rather than
   * accumulating. `first()` is bounded by its own terminal and `nearest()`
   * takes its bound from `options.limit`, so this shapes `all()` alone.
   */
  limit(count: number): SecuredQuery<TRow>
  /**
   * Skip this many rows. Replaces any previous call rather than accumulating.
   * `all()` and `first()` both honour it — `first()` has no offset of its own,
   * so `.offset(10).first()` is the eleventh row. `aggregate()` and
   * `nearest()` refuse it rather than answer a different question.
   */
  offset(count: number): SecuredQuery<TRow>
  /** Collapse rows that agree on every named column. */
  distinct(...fields: string[]): SecuredQuery<TRow>
  /**
   * Keep the first row per distinct key, in the order `orderBy` established —
   * so it requires one.
   */
  distinctOn(...fields: string[]): SecuredQuery<TRow>
  /**
   * Resume from a known position. Every key must name a column the active
   * `orderBy` sorts by, so a cursor cannot seek on an axis the read has no
   * order along — nor on one this session may not read.
   */
  cursor(values: Record<string, unknown>): SecuredQuery<TRow>
  /**
   * Take a row lock on everything `first()` or `all()` is about to return.
   *
   * Two statements: the scoped read resolves operation access, the Access
   * Filter and Field Visibility exactly as any read does, and the engine then
   * locks the identity rows it returned. So the locked set is provably a
   * subset of the readable set, and a row deleted in between locks nothing —
   * `first()` yields `null` and `all()` the surviving subset. `null` therefore
   * means denied-or-vanished, which extends a conflation Silent failure
   * already makes deliberately (ADR-0047).
   *
   * The locked rows are re-read after the lock, under the same predicates and
   * Access Filter, so the row handed back carries its current columns and a row
   * another transaction moved out of scope is dropped. A gate's count is still
   * read in its own statement.
   *
   * `aggregate()` and `nearest()` do not carry it: an aggregate returns no
   * primary keys to lock, and a ranking is not a gate.
   *
   * A transaction is required — a lock taken outside one is released at the
   * end of the statement that took it. On the generated surface this is a
   * compile error rather than a throw: `forUpdate()` is on the
   * transaction-bound builder alone.
   */
  forUpdate(): SecuredQuery<TRow>
  /** Every row this session may see. `[]` when the read is denied. */
  all(): Promise<TRow[]>
  /** The first row this session may see, or `null` — denied or absent alike. */
  first(): Promise<TRow | null>
  /**
   * The rows nearest `vector` by the embedding field's own distance function,
   * scoped exactly as any other read. `[]` when the read is denied.
   *
   * The ranking, the `limit` and the `minScore` bound are all inside one
   * query, alongside the Access Filter — so the top-K is computed over the
   * rows this session may see rather than filtered down afterwards
   * (ADR-0045). Searching requires read access to `field`: ordering by a
   * vector measures its contents, so a session that cannot read it is refused
   * exactly as it would be for a field the list does not declare.
   */
  nearest(
    field: string,
    vector: NearestVector,
    options?: NearestOptions,
  ): Promise<NearestMatch<TRow>[]>
  /**
   * Reduce the read to named aggregates over the rows this session may see:
   * `aggregate((a) => ({ total: a.count() }))`.
   *
   * A count is a Session-relative value, not a property of the table — it is
   * the same scoped read `all()` runs, counted in the database instead of
   * materialised, so it always equals the length of that `all()`. A denied
   * read answers `0` under every key rather than throwing: zero is the empty
   * value of a count's type, and it is indistinguishable from a genuinely
   * empty scoped set (ADR-0041, Silent failure).
   */
  aggregate(build: AggregateBuild): Promise<Record<string, number>>
}

/**
 * One vector-search hit. A wrapper rather than a row, so `item` still matches
 * the caller's selection exactly and the score sits beside it instead of
 * arriving as a field the list does not have (ADR-0045).
 */
export interface NearestMatch<TRow = OrmRow> {
  /** The row, through Field Visibility like any other read. */
  item: TRow
  /**
   * Similarity in the field's own terms; the raw distance is not exposed.
   *
   * The database owns the ordering. This number is the same function
   * recomputed here from the row's own vector, in float64 over a float4
   * column, so at a tie two rows can arrive in an order their scores do not
   * reproduce — do not treat it as the sort key.
   */
  score: number
}

interface DistinctRequest {
  readonly kind: 'all' | 'on'
  readonly fields: readonly string[]
}

interface QueryState {
  readonly predicates: readonly Where[]
  readonly orders: readonly OrderBy[]
  readonly includes: readonly IncludeRequest[]
  readonly fields?: readonly string[]
  readonly limit?: number
  readonly offset?: number
  readonly distincts: readonly DistinctRequest[]
  readonly cursor?: Record<string, unknown>
  readonly lock: boolean
}

interface ReadPlan {
  readonly predicates: readonly WherePlan[]
  readonly orders: readonly OrderPlan[]
  readonly projection: ProjectionPlan
  readonly root: PlanLevel
  readonly limit?: number
  readonly offset?: number
  readonly distinct?: { readonly kind: 'all' | 'on'; readonly columns: readonly ColumnPlan[] }
  readonly cursor?: Record<string, unknown>
  readonly forUpdate?: true
}

type PlanDisposition = 'applied' | 'refused' | 'inapplicable'

type PlanDispositions = {
  readonly [Member in keyof ReadPlan]-?: Member extends 'root'
    ? Exclude<PlanDisposition, 'refused'>
    : PlanDisposition
}

const isProjectable = (columns: readonly string[]): boolean =>
  !columns.some((column) => column in Object.prototype)

function carried(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0
  return value !== undefined
}

function refuseCarried(
  plan: ReadPlan,
  dispositions: PlanDispositions,
  refuse: (members: readonly string[]) => never,
): void {
  const table: Record<string, PlanDisposition> = dispositions
  const refused = Object.entries(plan)
    .filter(([member, value]) => table[member] === 'refused' && carried(value))
    .map(([member]) => member)
  if (refused.length > 0) refuse(refused.sort())
}

type OrderingBinding = Omit<ReadBinding, 'rebindDb' | 'lock'>

function resolveContext(binding: OrderingBinding, secured: boolean): ResolveContext {
  return {
    listName: binding.listName,
    listConfig: binding.listConfig,
    config: binding.config,
    session: binding.context.session,
    context: binding.context,
    checkFieldRead: secured,
    applyRelationAccess: secured,
    accessFilterPath: [],
  }
}

async function resolvePlan(binding: ReadBinding, state: QueryState): Promise<ReadPlan | null> {
  const { listConfig, context } = binding
  const session: Session | null = context.session
  const secured = context._isSudo !== true
  const ctx = resolveContext(binding, secured)

  const access = secured
    ? await checkAccess(listConfig.access?.operation?.query, { session, context })
    : true
  if (access === false) return null

  const predicates: WherePlan[] = []
  for (const predicate of state.predicates) {
    if (binding.whereIsUnlimited !== true) assertWhereWithinLimits(predicate)
    predicates.push(await resolveWhere(predicate, ctx))
  }
  const orders = await resolveOrderBy(state.orders, ctx)
  const projection = await resolveProjection(
    state.fields,
    state.includes.map((request) => request.name),
    ctx,
  )
  const includes = await resolveIncludes(state.includes, ctx, 0, projection.caller)
  const request = onlyDistinct(binding.listName, state.distincts)
  const distinct =
    request === undefined
      ? undefined
      : {
          kind: request.kind,
          columns: await resolveColumns(
            request.fields,
            ctx,
            request.kind === 'on' ? 'distinctOn' : 'distinct',
          ),
        }
  if (distinct?.kind === 'on') {
    requireDistinctOnOrder(binding.listName, distinct.columns, orders)
  }
  const cursor =
    state.cursor === undefined ? undefined : resolveCursor(binding.listName, state.cursor, orders)

  if (access !== true) {
    const filter: PrismaFilter = access
    assertAccessFilterConstrains(filter)
    predicates.push(
      await resolveWhere(filter, {
        ...resolveContext(binding, true),
        checkFieldRead: false,
        accessFilterPath: [binding.listName],
      }),
    )
  }

  return {
    predicates,
    orders,
    projection,
    root: planLevel(ctx, projection.caller, includes),
    limit: state.limit,
    offset: state.offset,
    ...(distinct ? { distinct } : {}),
    ...(cursor ? { cursor } : {}),
    ...(state.lock ? { forUpdate: true as const } : {}),
  }
}

function requireOrder(listName: string, orders: readonly OrderPlan[], member: string): void {
  if (orders.length > 0) return
  throw new ValidationError([
    `Cannot ${member} "${listName}" without an orderBy — it has no order to resume or keep the ` +
      `first row of.`,
  ])
}

function quoted(names: Iterable<string>): string {
  return [...names].map((name) => `"${name}"`).join(', ')
}

function onlyDistinct(
  listName: string,
  requests: readonly DistinctRequest[],
): DistinctRequest | undefined {
  if (requests.length <= 1) return requests[0]
  const composed = requests
    .map(
      (request) =>
        `${request.kind === 'on' ? 'distinctOn' : 'distinct'}(${quoted(request.fields)})`,
    )
    .join(' and ')
  throw new ValidationError([
    `Cannot read "${listName}" through more than one distinct — it composed ${composed}. Name ` +
      `every column in one call instead.`,
  ])
}

function requireDistinctOnOrder(
  listName: string,
  columns: readonly ColumnPlan[],
  orders: readonly OrderPlan[],
): void {
  requireOrder(listName, orders, 'distinctOn')
  const named = new Set(columns.map((column) => column.column))
  const leading = orders.slice(0, named.size).map((order) => order.column)
  if (leading.length === named.size && leading.every((column) => named.has(column))) return
  throw new ValidationError([
    `Cannot distinctOn "${listName}" by ${quoted(named)} — it keeps the first row per key in the ` +
      `order the read established, so the orderBy has to lead with those columns and this one ` +
      `leads with ${quoted(orders.map((order) => order.column))}.`,
  ])
}

function isPlainStructure(value: unknown): boolean {
  if (Array.isArray(value)) return true
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function resolveCursor(
  listName: string,
  values: Record<string, unknown>,
  orders: readonly OrderPlan[],
): Record<string, unknown> {
  requireOrder(listName, orders, 'cursor')
  const sorted = new Set(orders.map((order) => order.column))
  for (const key of Object.keys(values)) {
    if (!sorted.has(key)) throw unqueryableKey(listName, key)
    if (isPlainStructure(values[key])) {
      throw new ValidationError([
        `Cannot page "${listName}" — the cursor value for "${key}" must be a scalar.`,
      ])
    }
  }
  return values
}

function refine(
  collection: RefinableCollection,
  plan: IncludePlan,
  ops: WhereCombinators,
): IncludeBranch {
  let refined = collection
  for (const predicate of plan.predicates) {
    refined = refined.where((model) => lowerWhere(predicate, model, ops))
  }
  if (plan.reduce !== undefined) {
    if (plan.declaredRows === undefined) {
      if (plan.reduce.kind === 'count') return refined.count()
      return refined.combine(combineSpec(refined, plan, plan.reduce.branches, ops))
    }
    const spec: Record<string, IncludeBranch> = {
      [DECLARED_ROWS_BRANCH_KEY]: declaredBranch(
        collection,
        plan.declaredRows,
        plan.declaredIncludes,
        ops,
      ),
      ...(plan.reduce.kind === 'count'
        ? { [DECLARED_COUNT_BRANCH_KEY]: refined.count() }
        : combineSpec(refined, plan, plan.reduce.branches, ops)),
    }
    return refined.combine(spec)
  }
  return shape(refined, plan, plan, ops)
}

function combineSpec(
  refined: RefinableCollection,
  plan: IncludePlan,
  branches: readonly CombineBranchPlan[],
  ops: WhereCombinators,
): Record<string, IncludeBranch> {
  const spec: Record<string, IncludeBranch> = {}
  for (const branch of branches) {
    let branched = refined
    for (const predicate of branch.predicates) {
      branched = branched.where((model) => lowerWhere(predicate, model, ops))
    }
    spec[branch.key] =
      branch.kind === 'count' ? branched.count() : shape(branched, plan, branch, ops)
  }
  return spec
}

interface RowShape {
  readonly orders: readonly OrderPlan[]
  readonly limit?: number
  readonly offset?: number
}

function shape(
  collection: RefinableCollection,
  plan: IncludePlan,
  rows: RowShape,
  ops: WhereCombinators,
): RefinableCollection {
  let shaped = collection
  if (plan.projection.columns !== undefined && isProjectable(plan.projection.columns)) {
    shaped = shaped.select(...plan.projection.columns)
  }
  if (rows.orders.length > 0) {
    shaped = shaped.orderBy(
      rows.orders.map((order) => (model: PredicateAccessor) => lowerOrder(order, model)),
    )
  }
  if (rows.offset !== undefined) shaped = shaped.offset(rows.offset)
  if (rows.limit !== undefined) shaped = shaped.limit(rows.limit)
  for (const nested of plan.includes) {
    shaped = shaped.include(nested.relation, (child) => refine(child, nested, ops))
  }
  return shaped
}

function scope(
  binding: ReadBinding,
  plan: ReadPlan,
  ops: WhereCombinators,
  dispositions: PlanDispositions,
  refuse: (members: readonly string[]) => never,
): ReadableCollection {
  refuseCarried(plan, dispositions, refuse)
  const applies = (member: keyof ReadPlan): boolean => dispositions[member] === 'applied'
  let collection = collectionFor(binding.ormHandle, binding.listName)
  if (applies('predicates')) {
    for (const predicate of plan.predicates) {
      collection = collection.where((model) => lowerWhere(predicate, model, ops))
    }
  }
  if (
    applies('projection') &&
    plan.projection.columns !== undefined &&
    isProjectable(plan.projection.columns)
  ) {
    collection = collection.select(...plan.projection.columns)
  }
  if (applies('orders') && plan.orders.length > 0) {
    collection = collection.orderBy(
      plan.orders.map((order) => (model: PredicateAccessor) => lowerOrder(order, model)),
    )
  }
  if (applies('distinct') && plan.distinct !== undefined) {
    const fields = plan.distinct.columns.map((column) => column.column)
    collection =
      plan.distinct.kind === 'on'
        ? collection.distinctOn(...fields)
        : collection.distinct(...fields)
  }
  if (applies('cursor') && plan.cursor !== undefined) collection = collection.cursor(plan.cursor)
  if (applies('root')) {
    for (const include of plan.root.includes) {
      collection = collection.include(include.relation, (child) => refine(child, include, ops))
    }
  }
  if (applies('offset') && plan.offset !== undefined) collection = collection.offset(plan.offset)
  if (applies('limit') && plan.limit !== undefined) collection = collection.limit(plan.limit)
  return collection
}

async function writtenRowQueryable(
  binding: Omit<ReadBinding, 'lock'>,
  id: unknown,
): Promise<boolean> {
  if (binding.context._isSudo === true) return true
  if (typeof id !== 'string' && typeof id !== 'number') return false
  const state: QueryState = {
    predicates: [{ id: { equals: id } }],
    orders: [],
    includes: [],
    fields: ['id'],
    distincts: [],
    lock: false,
  }
  const plan = await resolvePlan(binding, state)
  if (plan === null) return false
  if (plan.predicates.length === 1) return true
  const collection = scope(
    binding,
    plan,
    await whereCombinators(),
    FIRST_DISPOSITIONS,
    unreachableRefusal,
  )
  return (await withOrigin('engine', () => collection.first())) !== null
}

/** Whether a computed field on this list declares a relation a write's return must fetch. */
export function writeReturnReadsRelations(binding: Omit<ReadBinding, 'lock'>): boolean {
  return declaredRelations(binding).size > 0
}

/** Runs on the binding's own handle: the write's transaction, never a second connection. */
export async function readWrittenRow(
  binding: Omit<ReadBinding, 'lock'>,
  id: unknown,
): Promise<WrittenRowRead> {
  if ((typeof id !== 'string' && typeof id !== 'number') || !writeReturnReadsRelations(binding)) {
    return (await writtenRowQueryable(binding, id))
      ? { kind: 'written', root: planLevel(binding, undefined, []) }
      : { kind: 'hidden' }
  }
  const plan = await resolvePlan(binding, {
    predicates: [{ id: { equals: id } }],
    orders: [],
    includes: [],
    distincts: [],
    lock: false,
  })
  if (plan === null) return { kind: 'hidden' }
  const collection = scope(
    binding,
    plan,
    await whereCombinators(),
    FIRST_DISPOSITIONS,
    unreachableRefusal,
  )
  const row = await engineRead(binding, () => collection.first())
  return row === null ? { kind: 'hidden' } : { kind: 'read', row, root: plan.root }
}

const ALL_DISPOSITIONS: PlanDispositions = {
  predicates: 'applied',
  orders: 'applied',
  root: 'applied',
  projection: 'applied',
  limit: 'applied',
  offset: 'applied',
  distinct: 'applied',
  cursor: 'applied',
  forUpdate: 'applied',
}

const FIRST_DISPOSITIONS: PlanDispositions = { ...ALL_DISPOSITIONS, limit: 'inapplicable' }

function unreachableRefusal(members: readonly string[]): never {
  throw new ValidationError([`Nothing is refused here, yet ${quoted(members)} was.`])
}

function lockLane(
  binding: ReadBinding,
  plan: ReadPlan,
  member: string,
  bound: number | undefined,
): { lane: RowLockLane; identity: RowLockIdentity } | undefined {
  if (plan.forUpdate !== true) return undefined
  if (binding.lock === undefined) throw new RowLockUnavailableError(member)
  if (bound !== undefined && bound > ROW_LOCK_MAX_KEYS) {
    throw new RowLockKeyLimitExceededError(binding.listName, bound)
  }
  return { lane: binding.lock, identity: binding.lock.identity(binding.listName) }
}

async function locked(
  binding: ReadBinding,
  taken: { lane: RowLockLane; identity: RowLockIdentity },
  plan: ReadPlan,
  rows: readonly OrmRow[],
): Promise<OrmRow[]> {
  const { listName } = binding
  const column = taken.identity.column
  const keys: RowLockKey[] = []
  for (const row of rows) {
    const value = row[column]
    if (typeof value !== 'string' && typeof value !== 'number') {
      throw new RowLockIdentityError(
        listName,
        `the read returned a row with no "${column}" to lock it by`,
      )
    }
    keys.push(value)
  }
  if (keys.length === 0) return []
  const held = await engineRead(binding, () =>
    taken.lane.lock(listName, taken.identity, keys, 'forUpdate'),
  )
  if (held.length === 0) return []
  const refreshed = scope(
    binding,
    { ...plan, limit: undefined, offset: undefined },
    await whereCombinators(),
    ALL_DISPOSITIONS,
    unreachableRefusal,
  ).where((model) => identityIn(model, listName, held, column))
  return await engineRead(binding, () => refreshed.all())
}

async function runAll(binding: ReadBinding, state: QueryState): Promise<VisibleRow[]> {
  const plan = await resolvePlan(binding, state)
  if (plan === null) return []
  const taken = lockLane(binding, plan, 'forUpdate().all()', plan.limit)
  const collection = scope(
    binding,
    plan,
    await whereCombinators(),
    ALL_DISPOSITIONS,
    unreachableRefusal,
  )
  const read = await engineRead(binding, () => collection.all())
  const rows = taken === undefined ? read : await locked(binding, taken, plan, read)
  return await visibleRows(binding, rows, plan.root)
}

async function runFirst(binding: ReadBinding, state: QueryState): Promise<VisibleRow | null> {
  const plan = await resolvePlan(binding, state)
  if (plan === null) return null
  const taken = lockLane(binding, plan, 'forUpdate().first()', 1)
  const collection = scope(
    binding,
    plan,
    await whereCombinators(),
    FIRST_DISPOSITIONS,
    unreachableRefusal,
  )
  const read = await engineRead(binding, () => collection.first())
  if (read === null) return null
  const rows = taken === undefined ? [read] : await locked(binding, taken, plan, [read])
  if (rows.length === 0) return null
  return (await visibleRows(binding, rows, plan.root))[0]
}

function countOf(result: Record<string, unknown>, listName: string, key: string): number {
  const value = result[key]
  if (typeof value !== 'number') {
    throw new ValidationError([
      `The database answered "${key}" for "${listName}" with something other than a count. ` +
        `Re-run \`opensaas generate\` so the emitted contract matches the config.`,
    ])
  }
  return value
}

const AGGREGATE_DISPOSITIONS: PlanDispositions = {
  predicates: 'applied',
  orders: 'inapplicable',
  root: 'inapplicable',
  projection: 'inapplicable',
  limit: 'refused',
  offset: 'refused',
  distinct: 'refused',
  cursor: 'refused',
  forUpdate: 'refused',
}

function refuseUncountable(listName: string): (members: readonly string[]) => never {
  return (members) => {
    throw new ValidationError([
      `Cannot aggregate "${listName}" over a read that composed ${quoted(members)} — an ` +
        `aggregate counts the rows the predicates match, so it returns no rows to bound, page, ` +
        `collapse or lock. Aggregate the predicates alone, or read the rows.`,
    ])
  }
}

async function runAggregate(
  binding: ReadBinding,
  state: QueryState,
  build: AggregateBuild,
): Promise<Record<string, number>> {
  const spec = build(aggregations)
  const keys = specKeys(spec)

  const plan = await resolvePlan(binding, state)
  if (plan === null) return zeroed(keys)
  checkSpec(binding.listName, spec)

  const collection = scope(
    binding,
    plan,
    await whereCombinators(),
    AGGREGATE_DISPOSITIONS,
    refuseUncountable(binding.listName),
  )
  const result = await engineRead(binding, () =>
    collection.aggregate((aggregate) =>
      Object.fromEntries(keys.map((key) => [key, aggregate.count()])),
    ),
  )
  return Object.fromEntries(keys.map((key) => [key, countOf(result, binding.listName, key)]))
}

function present(near: NearestPlan): WherePlan {
  return {
    kind: 'scalar',
    listName: near.listName,
    column: near.column,
    steps: [{ op: 'isNotNull' }],
  }
}

const NEAREST_DISPOSITIONS: PlanDispositions = {
  predicates: 'applied',
  orders: 'inapplicable',
  root: 'applied',
  projection: 'applied',
  limit: 'inapplicable',
  offset: 'refused',
  distinct: 'refused',
  cursor: 'refused',
  forUpdate: 'refused',
}

function refuseUnrankable(listName: string): (members: readonly string[]) => never {
  return (members) => {
    throw new ValidationError([
      `Cannot search "${listName}" over a read that composed ${quoted(members)} — the ranking is ` +
        `this query's leading order, so a cursor has no axis to resume along, an offset pages a ` +
        `ranking whose scores this engine recomputes, and a distinct would collapse rows the ` +
        `nearest limit is already counted over. A ranking is not a gate, so it takes no row lock ` +
        `either. Search the predicates alone.`,
    ])
  }
}

async function runNearest(
  binding: ReadBinding,
  state: QueryState,
  field: string,
  vector: NearestVector,
  options: NearestOptions,
): Promise<NearestMatch<VisibleRow>[]> {
  const plan = await resolvePlan(binding, state)
  if (plan === null) return []

  const near = await resolveNearest(
    field,
    vector,
    options,
    resolveContext(binding, binding.context._isSudo !== true),
  )

  const ops = await whereCombinators()
  const vectors = await vectorLowering()
  const bound = near.distanceBound

  let collection = scope(
    binding,
    {
      ...plan,
      predicates: [...plan.predicates, present(near)],
      projection:
        plan.projection.columns === undefined || plan.projection.columns.includes(near.column)
          ? plan.projection
          : { ...plan.projection, columns: [...plan.projection.columns, near.column] },
    },
    ops,
    NEAREST_DISPOSITIONS,
    refuseUnrankable(binding.listName),
  ).orderBy([
    (model) => vectors.order(near, model),
    ...plan.orders.map((order) => (model: PredicateAccessor) => lowerOrder(order, model)),
  ])
  if (bound !== null) {
    collection = collection.where((model) => vectors.bound(near, model, bound))
  }

  const rows = await engineRead(binding, () => collection.limit(near.limit).all())
  const scores = rows.map((row) => score(near, row))
  const items = await visibleRows(binding, rows, plan.root)
  return items.map((item, index) => ({ item, score: scores[index] }))
}

function score(near: NearestPlan, row: OrmRow): number {
  const stored = requireVector(row[near.column], near.listName, near.column)
  return distanceToScore(
    near.distanceFunction,
    vectorDistance(near.distanceFunction, stored, near.vector),
  )
}

function query(binding: ReadBinding, state: QueryState): SecuredQuery<VisibleRow> {
  return {
    where: (predicate: Where) =>
      query(binding, { ...state, predicates: [...state.predicates, predicate] }),
    orderBy: (order: OrderBy | readonly OrderBy[]) =>
      query(binding, { ...state, orders: [...state.orders, ...orderList(order)] }),
    select: (...fields: readonly string[]) => query(binding, { ...state, fields }),
    limit: (count: number) => query(binding, { ...state, limit: count }),
    offset: (count: number) => query(binding, { ...state, offset: count }),
    include: (name: string, refinement?: Refinement) =>
      query(binding, {
        ...state,
        includes: [...state.includes, buildIncludeRequest(name, refinement)],
      }),
    distinct: (...fields: string[]) =>
      query(binding, { ...state, distincts: [...state.distincts, { kind: 'all', fields }] }),
    distinctOn: (...fields: string[]) =>
      query(binding, { ...state, distincts: [...state.distincts, { kind: 'on', fields }] }),
    cursor: (values: Record<string, unknown>) => query(binding, { ...state, cursor: values }),
    forUpdate: () => query(binding, { ...state, lock: true }),
    all: () => runAll(binding, state).catch((error: unknown) => raise(binding, error)),
    first: () => runFirst(binding, state).catch((error: unknown) => raise(binding, error)),
    nearest: (field: string, vector: NearestVector, options: NearestOptions = {}) =>
      runNearest(binding, state, field, vector, options),
    aggregate: (build: AggregateBuild) => runAggregate(binding, state, build),
  }
}

function raise(binding: ReadBinding, error: unknown): never {
  throw normalizeDatabaseError(error, binding.config)
}

async function canOrderBy(
  binding: OrderingBinding,
  ctx: ResolveContext,
  key: string,
): Promise<boolean> {
  try {
    const orders = await resolveOrderBy([{ [key]: 'asc' }], ctx)
    collectionFor(binding.ormHandle, binding.listName).orderBy(
      orders.map((order) => (model: PredicateAccessor) => lowerOrder(order, model)),
    )
    return true
  } catch {
    return false
  }
}

/**
 * Which of `keys` name a column of `listKey` a read can order by at all, asked
 * of the resolution and lowering `orderBy` uses with no access rule consulted.
 * Whether this session may order by them is the caller's question.
 */
export async function columnOrderedKeys(
  context: AccessContext,
  config: OpenSaasConfig,
  listKey: string,
  keys: readonly string[],
): Promise<ReadonlySet<string>> {
  const binding = readBindingFor(context, config, listKey)
  if (binding === undefined) return new Set()
  return await orderableAmong(binding, false, keys)
}

function readBindingFor(
  context: AccessContext,
  config: OpenSaasConfig,
  listKey: string,
): OrderingBinding | undefined {
  if (!Object.hasOwn(config.lists, listKey)) return undefined
  return {
    listName: listKey,
    listConfig: config.lists[listKey],
    ormHandle: context.ormHandle,
    context,
    config,
  }
}

async function orderableAmong(
  binding: OrderingBinding,
  secured: boolean,
  keys: readonly string[],
): Promise<ReadonlySet<string>> {
  const ctx = resolveContext(binding, secured)
  const unique = [...new Set(keys)]
  const answers = await Promise.all(unique.map((key) => canOrderBy(binding, ctx, key)))
  return new Set(unique.filter((_key, index) => answers[index]))
}

/**
 * The read members of one list's secured surface, bound to `ormHandle` and
 * `context`. The collection is held by the closure and never handed out: no
 * `Collection` and no `CollectionState` is reachable from the returned value
 * or its type (ADR-0041, ADR-0057).
 */
export function createSecuredRead(binding: ReadBinding): SecuredQuery {
  return query(binding, {
    predicates: [],
    orders: [],
    includes: [],
    distincts: [],
    lock: false,
  })
}
