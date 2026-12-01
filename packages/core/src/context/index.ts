import type { OpenSaasConfig, ListConfig } from '../config/types.js'
import type { Session, AccessContext, AccessControlledDB, StorageUtils } from '../access/index.js'
import { checkAccess } from '../access/index.js'
import { bindSessionReadOnly, sealSession } from '../access/actor.js'
import { ValidationError, DatabaseError, isPlainObject } from '../hooks/index.js'
import { databaseErrorMessage, normalizeDatabaseError } from '../lib/prisma-errors.js'
import { isClientSafeError } from '../lib/client-safe-error.js'
import { nullPrototypeRegistry } from '../lib/null-prototype-registry.js'
import { warnOnce } from '../lib/warn-once.js'
import type { OpenedTransaction, OrmClient, OrmRow, TransactionOpener } from '../access/types.js'
import { createSecuredRead, type SecuredQuery } from '../secured/read.js'
import {
  invalidatesSessionVocabularyOf,
  withOwnSessionVocabulary,
} from '../access/session-vocabulary.js'
import { withSingletonProbe } from './write-target.js'
import {
  createLivenessProbe,
  createRowLockLane,
  RowLockUnavailableError,
  RowLockLaneUnavailableError,
  unusableRowLockLane,
  type RowLockLane,
} from '../secured/lock.js'
import {
  createUnsafeSurface,
  createUnsafeTransactionSurface,
  unavailableUnsafeSurface,
  type UnsafeCapableClient,
  type UnsafeSurface,
  type UnsafeTransactionScope,
} from '../unsafe.js'
import { ENGINE_FACE, engineContextOf, type EngineFaced } from './engine-context.js'
import type { AnyExpression } from '@prisma/orm-postgres/relational-core'
import type { PredicateAccessor } from '../secured/lower.js'
import { withOrigin } from '../origin.js'
import type { StackContext, StackTransactionContext } from '../types/context.js'
import {
  getRelationshipOptions,
  type RelationshipOption,
  isRelationshipLabelReadable,
  relationshipSearchWhere,
} from '../query/relationship-options.js'
import {
  runWritePipeline,
  createWriteStrategy,
  updateWriteStrategy,
  deleteWriteStrategy,
} from './write-pipeline.js'
import { resolveJunctionEdge, resolveLinkableScope, type LinkableScope } from './junction.js'
import type { Where, WhereValue } from '../secured/vocabulary.js'
import {
  assertListMembersResolve,
  resolveListMember,
  resolveListMembers,
} from '../members/list-members.js'
import { parseListId, type ListIdValue } from '../contract/id-boundary.js'
import { reportAfterTransactionFailures } from './transaction-boundary.js'
import { isRowActionAvailable } from '../config/row-action-availability.js'
import { checkHasAccess } from '../config/has-access-gate.js'
import {
  TransactionRegistry,
  TransactionRolledBackError,
  type AfterTransactionFailure,
} from '../access/transaction-registry.js'
export { TransactionRolledBackError }
import type { TransactionSettleOutcome } from '../access/transaction-registry.js'

const LINKED_TARGET_LIMIT = 1000

export type ServerActionProps =
  | { listKey: string; action: 'create'; data: Record<string, unknown> }
  | { listKey: string; action: 'update'; id: string; data: Record<string, unknown> }
  | { listKey: string; action: 'delete'; id: string }
  | { listKey: string; action: 'bulkDelete'; ids: string[] }
  // Custom list-specific bulk action (issue #736). `key` names an action
  // declared in the list's `ui.listView.bulkActions`; the client sends only
  // this serialisable `{ key, ids }` and the server-side `handler` (never
  // serialised) is looked up by `key`. Returns a distinct `{ bulkAction,
  // message? }` shape, never `success`, so a redirect-on-`success` wrapper
  // does not hijack it.
  | { listKey: string; action: 'bulkAction'; key: string; ids: string[] }
  // A Row action declared in `ui.listView.rowActions`. Returns a distinct
  // `{ rowAction }` shape, never `success`, so a redirect-on-`success` wrapper
  // does not hijack it.
  | { listKey: string; action: 'rowAction'; key: string; id: string }
  // Relationship-table row removal (ADR-0018, #739). `listKey`/`id` target the
  // RELATED row, so the related list's own access control and hooks apply —
  // never the parent's. The other relationship-table actions below share this
  // boundary. `mode: 'disconnect'` unlinks the row by assigning `null` to its
  // back-reference (`field`) without deleting it; `mode: 'delete'` truly
  // deletes the row. Returns a distinct `{ removed }` shape, never `success`,
  // so a UI wrapper that redirects on `success` does not hijack an in-place row
  // removal.
  //
  // `parentId`, when sent, is the parent the CALLER believes this row is still
  // linked to (#1358) — the stale-baseline guard for an unlink. A disconnect that names one locks
  // the row, compares its CURRENT back-reference against it, and clears the
  // column only when the two still agree; a mismatch means the row was
  // re-pointed since the caller's baseline was read, and the write is refused
  // rather than silently reverting that newer write. Omitting it makes the
  // disconnect unconditional.
  | {
      listKey: string
      action: 'removeRelated'
      mode: 'disconnect' | 'delete'
      id: string
      field?: string
      parentId?: string
    }
  // Relationship-table inline cell edit (issue #737); same ADR-0018 boundary
  // as `removeRelated` — `listKey`/`id` target the RELATED row. Returns a
  // distinct `{ updated }` shape, never `success`, so a UI wrapper that
  // redirects on `success` does not hijack an in-place cell edit.
  | {
      listKey: string
      action: 'updateRelated'
      id: string
      field: string
      value: unknown
    }
  // Relationship-table pre-linked create (issue #738); same ADR-0018 boundary
  // as `removeRelated` — `listKey` targets the RELATED list. The back-reference
  // to the parent is set on the SERVER from `field`/`parentId`, never trusted
  // from `data`, so a hostile client cannot re-target the link. Returns a
  // distinct `{ created }` shape, never `success`, so a UI wrapper that
  // redirects on `success` does not hijack an in-place create.
  | {
      listKey: string
      action: 'createRelated'
      data: Record<string, unknown>
      field?: string
      parentId?: string
    }
  // Adding an edge across an explicit junction list (ADR-0050, ADR-0018 as
  // amended). Unlike every other relationship-table action, `listKey` names the
  // PARENT list and `field` its to-many field: the junction list, its
  // back-reference and its far-endpoint field are all resolved from the config
  // on the SERVER, so a client can neither name a junction list of its own
  // choosing nor set a column of the edge row beyond the two endpoints. The
  // create runs under the JUNCTION list's own create access, and the far
  // endpoint goes through `connect`, so an endpoint the caller cannot read is
  // the same answer as one that is not there. Returns a distinct `{ added }`
  // shape, never `success`, so a UI wrapper that redirects on `success` does
  // not hijack an in-place link.
  | {
      listKey: string
      action: 'addRelated'
      field: string
      parentId: string
      targetId: string
    }
  // `listKey`/`id` target the RELATED row, as `removeRelated` does; `field` is
  // the to-one back-reference owning the column, and `parentId` is composed
  // into a `connect` on the SERVER, so the payload carries no relation input of
  // the client's choosing. Returns a distinct `{ linked }` shape, never
  // `success`, so a UI wrapper that redirects on `success` does not hijack it.
  | {
      listKey: string
      action: 'linkRelated'
      id: string
      field: string
      parentId: string
    }
  // Returns a distinct `{ options, searched }` shape, never `success`, so a UI
  // wrapper that redirects on `success` does not navigate away mid-edit.
  // `searched` is false when `search` was not applied to the options.
  | {
      listKey: string
      action: 'relationshipOptions'
      field: string
      search?: string
      take?: number
      selectedIds?: string[]
      /** Leave out the records already linked to this row of `listKey` through `field`. */
      linkableFor?: string
    }

/**
 * Warn once per (list, operation) when a caller passes `select` to a read op
 * that ignores it. See "Narrowing Reads" in packages/core/CLAUDE.md.
 */
function warnIfSelectIgnored(
  args: { select?: unknown } | undefined,
  listName: string,
  operation: string,
): void {
  if (!args || args.select === undefined) return

  warnOnce(
    `select-ignored:${listName}.${operation}`,
    `[@opensaas/stack-core] \`select\` is ignored by context.db.${listName}.${operation}() ` +
      `and the full (access-filtered) record is returned. ` +
      `Narrow a read with \`include\`, or with \`.select()\` on the secured surface, instead. ` +
      `See https://stack.opensaas.au/docs/concepts/queries`,
  )
}

type BackReferenceClassification =
  | { kind: 'owning'; relatedList: string; foreignKey: string }
  | { kind: 'nonOwning' }
  | { kind: 'notRelationship' }

function classifyBackReference(
  listKey: string,
  fieldName: string,
  config: OpenSaasConfig,
): BackReferenceClassification {
  const member = resolveListMember(config, listKey, fieldName)
  if (member === undefined) return { kind: 'notRelationship' }
  switch (member.kind) {
    case 'field': {
      const { storage } = member
      if (storage.kind !== 'relation') return { kind: 'notRelationship' }
      return storage.foreignKey === undefined
        ? { kind: 'nonOwning' }
        : { kind: 'owning', relatedList: storage.relatedList, foreignKey: storage.foreignKey.name }
    }
    case 'syntheticBackRelation':
      return { kind: 'nonOwning' }
    case 'foreignKey':
    case 'partColumn':
    case 'systemField':
      return { kind: 'notRelationship' }
    default: {
      const unhandled: never = member
      return unhandled
    }
  }
}

/**
 * The one-row, one-column read `removeRelated`'s stale-baseline compare needs:
 * unscoped, so it is unaffected by Field Visibility's own narrowing of the
 * very column being compared (see the call site). Structural, matching
 * `isDelegate`/`isReadableCollection`'s own rule elsewhere in the engine — a
 * test double implementing only what it needs is not a defect to reject.
 */
interface RawRowCollection {
  where(predicate: (model: PredicateAccessor) => AnyExpression): RawRowCollection
  select(...fields: string[]): RawRowCollection
  first(): Promise<Record<string, unknown> | null>
}

function isRawRowCollection(value: unknown): value is RawRowCollection {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).where === 'function' &&
    typeof (value as Record<string, unknown>).select === 'function' &&
    typeof (value as Record<string, unknown>).first === 'function'
  )
}

/**
 * `update` and `delete` target a row by its identity: the engine lowers `id`
 * alone into the write's predicate, so a `where` naming anything else — a
 * secondary unique column included — selects nothing. That is a caller-shape
 * error, not an access denial, so it THROWS rather than returning the
 * denied-or-gone `null`.
 *
 * `ListIdentityWhere` makes it a compile error for a typed caller; this is the
 * runtime half, for a payload that reached the engine untyped.
 */
function assertIdentityWhere(
  where: Record<string, unknown> | undefined,
  listName: string,
  terminal: 'update' | 'delete',
): asserts where is { id: string | number } {
  const keys = where ? Object.keys(where) : []
  const id = where?.id
  if (keys.length === 1 && keys[0] === 'id' && (typeof id === 'string' || typeof id === 'number')) {
    return
  }

  const received =
    keys.length === 0
      ? '{}'
      : keys.length === 1 && keys[0] === 'id'
        ? `{ id: ${id === null ? 'null' : typeof id} }`
        : `{ ${keys.join(', ')} }`

  throw new ValidationError(
    [
      `${terminal} on "${listName}" requires \`where: { id }\` — a row is written by its ` +
        `identity, and no other column selects one. Received: ${received}. Find the row first ` +
        `(\`where(…).first()\`) and write it by its \`id\`.`,
    ],
    {},
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
function autoCreates(listConfig: ListConfig<any>): boolean {
  return typeof listConfig.isSingleton !== 'object' || listConfig.isSingleton.autoCreate !== false
}

/**
 * Minimal shape of a client that can open an interactive transaction by
 * exposing `$transaction`. A transaction client (the `tx` handed to the
 * callback) does NOT expose it, which is how a nested `transaction()` detects
 * it is already inside one and joins it rather than opening another.
 *
 * It is tried before {@link TransactionOpener}; on a Prisma 8 client this
 * member is absent and the opener runs instead.
 */
interface TransactionCapable {
  $transaction?: (fn: (tx: OrmClient) => Promise<unknown>) => Promise<unknown>
}

/**
 * Thrown when `context.transaction()` can neither open a transaction nor join
 * one.
 *
 * The call's whole contract is that its callback's writes commit or roll back
 * together, so running the callback anyway would hand back that guarantee
 * without holding it. A context reaches this only when it was assembled
 * without the Prisma 8 client the opener is derived from — a hand-built ORM
 * double, or `getContext` called without its `client` argument.
 */
export class TransactionUnavailableError extends Error {
  constructor() {
    super(
      `context.transaction() has no client to open a transaction on and no enclosing ` +
        `transaction to join, so its callback's writes would commit one by one with no ` +
        `rollback between them. Build the context over the Prisma 8 client — \`getContext\`'s ` +
        `\`client\` argument, which the generated context passes — rather than over an ORM ` +
        `handle alone.`,
    )
    this.name = 'TransactionUnavailableError'
  }
}

/**
 * Thrown when the transaction's own collections cannot be resolved for every
 * list the config declares, after the client's could be.
 *
 * The two roots have the same shape, so this is an ORM surprise rather than a
 * wiring fault — and the alternative to reporting it is binding `db` to a
 * half-built handle whose writes land outside the open transaction.
 */
export class TransactionOrmHandleError extends Error {
  constructor() {
    super(
      `The stack opened a transaction whose ORM collections could not be resolved, though the ` +
        `client's could. The engine's handle must be bound to the transaction or its writes ` +
        `would commit outside it, so the transaction is rolled back rather than run unbound.`,
    )
    this.name = 'TransactionOrmHandleError'
  }
}

const DEFAULT_NAMESPACE = 'public'

/**
 * A Prisma 8 client's `orm` root — the namespace-keyed collection tree the
 * engine's handle is resolved from. Structural rather than the generated
 * client's own type, so a caller holding only the `orm` lane (a transaction
 * scope, the test harness) fits it too.
 */
export type OrmRoot = UnsafeCapableClient['orm']

function reachable(container: unknown, key: string): unknown {
  if (container === null || (typeof container !== 'object' && typeof container !== 'function')) {
    return undefined
  }
  return Reflect.get(container, key)
}

type OrmHandleResolution =
  | { readonly handle: OrmClient; readonly unresolved?: undefined }
  | { readonly handle?: undefined; readonly unresolved: { list: string; namespace: string } }

/** A list key paired with the namespace its collection lives under — the part of the
 * reconciliation below that is fixed by the config alone and never by the `orm` root
 * it is resolved against. */
type OrmListShape = ReadonlyArray<{ readonly listKey: string; readonly namespaceName: string }>

/**
 * The config's own list-to-namespace shape, independent of any `orm` root. A
 * config's lists don't change during a context's life, so a caller that will
 * resolve the same config against more than one root (the client's own, then
 * each transaction's) derives this once and reuses it, rather than re-walking
 * `config.lists` on every resolution.
 */
function ormListShapeFor(config: OpenSaasConfig): OrmListShape {
  return Object.entries(config.lists).map(([listKey, listConfig]) => ({
    listKey,
    namespaceName: listConfig.db?.schema ?? DEFAULT_NAMESPACE,
  }))
}

/**
 * The engine's ORM handle, resolved off a Prisma 8 `orm` root against an
 * already-derived {@link OrmListShape}.
 *
 * A Prisma 8 client exposes its collections at `orm.<namespace>.<Model>` while
 * the engine reaches a model by db key, so a handle bound to a transaction has
 * to be rebuilt rather than reused — the same reconciliation the test harness
 * performs, over the config's lists rather than the derived contract's models
 * (both spell the model name as the list key and the namespace as `db.schema`).
 *
 * Reports the first list it cannot reach rather than a bare failure, so a
 * caller can name the collection that is missing instead of every list the
 * config declares.
 *
 * Reads go through `Reflect.get`: `orm` and its namespaces are Proxies with a
 * `get` trap and no `has` trap, so `key in namespace` reports false for a
 * collection that is right there.
 */
function resolveOrmHandle(shape: OrmListShape, orm: OrmRoot): OrmHandleResolution {
  const models: Record<string, unknown> = {}
  for (const { listKey, namespaceName } of shape) {
    const namespace = reachable(orm, namespaceName)
    const collection = reachable(namespace, listKey)
    if (
      collection === null ||
      (typeof collection !== 'object' && typeof collection !== 'function')
    ) {
      return { unresolved: { list: listKey, namespace: namespaceName } }
    }
    models[listKey] = collection
  }
  return { handle: models }
}

function ormHandleFor(config: OpenSaasConfig, orm: OrmRoot): OrmHandleResolution {
  return resolveOrmHandle(ormListShapeFor(config), orm)
}

/**
 * Thrown when a client's collections cannot be resolved for every list the
 * config declares. The engine reaches every model through the handle, so a
 * context built over a partial one refuses each unresolved list's operations
 * with `OrmModelMissingError` at its own call site instead of here.
 */
export class OrmHandleUnresolvableError extends Error {
  constructor(
    readonly list: string,
    readonly namespace: string,
  ) {
    super(
      `The ORM client exposes no collection "${list}" in namespace "${namespace}", which this ` +
        `config declares as a list. Re-run \`opensaas generate\` so the emitted contract matches ` +
        `the config.`,
    )
    this.name = 'OrmHandleUnresolvableError'
  }
}

/**
 * The engine's ORM handle for a Prisma 8 client's `orm` root — what
 * {@link getContext} takes as its `ormHandle`. A caller that has a client
 * rather than a handle resolves it here, so the generated context, the test
 * harness and `context.transaction()` all hand the engine the same shape.
 *
 * The returned handle carries no transaction capability and no Unsafe
 * surface of its own — both come only from the client itself, which a caller
 * passes separately as `getContext`'s own `client` argument. Handing
 * `getContext` this handle alone (`getContext(config, requireOrmHandle(config, db.orm), session)`)
 * builds a context whose writes run with no rollback guarantee; see the
 * `client` parameter's own docblock.
 *
 * @throws {OrmHandleUnresolvableError} when any declared list is unreachable.
 */
export function requireOrmHandle(config: OpenSaasConfig, orm: OrmRoot): OrmClient {
  const { handle, unresolved } = ormHandleFor(config, orm)
  if (handle === undefined) {
    throw new OrmHandleUnresolvableError(unresolved.list, unresolved.namespace)
  }
  return handle
}

/**
 * The transaction opener for a context over `client`, or `undefined` when this
 * context cannot open one: no Prisma 8 client, or a context already bound to an
 * enclosing transaction (`unsafeTransaction`). A write reached through a
 * context with no opener runs directly against the handle it was given, joining
 * whatever transaction is already open around it (ADR-0028).
 *
 * A client whose collections do not cover the config throws here rather than
 * yielding no opener: an unresolvable handle downgrades every write to
 * non-transactional, which is the loss of the rollback guarantee this opener
 * exists to provide.
 *
 * The list-to-namespace shape is derived from `config` exactly ONCE, here —
 * this function itself runs once per context construction — and the returned
 * closure reuses it for every write's own transaction, rather than re-walking
 * `config.lists` inside `client.transaction()` on each call. Only the `orm`
 * root differs per write (`tx.orm` is a distinct object per transaction, so
 * the resolved handle itself cannot be shared); the shape it is resolved
 * against cannot change during the context's life (issue #1266).
 */
function transactionOpenerFor(
  config: OpenSaasConfig,
  client: UnsafeCapableClient | undefined,
  unsafeTransaction: UnsafeTransactionScope | undefined,
): TransactionOpener | undefined {
  if (client === undefined || unsafeTransaction !== undefined) return undefined
  const shape = ormListShapeFor(config)
  const { unresolved } = resolveOrmHandle(shape, client.orm)
  if (unresolved !== undefined) {
    throw new OrmHandleUnresolvableError(unresolved.list, unresolved.namespace)
  }
  return <T>(run: (opened: OpenedTransaction) => Promise<T>): Promise<T> =>
    client.transaction(async (tx) => {
      const { handle } = resolveOrmHandle(shape, tx.orm)
      if (handle === undefined) throw new TransactionOrmHandleError()
      return await run({ ormHandle: handle, unsafe: tx, rowLock: rowLockSeat(client, tx) })
    })
}

function watchUnsafeReach(
  surface: UnsafeSurface,
  owner: TransactionRegistry | undefined,
): UnsafeSurface {
  if (owner === undefined) return surface
  return new Proxy(surface, {
    get(target, key) {
      owner.noteUnsafeReached()
      return Reflect.get(target, key)
    },
  })
}

function throwIfPoisoned(registry: TransactionRegistry): void {
  if (registry.isPoisoned) throw new TransactionRolledBackError({ cause: registry.poisonCause })
}

/**
 * Drain a `context.transaction()` owner's deferral registry once its callback
 * (and any real underlying transaction) has settled (ADR-0028). A transaction/
 * callback error always wins and is re-surfaced; deferred `afterTransaction`
 * errors never reject — they go to `onAfterTransactionError` (ADR-0074).
 *
 * The settle is the second normalisation site (ADR-0042). PostgreSQL raises
 * some failures at `COMMIT`, after every terminal in the callback has already
 * returned — a `23505` on a `DEFERRABLE INITIALLY DEFERRED` constraint, by
 * design — so the error the owner observes is normalised here, BEFORE the
 * deferred-hook flush, which keeps ADR-0028's precedence rule operating on a
 * normalised value.
 */
async function settleTransactionOwner<T>(
  settled: Promise<T>,
  registry: TransactionRegistry,
  config: OpenSaasConfig,
): Promise<T> {
  const errors: AfterTransactionFailure[] = []
  let result: T
  try {
    result = await settled
  } catch (raised) {
    const err = normalizeDatabaseError(raised, config)
    const outcome: TransactionSettleOutcome = { status: 'rolled-back', error: err }
    try {
      await registry.drain(outcome, errors)
    } finally {
      await reportAfterTransactionFailures(config, errors)
    }
    throw err
  }
  try {
    await registry.drain({ status: 'committed' }, errors)
  } finally {
    await reportAfterTransactionFailures(config, errors)
  }
  return result
}

async function joinNested<T>(
  fn: (txContext: StackTransactionContext<AccessControlledDB>) => Promise<T>,
  face: StackTransactionContext<AccessControlledDB>,
  owner: TransactionRegistry,
): Promise<T> {
  try {
    return await fn(face)
  } catch (err) {
    owner.poison(err)
    throw err
  }
}

/**
 * The transaction-bound face of a context: everything it already carries, plus
 * `advisoryLock`, and with `sudo()`, `withSession()` and `transaction()`
 * answering in the same face rather than dropping back to the plain one
 * (ADR-0047).
 *
 * A wrapper rather than a second `getContext` branch, because the difference
 * between the two shapes is exactly these four members — `db` is the same
 * object, already built over the transaction's own collections and its lock
 * lane. The nested `transaction()` joins the owner's transaction and poisons it
 * if the callback rejects (ADR-0012); it is spelled here so the callback is
 * handed this face.
 */
function transactionFace(
  base: StackContext<AccessControlledDB>,
  lock: RowLockLane | undefined,
  owner: TransactionRegistry,
): StackTransactionContext<AccessControlledDB> {
  const face: StackTransactionContext<AccessControlledDB> = {
    ...base,
    advisoryLock: async (key: string): Promise<void> => {
      if (lock === undefined) throw new RowLockUnavailableError('advisoryLock()')
      try {
        await lock.advisory(key)
      } catch (error) {
        owner.poison(error)
        throw error
      }
    },
    sudo: () => transactionFace(base.sudo(), lock, owner),
    withSession: (session) => transactionFace(base.withSession(session), lock, owner),
    transaction: <T>(
      fn: (txContext: StackTransactionContext<AccessControlledDB>) => Promise<T>,
    ): Promise<T> => joinNested(fn, face, owner),
  }
  return bindSessionReadOnly(face)
}

// A database failure reaches the client as the stack's own message (ADR-0042),
// so the driver's diagnostic text — carried on `cause` — reaches no channel at
// all unless it is logged here. Deleting this closes the operator's only view
// of a production database failure.
function logDatabaseFailure(error: unknown, listKey: string, action: string): void {
  if (!(error instanceof DatabaseError)) return
  console.error(`Database error on "${action}" for list "${listKey}":`, error.cause ?? error)
}

const ROW_ACTION_NOT_RUN = 'This action was not run'

function clientFailure(
  error: unknown,
  config: OpenSaasConfig,
  listKey: string,
  action: string,
  options: { shownListKey?: string; genericMessage?: string } = {},
): { error: string; fieldErrors?: Record<string, string>; code?: string } {
  const classifier = config.ui?.classifyActionError
  if (classifier) {
    try {
      const classified = classifier(error)
      if (
        classified &&
        typeof classified.message === 'string' &&
        typeof classified.code === 'string'
      )
        return { error: classified.message, code: classified.code }
    } catch (classifierError) {
      console.error('classifyActionError threw:', classifierError)
    }
  }
  const normalized = databaseErrorMessage(error, config)
  if (!isClientSafeError(normalized)) {
    console.error(`Action "${action}" on list "${listKey}" failed:`, error)
    const label = action.charAt(0).toUpperCase() + action.slice(1)
    return {
      error:
        options.genericMessage ??
        `${label} on "${options.shownListKey ?? listKey}" failed due to an internal error.`,
    }
  }
  logDatabaseFailure(normalized, listKey, action)
  const fieldErrors =
    normalized instanceof ValidationError || normalized instanceof DatabaseError
      ? normalized.fieldErrors
      : undefined
  return { error: normalized.message, fieldErrors }
}

/**
 * The lock lane a context carries, present only inside a transaction — which
 * is what makes `forUpdate()` answerable there and a refusal everywhere else.
 * The raw tag comes from the client because Prisma's transaction context
 * carries none, and the executor from the transaction because the lock has to
 * be the transaction's (ADR-0047, ADR-0062).
 *
 * Inside a transaction whose client cannot compose the statement the seat is
 * filled by a refusing lane rather than left empty, so `undefined` keeps
 * meaning exactly one thing: there is no transaction.
 */
function rowLockSeat(
  client: UnsafeCapableClient | undefined,
  transaction: UnsafeTransactionScope | undefined,
): RowLockLane | undefined {
  if (client === undefined || transaction === undefined) return undefined
  return createRowLockLane(client.raw, client.contract, transaction) ?? unusableRowLockLane()
}

/**
 * Thrown when a session handed to `getContext` — directly, through
 * `withSession`, or through `createTestContext` — holds `undefined` for one
 * of its own keys.
 *
 * `session ?? null` treats any non-null value as signed in, and an object
 * is non-null even when every property on it is `undefined`. A session
 * built from an unguarded optional identifier (`getContext({ userId })`
 * where `userId` may be `undefined`) therefore type-checks against the
 * deliberately open `Session` shape and reaches every access rule looking
 * signed in, rather than anonymous (#1397). The fix is to not construct the
 * key at all: `userId ? { userId } : undefined`, never `{ userId }` over a
 * possibly-undefined value.
 */
export class InvalidSessionError extends Error {
  constructor(readonly keys: readonly string[]) {
    const plural = keys.length > 1
    super(
      `Session key${plural ? 's' : ''} ${keys.map((key) => `"${key}"`).join(', ')} ` +
        `${plural ? 'are' : 'is'} \`undefined\`. getContext treats any non-null session as ` +
        `signed in, so a key holding \`undefined\` reaches access control looking signed in ` +
        `rather than anonymous. Omit the key instead of setting it to \`undefined\` — build the ` +
        `session as \`userId ? { userId } : undefined\`, not \`{ userId }\` over a value that may ` +
        `be \`undefined\`.`,
    )
    this.name = 'InvalidSessionError'
  }
}

/**
 * @throws {InvalidSessionError} when `session` is non-null and holds
 *   `undefined` for one of its own keys.
 */
function assertValidSession(session: Session | null): void {
  if (session === null) return
  const undefinedKeys = Object.keys(session).filter((key) => session[key] === undefined)
  if (undefinedKeys.length > 0) throw new InvalidSessionError(undefinedKeys)
}

export function getContext<TConfig extends OpenSaasConfig>(
  config: TConfig,
  ormHandle: OrmClient,
  givenSession: Session | null,
  storage?: StorageUtils,
  _isSudo: boolean = false,
  // Internal: when rebuilding the context against a transaction client, reuse the
  // already-initialised plugin services rather than re-running plugin runtimes.
  _sharedPlugins?: Record<string, unknown>,
  // Internal (ADR-0028, #899): when rebuilding the context for a transaction
  // owner's callback body, carry the deferral registry so writes reached
  // through this context join it instead of firing afterTransaction eagerly.
  _transactionOwner?: TransactionRegistry,
  // The Prisma 8 client the Unsafe surface AND the write transaction opener
  // are both built over. Omitted by a caller that assembles a context from a
  // hand-built ORM double: `context.unsafe` then refuses rather than being
  // typed as absent, and — the costlier omission — every `context.db` write
  // runs with no transaction opener, so it commits directly against the
  // handle with no rollback guarantee: exactly the defect #1205 fixed, left
  // undiagnosed until now (a `console.warn` names it once per list and
  // operation, but nothing stops the write itself). Pass the client whenever
  // the caller can.
  client?: UnsafeCapableClient,
  // Internal: the transaction the Unsafe surface binds its executors to, set
  // when rebuilding the context inside `transaction()` (ADR-0056).
  _unsafeTransaction?: UnsafeTransactionScope,
  // Internal (ADR-0028, issue #1348): the base-client context a
  // transaction-boundary hook reached through this one must actually be
  // invoked with. Set when this call builds a context bound to (or joining) a
  // transaction — `context.transaction()`'s own transaction-child — and
  // carried through by `sudo()`/`withSession()` unchanged; omitted for a
  // fresh, non-transactional context, which is its own base.
  _baseContext?: AccessContext,
): StackContext<AccessControlledDB> {
  assertValidSession(givenSession)
  const session = givenSession === null ? null : sealSession(givenSession)

  // Broad type to allow dynamic model access; populated by populateDbDelegate below.
  const db: Record<string, unknown> = {}

  const openTransaction = transactionOpenerFor(config, client, _unsafeTransaction)

  const lock = rowLockSeat(client, _unsafeTransaction)

  const unsafe: UnsafeSurface =
    client === undefined
      ? unavailableUnsafeSurface()
      : _unsafeTransaction === undefined
        ? createUnsafeSurface(client)
        : watchUnsafeReach(
            createUnsafeTransactionSurface(client, _unsafeTransaction),
            _transactionOwner,
          )

  const context: AccessContext = {
    session,
    ormHandle,
    db: db as AccessControlledDB,
    storage: storage ?? {
      uploadFile: async () => {
        throw new Error(
          'No storage providers configured. Add storage providers to your opensaas.config.ts',
        )
      },
      uploadImage: async () => {
        throw new Error(
          'No storage providers configured. Add storage providers to your opensaas.config.ts',
        )
      },
      deleteFile: async () => {
        throw new Error(
          'No storage providers configured. Add storage providers to your opensaas.config.ts',
        )
      },
      deleteImage: async () => {
        throw new Error(
          'No storage providers configured. Add storage providers to your opensaas.config.ts',
        )
      },
    },
    // Reuse already-initialised plugin services when rebinding to a transaction
    // client, otherwise start empty and populate via plugin runtimes below.
    // Null-prototype: keyed by author-supplied plugin names, so a plugin named
    // `__proto__` must not reach the object's actual prototype, and a lookup
    // of a name nobody registered (`constructor`, `toString`, …) must come
    // back `undefined` rather than an inherited function.
    plugins: _sharedPlugins ?? nullPrototypeRegistry(),
    _isSudo,
    _resolveOutputChain: [],
    _transactionOwner,
    _transactionOpener: openTransaction,
    _rowLock: lock,
    _config: config,
    _baseContext,
  }
  withOwnSessionVocabulary(context, config)
  withSingletonProbe(context)

  populateDbDelegate(db, config, ormHandle, context, lock)

  // Skipped when reusing shared plugins (transaction rebind) so runtimes — and
  // any side effects they carry — run exactly once per top-level context.
  if (!_sharedPlugins) {
    const pluginsToExecute = config._plugins || config.plugins || []
    for (const plugin of pluginsToExecute) {
      if (plugin.runtime) {
        try {
          // Passed as a plain second argument rather than a method on
          // `context` itself — see the `sudo` param doc on `Plugin['runtime']`.
          context.plugins[plugin.name] = plugin.runtime(context, sudo)
        } catch (error) {
          console.error(`Error executing runtime for plugin "${plugin.name}":`, error)
        }
      }
    }
  }

  type WrittenRow = { id: unknown } | null | undefined

  // Returns a result object instead of throwing — required for server actions
  // to work in Next.js production builds.
  async function serverAction(props: ServerActionProps): Promise<
    | { success: true; data: unknown }
    | { success: false; error: string; fieldErrors?: Record<string, string>; code?: string }
    // The distinct shapes below (never `success`) mirror the ServerActionProps
    // variants above — see their comments for the redirect-on-`success`
    // footgun each one avoids.
    | { deleted: number; total: number; reason?: string }
    | { removed: boolean; error?: string; code?: string }
    | {
        created: boolean
        id?: string
        error?: string
        fieldErrors?: Record<string, string>
        code?: string
      }
    | { bulkAction: true; message?: string }
    | { bulkAction: false; error: string; code?: string }
    | { rowAction: true; message?: string }
    | { rowAction: false; error: string; code?: string }
    | { updated: boolean; error?: string; fieldErrors?: Record<string, string>; code?: string }
    | {
        added: boolean
        id?: string
        error?: string
        fieldErrors?: Record<string, string>
        code?: string
      }
    | { linked: boolean; error?: string; fieldErrors?: Record<string, string>; code?: string }
    | { options: RelationshipOption[]; searched: boolean }
  > {
    if (!Object.hasOwn(config.lists, props.listKey)) {
      return {
        success: false,
        error: `List "${props.listKey}" not found in configuration`,
      }
    }
    const listConfig = config.lists[props.listKey]

    const model = db[props.listKey] as {
      create: (args: { data: Record<string, unknown> }) => Promise<WrittenRow>
      update: (args: {
        where: { id: ListIdValue }
        data: Record<string, unknown>
      }) => Promise<WrittenRow>
      delete: (args: { where: { id: ListIdValue } }) => Promise<WrittenRow>
    }

    // Every id here arrived as a string on the wire, and the id type is per
    // list (ADR-0048), so each one is parsed through the one boundary coercion
    // before it reaches the ORM. `null` is an id the list's key type cannot
    // hold — refused here rather than sent on as a `NaN` or a Postgres type
    // error.
    const parseId = (listKey: string, raw: unknown): ListIdValue | null => {
      const parsed = parseListId(config, listKey, raw)
      return parsed.ok ? parsed.value : null
    }

    // Bulk delete: remove each id row-by-row through the secured context,
    // honouring Silent failure — a denied (or missing) row returns `null` and is
    // simply not counted. Returns "N of M" so partial denials are visible without
    // revealing which rows were denied or why. One row's error never aborts the
    // rest.
    if (props.action === 'bulkDelete') {
      let deleted = 0
      let reason: string | undefined
      for (const raw of props.ids) {
        const id = parseId(props.listKey, raw)
        if (id === null) continue
        try {
          const result = await model.delete({ where: { id } })
          if (result !== null && result !== undefined) deleted++
        } catch (error) {
          if (props.ids.length === 1) {
            reason = clientFailure(error, config, props.listKey, props.action).error
          }
        }
      }
      return reason === undefined
        ? { deleted, total: props.ids.length }
        : { deleted, total: props.ids.length, reason }
    }

    // Custom Bulk action (issue #736). Look the declared action up by `key` and
    // run its server-side `handler` over the selected ids with THIS secured
    // context — the handler does its own row-by-row work through `context.db`,
    // so per-id access control and hooks apply and denials stay Silent. The
    // `hasAccess` visibility gate (if any) is re-checked here so a hidden action
    // can never be invoked by a hand-crafted request; the client only ever sends
    // the serialisable `{ key, ids }`, never the handler itself.
    if (props.action === 'bulkAction') {
      const bulkActions = listConfig.ui?.listView?.bulkActions ?? []
      const action = bulkActions.find((a) => a.key === props.key)
      if (!action) {
        return {
          bulkAction: false,
          error: `Bulk action "${props.key}" not found on list "${props.listKey}"`,
        }
      }
      if (!_isSudo) {
        const readable = await checkAccess(listConfig.access?.operation?.query, {
          session: context.session,
          context,
        }).catch((error: unknown) => {
          console.error(`Bulk action "${props.key}" on "${props.listKey}": query rule threw`, error)
          return false
        })
        if (readable !== true && (typeof readable !== 'object' || readable === null)) {
          return { bulkAction: false, error: 'Access denied' }
        }
      }
      if (!(await checkHasAccess(action, context, props.listKey, 'Bulk action'))) {
        return { bulkAction: false, error: 'Access denied' }
      }
      try {
        const result = await transaction(async (tx) =>
          action.handler({
            listKey: props.listKey,
            ids: props.ids,
            context: engineContextOf(tx),
          }),
        )
        return { bulkAction: true, message: result?.message }
      } catch (error) {
        const failure = clientFailure(error, config, props.listKey, props.action, {
          genericMessage: 'Action failed',
        })
        return { bulkAction: false, error: failure.error, code: failure.code }
      }
    }

    // A missing row, a denied row, a failed `hasAccess` and a row that is no
    // longer eligible all answer with this one outcome, so a caller cannot tell
    // them apart (Silent failure).
    if (props.action === 'rowAction') {
      const notRun = { rowAction: false, error: ROW_ACTION_NOT_RUN } as const
      const rowActions = listConfig.ui?.listView?.rowActions ?? []
      const action = rowActions.find((a) => a.key === props.key)
      if (!action) {
        return {
          rowAction: false,
          error: `Row action "${props.key}" not found on list "${props.listKey}"`,
        }
      }
      const id = parseId(props.listKey, props.id)
      if (id === null) return notRun
      if (!(await checkHasAccess(action, context, props.listKey, 'Row action'))) return notRun
      try {
        return await transaction(async (tx) => {
          const list = tx.db[props.listKey]
          const locked = await list
            .where({ id: { equals: id } })
            .forUpdate()
            .first()
          if (locked === null) return notRun
          const item = await list.where({ id: { equals: id } }).first()
          if (item === null) return notRun
          const txContext = engineContextOf(tx)
          if (!isRowActionAvailable(action, props.listKey, item, txContext.session)) {
            return notRun
          }
          const result = await action.handler({
            listKey: props.listKey,
            id,
            item,
            context: txContext,
          })
          return { rowAction: true, message: result?.message } as const
        })
      } catch (error) {
        const failure = clientFailure(error, config, props.listKey, props.action, {
          genericMessage: 'Action failed',
        })
        return { rowAction: false, error: failure.error, code: failure.code }
      }
    }

    // Runs on the RELATED row (ADR-0018 boundary — see ServerActionProps above).
    // Honours Silent failure: an access-denied operation returns `null`, which
    // becomes `{ removed: false }` with a generic reason — never leaking whether
    // the row was denied or absent.
    if (props.action === 'removeRelated') {
      const relatedId = parseId(props.listKey, props.id)
      if (relatedId === null) return { removed: false, error: 'Access denied or operation failed' }
      try {
        let result: WrittenRow = null
        if (props.mode === 'delete') {
          result = await model.delete({ where: { id: relatedId } })
        } else {
          // Disconnect: an UPDATE on the related list nulling its back-reference,
          // never a delete — the row itself survives. A non-owning back-reference
          // (a to-many, the inverse half of a one-to-one, or a synthetic
          // `from_<List>_<field>` back-relation) owns no foreign key to null, so
          // removing that edge is deleting the junction row under its own delete
          // access (`mode: 'delete'`), or nulling the field on the list that DOES
          // own the column, not an update here (ADR-0050, ADR-0018 as amended).
          if (!props.field) {
            return { removed: false, error: 'Missing back-reference field for disconnect' }
          }
          const backRef = classifyBackReference(props.listKey, props.field, config)
          if (backRef.kind === 'notRelationship') {
            return {
              removed: false,
              error: `Field "${props.field}" on list "${props.listKey}" is not a relationship field`,
            }
          }
          if (backRef.kind === 'nonOwning') {
            return {
              removed: false,
              error:
                `Cannot unlink through "${props.field}": a non-owning back-reference owns no ` +
                `foreign key to clear. Remove the row itself instead.`,
            }
          }

          if (props.parentId === undefined) {
            result = await model.update({
              where: { id: relatedId },
              data: { [props.field]: null },
            })
          } else {
            // Lock-then-compare (#1358): `props.parentId` is the caller's stale
            // baseline for what this row points at. The contract names the
            // owning foreign-key column `<field>Id` (relationship-input.ts),
            // which is the key a bare read (no `include`) returns it under.
            const fieldName = props.field
            const foreignKeyColumn = backRef.foreignKey
            const expectedParentId = parseId(backRef.relatedList, props.parentId)
            if (expectedParentId === null) {
              return { removed: false, error: 'Access denied or operation failed' }
            }
            const outcome = await transaction(async (tx) => {
              const relatedList = tx.db[props.listKey]
              // The secured read locks the row, but its columns are pre-lock and
              // may be narrowed by Field Visibility, so the comparison value is
              // re-read unscoped on the transaction's own handle (a second
              // connection deadlocks the dev pool, ADR-0063). A stored link the
              // session's own read cannot see is denied whatever `parentId` was
              // sent, so a guess never confirms a hidden row (#1818).
              const locked = await relatedList
                .where({ id: { equals: relatedId } })
                .forUpdate()
                .first()
              if (locked === null) return 'denied' as const
              const rawModel = engineContextOf(tx).ormHandle[props.listKey]
              if (!isRawRowCollection(rawModel)) return 'denied' as const
              const current = await withOrigin('engine', () =>
                rawModel
                  .where((raw) => {
                    const predicate = raw['id']?.eq?.(relatedId)
                    if (predicate === undefined) {
                      throw new Error(`Cannot query "id" on list "${props.listKey}"`)
                    }
                    return predicate
                  })
                  .select(foreignKeyColumn)
                  .first(),
              )
              // `current` is absent only if the row vanished between the lock
              // above and here, which the lock itself rules out — kept as a
              // defensive branch rather than a non-null assertion.
              if (current === null) return 'denied' as const
              const visible = await relatedList.where({ id: { equals: relatedId } }).first()
              if (visible === null) return 'denied' as const
              const currentParentId = current[foreignKeyColumn]
              if (currentParentId !== null && visible[foreignKeyColumn] === null) {
                return 'denied' as const
              }
              if (currentParentId !== expectedParentId) {
                return visible[foreignKeyColumn] === null
                  ? ('denied' as const)
                  : ('conflict' as const)
              }
              const updated = await relatedList.update({
                where: { id: relatedId },
                data: { [fieldName]: null },
              })
              return updated === null ? ('denied' as const) : ('ok' as const)
            })
            if (outcome === 'conflict') {
              return {
                removed: false,
                error:
                  'This record was linked elsewhere since the form loaded, so the removal here ' +
                  'was skipped. Reload to see its current link.',
              }
            }
            if (outcome === 'denied') {
              return { removed: false, error: 'Access denied or operation failed' }
            }
            return { removed: true }
          }
        }
        if (result === null || result === undefined) {
          return { removed: false, error: 'Access denied or operation failed' }
        }
        return { removed: true }
      } catch (error) {
        return { removed: false, ...clientFailure(error, config, props.listKey, props.action) }
      }
    }

    // Runs on the RELATED list (ADR-0018 boundary — see ServerActionProps above).
    // The back-reference to the parent is set here from `field`/`parentId`, so
    // the client can never re-target the link. Only the foreign-key-owning side
    // owns a column to hold it; a non-owning one is refused below. Honours
    // Silent failure: an access-denied create returns `null`, surfaced as
    // `{ created: false }` with a generic reason (no denied-vs-absent leak).
    if (props.action === 'createRelated') {
      try {
        // Defensive guard (hardening; unreachable from the drawer, which always
        // mounts on a valid back-reference and sends BOTH field and parentId).
        // A lone field/parentId is a malformed direct call — reject it rather
        // than silently skip back-reference injection and let a client-supplied
        // data[field] slip through unguarded to the create.
        if (!!props.field !== !!props.parentId) {
          return {
            created: false,
            error: 'createRelated requires both field and parentId, or neither',
          }
        }
        const data: Record<string, unknown> = { ...props.data }
        if (props.field && props.parentId) {
          const backRef = classifyBackReference(props.listKey, props.field, config)
          // The back-reference must name a relationship field on this list; a
          // non-relationship field would otherwise receive a nonsensical
          // { connect } value. Also hardening — the drawer only ever passes a
          // real relationship back-reference here.
          if (backRef.kind === 'notRelationship') {
            return {
              created: false,
              error: `Field "${props.field}" on list "${props.listKey}" is not a relationship field`,
            }
          }
          // A non-owning back-reference (a to-many, the inverse half of a
          // one-to-one, or a synthetic back-relation) owns no foreign key, so
          // there is no column on the row being created for the parent to go
          // in (ADR-0050).
          if (backRef.kind === 'nonOwning') {
            return {
              created: false,
              error:
                `Cannot preset "${props.field}": a non-owning back-reference owns no foreign key. ` +
                `Link the parent from the side that holds the column.`,
            }
          }
          const parentId = parseId(backRef.relatedList, props.parentId)
          if (parentId === null) {
            return { created: false, error: 'Access denied or operation failed' }
          }
          // The back-reference is set on the SERVER from the trusted parentId,
          // OVERWRITING any client-supplied data[field] spread in above, so a
          // hostile client can never re-target the link.
          data[props.field] = { connect: { id: parentId } }
        }
        const result = await model.create({ data })
        if (result === null || result === undefined) {
          return { created: false, error: 'Access denied or operation failed' }
        }
        const id =
          typeof result === 'object' && result !== null && 'id' in result
            ? String((result as { id: unknown }).id)
            : undefined
        return { created: true, id }
      } catch (error) {
        return { created: false, ...clientFailure(error, config, props.listKey, props.action) }
      }
    }

    // Adds one edge across an explicit junction list by creating the junction
    // row (ADR-0050). Both foreign keys are `connect`s the SERVER composes from
    // the resolved edge, so the payload carries no column of the client's
    // choosing, and the reachability query behind each `connect` keeps an
    // endpoint the caller cannot read indistinguishable from one that is not
    // there. Honours Silent failure: a denied create on the junction list — the
    // list this write is evaluated against, never the parent's — returns
    // `null`, surfaced as `{ added: false }` with the same generic reason an
    // unreachable endpoint gets.
    if (props.action === 'addRelated') {
      const edge = resolveJunctionEdge(config, props.listKey, props.field)
      if (!edge) {
        return {
          added: false,
          error:
            `Cannot link through "${props.listKey}.${props.field}": it is not an edge across an ` +
            `explicit junction list. Write the related row against its own list instead.`,
        }
      }
      const parentId = parseId(props.listKey, props.parentId)
      const targetId = parseId(edge.targetListKey, props.targetId)
      if (parentId === null || targetId === null) {
        return { added: false, error: 'Access denied or operation failed' }
      }
      const junction = db[edge.junctionListKey] as {
        create: (args: { data: Record<string, unknown> }) => Promise<unknown>
      }
      try {
        const result = await junction.create({
          data: {
            [edge.backReferenceField]: { connect: { id: parentId } },
            [edge.targetField]: { connect: { id: targetId } },
          },
        })
        if (result === null || result === undefined) {
          return { added: false, error: 'Access denied or operation failed' }
        }
        const id =
          typeof result === 'object' && result !== null && 'id' in result
            ? String((result as { id: unknown }).id)
            : undefined
        return { added: true, id }
      } catch (error) {
        return {
          added: false,
          ...clientFailure(error, config, edge.junctionListKey, props.action, {
            shownListKey: props.listKey,
          }),
        }
      }
    }

    // The write runs on the RELATED list, so that list's own update access and
    // hooks decide it, never the parent's. Only the foreign-key-owning side
    // owns a column to hold the link. Honours Silent failure: an access-denied
    // update returns `null`, surfaced as `{ linked: false }` with a generic
    // reason.
    if (props.action === 'linkRelated') {
      try {
        const backRef = classifyBackReference(props.listKey, props.field, config)
        if (backRef.kind === 'notRelationship') {
          return {
            linked: false,
            error: `Field "${props.field}" on list "${props.listKey}" is not a relationship field`,
          }
        }
        if (backRef.kind === 'nonOwning') {
          return {
            linked: false,
            error:
              `Cannot link through "${props.field}": a non-owning back-reference owns no foreign key. ` +
              `Link the parent from the side that holds the column.`,
          }
        }
        const relatedId = parseId(props.listKey, props.id)
        const parentId = parseId(backRef.relatedList, props.parentId)
        if (relatedId === null || parentId === null) {
          return { linked: false, error: 'Access denied or operation failed' }
        }
        const result = await model.update({
          where: { id: relatedId },
          data: { [props.field]: { connect: { id: parentId } } },
        })
        if (result === null || result === undefined) {
          return { linked: false, error: 'Access denied or operation failed' }
        }
        return { linked: true }
      } catch (error) {
        return { linked: false, ...clientFailure(error, config, props.listKey, props.action) }
      }
    }

    // Updates ONE scalar field on the RELATED row (ADR-0018 boundary — see
    // ServerActionProps above). Honours Silent failure: an access-denied update
    // returns `null`, surfaced as `{ updated: false }` with a generic reason (no
    // denied-vs-absent leak); a validation/db error surfaces its message and
    // fieldErrors so the cell can revert with a reason and show an inline error.
    if (props.action === 'updateRelated') {
      const relatedId = parseId(props.listKey, props.id)
      if (relatedId === null) return { updated: false, error: 'Access denied or operation failed' }
      try {
        const result = await model.update({
          where: { id: relatedId },
          data: { [props.field]: props.value },
        })
        if (result === null || result === undefined) {
          return { updated: false, error: 'Access denied or operation failed' }
        }
        return { updated: true }
      } catch (error) {
        return { updated: false, ...clientFailure(error, config, props.listKey, props.action) }
      }
    }

    try {
      if (props.action === 'relationshipOptions') {
        const fieldConfig = listConfig.fields[props.field] as
          { type?: string; ref?: string } | undefined
        if (!fieldConfig || fieldConfig.type !== 'relationship' || !fieldConfig.ref) {
          return {
            success: false,
            error: `Field "${props.field}" on list "${props.listKey}" is not a relationship field`,
          }
        }

        const linkedTargetIds = async (
          linkable: Extract<LinkableScope, { kind: 'junction' }>,
        ): Promise<WhereValue[]> => {
          const rows = await context.db[linkable.junctionListKey]
            .where(linkable.linkedRows)
            .limit(LINKED_TARGET_LIMIT)
            .all()
          return rows.flatMap((row) => {
            const id = row[linkable.targetForeignKey]
            return typeof id === 'string' || typeof id === 'number' ? [id] : []
          })
        }
        let relatedListKey = fieldConfig.ref.split('.')[0]
        let scope: Where | undefined
        if (props.linkableFor !== undefined) {
          const parentId = parseId(props.listKey, props.linkableFor)
          if (parentId === null) return { options: [], searched: false }
          const linkable = resolveLinkableScope(config, props.listKey, props.field, parentId)
          if (linkable === null) return { options: [], searched: false }
          relatedListKey = linkable.listKey
          scope =
            linkable.kind === 'where'
              ? linkable.where
              : { id: { notIn: await linkedTargetIds(linkable) } }
        }
        const labelReadable = await isRelationshipLabelReadable(context, config, relatedListKey)
        const options = await getRelationshipOptions(context, config, relatedListKey, {
          labelReadable,
          search: props.search,
          take: props.take,
          selectedIds: props.selectedIds,
          scope,
        })
        const searched =
          relationshipSearchWhere(config, relatedListKey, {
            search: props.search,
            labelReadable,
          }) !== undefined

        return { options, searched }
      }

      let result: WrittenRow = null

      if (props.action === 'create') {
        result = await model.create({ data: props.data })
      } else if (props.action === 'update' || props.action === 'delete') {
        const id = parseId(props.listKey, props.id)
        if (id === null) {
          return { success: false, error: 'Access denied or operation failed' }
        }
        result =
          props.action === 'update'
            ? await model.update({ where: { id }, data: props.data })
            : await model.delete({ where: { id } })
      }

      // Check for access denial (null return from access-controlled operations)
      if (result === null || result === undefined) {
        return {
          success: false,
          error: 'Access denied or operation failed',
        }
      }

      return { success: true, data: { id: result.id } }
    } catch (error) {
      return { success: false, ...clientFailure(error, config, props.listKey, props.action) }
    }
  }

  // Bypasses access control; hooks and validation still run.
  function sudo(): StackContext<AccessControlledDB> {
    return vocabularyDerivedFrom(
      context,
      getContext(
        config,
        ormHandle,
        session,
        context.storage,
        true,
        undefined,
        // ADR-0028: a sudo write issued from inside an owned transaction (e.g.
        // `tx.sudo().db.x.create()`) must still defer to that owner.
        context._transactionOwner,
        client,
        _unsafeTransaction,
        // Carry the same base-client context forward (issue #1348) — sudo()
        // derives a new context, not a new transaction boundary.
        context._baseContext,
      ),
    )
  }

  // Substitutes the session; access control and hooks still run against it
  // (orthogonal to `sudo`, so the receiver's sudo state is preserved).
  function withSession(newSession: Session | null): StackContext<AccessControlledDB> {
    return vocabularyDerivedFrom(
      context,
      getContext(
        config,
        ormHandle,
        newSession,
        context.storage,
        _isSudo,
        undefined,
        // ADR-0028: a write issued from inside an owned transaction (e.g.
        // `tx.withSession(s).db.x.create()`) must still defer to that owner.
        context._transactionOwner,
        client,
        _unsafeTransaction,
        // Carry the same base-client context forward (issue #1348) — withSession()
        // derives a new context, not a new transaction boundary.
        context._baseContext,
      ),
    )
  }

  // Interactive, hook-firing transaction (#614). See the `transaction` doc on
  // `StackContext` above for the atomicity/isolation/retry contract.
  //
  // This call OWNS a deferral registry for its callback's writes (ADR-0028):
  // it always observes when its own callback settles — resolve/reject — even
  // when the underlying client cannot open a real interactive transaction, so
  // every `txContext.db.*` write defers its transaction-boundary bracket here
  // instead of firing eagerly, and this call flushes them with the real
  // outcome once the callback (and any real transaction) has settled. A
  // `transaction()` nested inside another joins the outer owner's queue
  // rather than creating a second one.
  function transaction<T>(
    fn: (txContext: StackTransactionContext<AccessControlledDB>) => Promise<T>,
  ): Promise<T> {
    if (context._transactionOwner) {
      return joinNested(
        fn,
        transactionFace(returned, lock, context._transactionOwner),
        context._transactionOwner,
      )
    }

    const registry = new TransactionRegistry()
    const ormClient = ormHandle as unknown as TransactionCapable

    const settled = runTransactionBody(fn, registry, ormClient).then((result) => {
      if (registry.hasWritten) context._invalidateSessionVocabulary?.()
      return result
    })

    return settleTransactionOwner(settled, registry, config)
  }

  function runTransactionBody<T>(
    fn: (txContext: StackTransactionContext<AccessControlledDB>) => Promise<T>,
    registry: TransactionRegistry,
    ormClient: TransactionCapable,
  ): Promise<T> {
    const child = (
      ormHandle: OrmClient,
      unsafeTransaction?: UnsafeTransactionScope,
    ): StackTransactionContext<AccessControlledDB> =>
      transactionFace(
        getContext(
          config,
          ormHandle,
          session,
          context.storage,
          _isSudo,
          context.plugins,
          registry,
          client,
          unsafeTransaction,
          // This transaction is opening fresh here, so its own base is this
          // context — or, if this context already carries one (defence in
          // depth; `context._transactionOwner` being unset here should
          // already imply it doesn't), that same base (issue #1348).
          context._baseContext ?? context,
        ),
        rowLockSeat(client, unsafeTransaction),
        registry,
      )

    // Known limits: this branch hands `fn` a context whose `unsafe` is built
    // over the outer client, because a Prisma 7 transaction client carries no
    // `sql`/`orm` lanes to derive an `UnsafeTransactionScope` from. It is
    // unreachable while `$transaction` is a name no Prisma 8 object carries;
    // the moment the engine's handle becomes transaction-capable and takes
    // this branch, the scope has to be derived here too or `tx.unsafe` starts
    // executing outside the transaction it opened.
    if (typeof ormClient.$transaction === 'function') {
      return ormClient.$transaction(async (tx) => {
        const result = await fn(child(tx))
        throwIfPoisoned(registry)
        return result
      }) as Promise<T>
    }

    // Prisma 8's transaction holds a pooled connection for the whole callback,
    // so the engine's handle is rebound to the transaction's own collections:
    // a `db` left on the outer handle would auto-commit outside the open
    // transaction, or wait forever for a second connection the dev database's
    // single-connection pool never frees (ADR-0056, ADR-0063).
    if (openTransaction !== undefined) {
      return openTransaction(async (opened) => {
        const result = await fn(child(opened.ormHandle, opened.unsafe))
        throwIfPoisoned(registry)
        if (!registry.hasReachedUnsafe) return result
        await createLivenessProbe(client?.raw, opened.unsafe)?.().catch((aborted: unknown) => {
          throw new TransactionRolledBackError({ cause: registry.poisonCause ?? aborted })
        })
        return result
      })
    }

    // Already inside a transaction someone else opened: run directly, because
    // hook and access semantics are identical and the atomicity comes from
    // that enclosing transaction (ADR-0028).
    if (_unsafeTransaction !== undefined) {
      return fn(child(ormHandle, _unsafeTransaction)).then((result) => {
        throwIfPoisoned(registry)
        return result
      })
    }

    return Promise.reject(new TransactionUnavailableError())
  }

  const returned: StackContext<AccessControlledDB> & EngineFaced = {
    db: db as AccessControlledDB,
    session,
    unsafe,
    storage: context.storage,
    plugins: context.plugins,
    serverAction,
    sudo,
    withSession,
    transaction,
    _isSudo,
    [ENGINE_FACE]: context,
  }
  bindSessionReadOnly(context)
  return bindSessionReadOnly(returned)
}

function vocabularyDerivedFrom(
  receiver: AccessContext,
  derived: StackContext<AccessControlledDB>,
): StackContext<AccessControlledDB> {
  invalidatesSessionVocabularyOf(engineContextOf(derived), receiver)
  return derived
}

/**
 * Complete the normalisation the engine terminal started, for a write.
 *
 * A terminal classifies by SQLSTATE alone — it holds no config, so a `23505`
 * leaves it as a `UniqueConstraintViolation` carrying the constraint
 * name and the generic message. Resolving that name to the OpenSaas fields it
 * covers needs the generated constraint map, which is reached through the
 * config, so the write operations close the gap here (ADR-0042).
 *
 * Reads are not wrapped: no read raises a unique violation, and every other
 * driver failure is already final at the terminal.
 */
function resolvingConstraints<Args extends unknown[], Result>(
  operation: (...args: Args) => Promise<Result>,
  config: OpenSaasConfig,
): (...args: Args) => Promise<Result> {
  return async (...args: Args): Promise<Result> => {
    try {
      return await operation(...args)
    } catch (error) {
      throw normalizeDatabaseError(error, config)
    }
  }
}

/**
 * Populate `target` with the access-controlled CRUD operations for every list,
 * each bound to `ormHandle` and `context`. Used both by {@link getContext} (at
 * request setup) and by the Write Pipeline to rebuild a `db` delegate against a
 * transaction client (ADR-0010), so a hook's `context.db` write participates in
 * the same transaction.
 *
 * The operations capture `ormHandle` at construction, so rebinding to a different
 * client (e.g. a transaction `tx`) requires rebuilding the delegate — which is
 * exactly what this function enables.
 */
export function populateDbDelegate(
  target: Record<string, unknown>,
  config: OpenSaasConfig,
  ormHandle: OrmClient,
  context: AccessContext,
  /** The row-lock lane, on a transaction-bound context alone (ADR-0047). */
  lock?: RowLockLane,
): void {
  const listMembers = assertListMembersResolve(config)
  for (const [listName, listConfig] of Object.entries(config.lists)) {
    const createOp = resolvingConstraints(
      createCreate(listName, listConfig, ormHandle, context, config),
      config,
    )
    const updateOp = resolvingConstraints(
      createUpdate(listName, listConfig, ormHandle, context, config),
      config,
    )
    const operations: Record<string, unknown> = {
      create: createOp,
      update: updateOp,
      delete: resolvingConstraints(
        createDelete(listName, listConfig, ormHandle, context, config),
        config,
      ),
    }

    const read = createSecuredRead({
      listName,
      listConfig,
      ormHandle,
      context,
      config,
      rebindDb: rebindDb(config),
      lock,
    })

    if (listMembers.get(listName)?.singleton === true) {
      operations.get = resolvingConstraints(
        createGet(listName, listConfig, read, context, createOp, lock),
        config,
      )
    } else {
      operations.where = read.where
      operations.orderBy = read.orderBy
      operations.include = read.include
      operations.select = read.select
      operations.limit = read.limit
      operations.offset = read.offset
      operations.distinct = read.distinct
      operations.distinctOn = read.distinctOn
      operations.cursor = read.cursor
      operations.forUpdate = read.forUpdate
      operations.all = read.all
      operations.first = read.first
      operations.nearest = read.nearest
      operations.aggregate = read.aggregate
    }

    target[listName] = operations
  }
}

/**
 * Build a fresh access-controlled `db` delegate bound to `ormHandle` and `context`.
 * Convenience wrapper over {@link populateDbDelegate} returning a new object,
 * used by the Write Pipeline to rebind `db` to a transaction client.
 *
 * The lock lane comes off `context._rowLock`, so a delegate rebuilt inside a
 * transaction keeps the `forUpdate()` its context already had (ADR-0047) — a
 * hook is a caller like any other. Its absence is the caller's statement that
 * this context is not the transaction's.
 */
export function buildDbDelegate(
  config: OpenSaasConfig,
  ormHandle: OrmClient,
  context: AccessContext,
): AccessControlledDB {
  const db: Record<string, unknown> = {}
  populateDbDelegate(db, config, ormHandle, context, context._rowLock)
  return db as AccessControlledDB
}

/** The read binding's `rebindDb`: a hook's `context.db`, built against the hook's own context. */
export function rebindDb(config: OpenSaasConfig): (derived: AccessContext) => AccessControlledDB {
  return (derived) => buildDbDelegate(config, derived.ormHandle, derived)
}

const WRITE_ARG_KEYS = {
  create: ['data'],
  update: ['where', 'data'],
  delete: ['where'],
} as const

function assertWriteArgs(
  args: object | null | undefined,
  listName: string,
  operation: keyof typeof WRITE_ARG_KEYS,
  isSingleton: boolean,
): void {
  const allowed: readonly string[] = WRITE_ARG_KEYS[operation]
  if (args === null || typeof args !== 'object') {
    throw new ValidationError(
      [`${operation}() on "${listName}" takes an argument object with ${allowed.join(', ')}.`],
      {},
    )
  }
  if (operation !== 'delete' && !isPlainObject(Reflect.get(args, 'data'))) {
    throw new ValidationError(
      [`${operation}() on "${listName}" takes \`data\` as an object of field values.`],
      {},
    )
  }
  for (const [key, value] of Object.entries(args)) {
    if (allowed.includes(key) || value === undefined) continue

    const readBack = isSingleton
      ? `context.db.${listName}.get({ include: { … } }) (a singleton has no select)`
      : `context.db.${listName}.where({ id: { equals: row.id } }).${key}(…).first()`
    const reason =
      key === 'select' || key === 'include'
        ? `\`${key}\` is not supported on a write. Write first, then read the row back with ` +
          `${readBack}, inside context.transaction() when the two must be atomic.`
        : `\`${key}\` is not an argument of ${operation}(); it takes ${allowed.join(', ')}.`
    throw new ValidationError([`${operation}() on "${listName}": ${reason}`], {})
  }
}

function createCreate(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  ormHandle: OrmClient,
  context: AccessContext,
  config: OpenSaasConfig,
) {
  // Thin adapter over the Write Pipeline: pick the create strategy, run the
  // canonical secured write sequence, return its result.
  return async (args: { data: Record<string, unknown> }) => {
    assertWriteArgs(args, listName, 'create', resolveListMembers(config, listName).singleton)
    return runWritePipeline({
      listName,
      listConfig,
      ormHandle,
      context,
      config,
      inputData: args.data,
      strategy: createWriteStrategy(listName, listConfig, config),
    })
  }
}

function createUpdate(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  ormHandle: OrmClient,
  context: AccessContext,
  config: OpenSaasConfig,
) {
  // Thin adapter over the Write Pipeline: pick the update strategy, run the
  // canonical secured write sequence, return its result.
  return async (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
    // Runs before the pipeline's access gate — a `where` the engine cannot
    // lower is the caller's own shape error, not a denial.
    assertWriteArgs(args, listName, 'update', resolveListMembers(config, listName).singleton)
    assertIdentityWhere(args.where, listName, 'update')

    return runWritePipeline({
      listName,
      listConfig,
      ormHandle,
      context,
      config,
      inputData: args.data,
      strategy: updateWriteStrategy(listName, listConfig, config, args.where),
    })
  }
}

function createDelete(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  ormHandle: OrmClient,
  context: AccessContext,
  config: OpenSaasConfig,
) {
  // Thin adapter over the Write Pipeline: pick the delete strategy, run the
  // canonical secured write sequence, return its result.
  return async (args: { where: Record<string, unknown> }) => {
    assertWriteArgs(args, listName, 'delete', resolveListMembers(config, listName).singleton)
    assertIdentityWhere(args.where, listName, 'delete')

    return runWritePipeline({
      listName,
      listConfig,
      ormHandle,
      context,
      config,
      inputData: undefined,
      strategy: deleteWriteStrategy(listName, listConfig, config, args.where),
    })
  }
}

/**
 * A singleton's `get({ include })` has no refinement to hand a nested shape
 * to: there is one row, so `where`/`orderBy`/`take` on a related list have
 * nothing to scope against. A non-boolean entry — `{ posts: { take: 5 } }` —
 * used to be treated as truthy and include the relation whole, silently
 * discarding the bound the caller wrote. Refuse it instead of guessing at
 * semantics for it (issue #1371).
 */
function assertBooleanInclude(
  include: Record<string, unknown> | undefined,
  listName: string,
): asserts include is Record<string, boolean> | undefined {
  if (!include) return

  for (const [key, value] of Object.entries(include)) {
    if (typeof value === 'boolean') continue

    throw new ValidationError(
      [
        `get() on "${listName}" received a non-boolean value for include.${key}. A singleton's ` +
          `get() accepts only \`true\`/\`false\` per relation — there is one row, so a nested ` +
          `refinement (\`where\`, \`take\`, \`select\`, …) has nothing to scope. Pass ` +
          `\`{ ${key}: true }\` to include the relation whole.`,
      ],
      {},
    )
  }
}

/**
 * A singleton's read. The composed read is not offered on a singleton
 * (`populateDbDelegate` wires it in the other branch), but the engine drives it
 * here: `get()` resolves the one row through the same secured path an ordinary
 * list reads through, so operation access, the Access Filter, Field Visibility
 * and the related lists' own `query` access are the composed read's and not a
 * second copy of them.
 *
 * `null` from the read is denied-or-absent, so the auto-create below runs only
 * once the read has answered nothing — a denied session gets `null`, not a row.
 *
 * Known limits: auto-create fires only for a `query` rule that answered a
 * strict `true`, or under `sudo`. A rule that answered a filter scopes the read
 * rather than opening it, and there is no row yet to test that filter against,
 * so the create is refused and `get()` answers `null` — the same `null` a
 * denied or an absent row answers with.
 */
async function tookSingletonLock(lock: RowLockLane, listName: string): Promise<boolean> {
  try {
    await lock.advisory(`opensaas:singleton-create:${listName}`)
    return true
  } catch (error) {
    if (error instanceof RowLockLaneUnavailableError) return false
    throw error
  }
}

function createGet(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  read: SecuredQuery,
  context: AccessContext,
  createFn: (args: { data: Record<string, unknown> }) => Promise<OrmRow | null>,
  lock?: RowLockLane,
) {
  return async (args?: {
    include?: Record<string, unknown>
    // `select` is not honoured — accepted only so the no-op can be made visible.
    select?: Record<string, unknown>
  }) => {
    warnIfSelectIgnored(args, listName, 'get')
    assertBooleanInclude(args?.include, listName)

    const scoped = Object.entries(args?.include ?? {}).reduce(
      (query, [name, requested]) => (requested ? query.include(name) : query),
      read,
    )

    const item = await scoped.first()
    if (item) return item

    if (!autoCreates(listConfig)) return null

    // `first()` conflates denied with absent, and auto-create must fire only on
    // absent — a denied session that provoked a create would both write a row it
    // may not read and turn the read's silence into an observable side effect.
    // Only a strict `true` clears the create: a filter scopes rather than opens,
    // and `false`, a missing rule and anything else are denials. This is the one
    // place the query rule is consulted directly; the read above owns every
    // other use of it.
    if (!context._isSudo) {
      const readable = await checkAccess(listConfig.access?.operation?.query, {
        session: context.session,
        context,
      })
      if (readable !== true) return null
    }

    if (lock !== undefined && (await tookSingletonLock(lock, listName))) {
      const settled = await scoped.first()
      if (settled) return settled
    }

    try {
      await createFn({ data: {} })
    } catch (error) {
      const raced = await scoped.first().catch(() => null)
      if (raced) return raced
      throw error
    }
    return await scoped.first()
  }
}
