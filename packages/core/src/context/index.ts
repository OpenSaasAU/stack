import { readHookContext } from '../hooks/hook-context.js'
import type { OpenSaasConfig, ListConfig } from '../config/types.js'
import type { Session, AccessContext, AccessControlledDB, StorageUtils } from '../access/index.js'
import { checkAccess, SingletonRowUnavailableError } from '../access/index.js'
import { classifyRowIndependentRead } from '../access/field-access.js'
import { bindSessionReadOnly, sealSession } from '../access/actor.js'
import { ValidationError, DatabaseError, isPlainObject } from '../hooks/index.js'
import { UsageError } from '../lib/validation-error.js'
import { FieldWriteRefusedError } from '../lib/validation-error.js'
import { UniqueConstraintViolation } from '../lib/database-errors.js'
import { databaseErrorMessage, normalizeDatabaseError } from '../lib/prisma-errors.js'
import { isClientSafeError } from '../lib/client-safe-error.js'
import { nullPrototypeRegistry } from '../lib/null-prototype-registry.js'
import { warnOnce } from '../lib/warn-once.js'
import { isRelationshipField } from '../fields/index.js'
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
import type { AnyExpression } from '@prisma/orm-family-sql/relational-core'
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
  unhandledMember,
} from '../members/list-members.js'
import { parseListId, type ListIdValue } from '../contract/id-boundary.js'
import { changedSinceOpened, readFormValues } from './opened-values.js'
import { reportAfterTransactionFailures } from './transaction-boundary.js'
import { isRowActionAvailable } from '../config/row-action-availability.js'
import { checkHasAccess } from '../config/has-access-gate.js'
import {
  TransactionRegistry,
  assertLevelJoinable,
  TransactionIsolationError,
  TransactionRolledBackError,
  type AfterTransactionFailure,
  type TransactionOptions,
} from '../access/transaction-registry.js'
export { TransactionIsolationError, TransactionRolledBackError }
import type { TransactionSettleOutcome } from '../access/transaction-registry.js'

const LINKED_TARGET_LIMIT = 1000

/** The most ids one `bulkDelete` or `bulkAction` server action takes. */
export const BULK_ACTION_ID_LIMIT = 1000

const CHANGED_SINCE_OPENED =
  'Someone else changed this record since you opened it, so nothing was saved.'

const MALFORMED_ACTION = { success: false, error: 'Access denied' } as const

function isBulkIdList(ids: unknown): ids is string[] {
  return (
    Array.isArray(ids) &&
    ids.length <= BULK_ACTION_ID_LIMIT &&
    ids.every((id) => typeof id === 'string')
  )
}

export type ServerActionProps =
  | { listKey: string; action: 'create'; data: Record<string, unknown> }
  | {
      listKey: string
      action: 'update'
      id: string
      data: Record<string, unknown>
      /**
       * What the form held for the fields in `data` when it opened. When one is
       * stored differently now, nothing is written and the answer carries the
       * stored values as `changed`.
       */
      opened?: Record<string, unknown>
    }
  | { listKey: string; action: 'delete'; id: string }
  | { listKey: string; action: 'bulkDelete'; ids: string[] }
  | { listKey: string; action: 'bulkAction'; key: string; ids: string[] }
  | { listKey: string; action: 'rowAction'; key: string; id: string }
  | {
      listKey: string
      action: 'removeRelated'
      mode: 'disconnect' | 'delete'
      id: string
      field?: string
      parentId?: string
    }
  | {
      listKey: string
      action: 'updateRelated'
      id: string
      field: string
      value: unknown
      /**
       * What the cell held when it was opened for editing. When the row stores
       * something else now, nothing is written and the answer carries the
       * stored value as `changed`.
       */
      opened?: unknown
    }
  | {
      listKey: string
      action: 'createRelated'
      data: Record<string, unknown>
      field?: string
      parentId?: string
    }
  | {
      listKey: string
      action: 'addRelated'
      field: string
      parentId: string
      targetId: string
    }
  | {
      listKey: string
      action: 'linkRelated'
      id: string
      field: string
      parentId: string
    }
  | {
      listKey: string
      action: 'relationshipOptions'
      field: string
      search?: string
      take?: number
      selectedIds?: string[]
      /** Leave out the records already linked to this row of `listKey` through `field`. */
      linkableFor?: string
      /** Leave this record of the related list out, so a self-referential field cannot offer a row as its own parent. */
      excludeId?: string
    }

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
    default:
      return unhandledMember(member)
  }
}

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

  throw new UsageError(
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

type OrmListShape = ReadonlyArray<{ readonly listKey: string; readonly namespaceName: string }>

function ormListShapeFor(config: OpenSaasConfig): OrmListShape {
  return Object.entries(config.lists).map(([listKey, listConfig]) => ({
    listKey,
    namespaceName: listConfig.db?.schema ?? DEFAULT_NAMESPACE,
  }))
}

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
  return <T>(
    run: (opened: OpenedTransaction) => Promise<T>,
    options?: TransactionOptions,
  ): Promise<T> =>
    client.transaction(async (tx) => {
      const { handle } = resolveOrmHandle(shape, tx.orm)
      if (handle === undefined) throw new TransactionOrmHandleError()
      return await run({ ormHandle: handle, unsafe: tx, rowLock: rowLockSeat(client, tx) })
    }, options)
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
  if (registry.isPoisoned) throw registry.rolledBackError()
}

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
  options: TransactionOptions | undefined,
): Promise<T> {
  assertLevelJoinable(options, owner.isolationLevel)
  try {
    return await fn(face)
  } catch (err) {
    owner.poison(err, 'nested-transaction')
    throw err
  }
}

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
      options?: TransactionOptions,
    ): Promise<T> => joinNested(fn, face, owner, options),
  }
  return bindSessionReadOnly(face)
}

function logDatabaseFailure(error: unknown, listKey: string, action: string): void {
  if (!(error instanceof DatabaseError)) return
  if (error instanceof UniqueConstraintViolation && error.fields.length > 0) {
    console.error(
      `"${action}" on list "${listKey}" refused by ${error.constraintName ?? error.fields.join(', ')}: ${error.message}`,
    )
    return
  }
  console.error(`Database error on "${action}" for list "${listKey}":`, error.cause ?? error)
}

function withoutSession<TResult extends object>(result: TResult): TResult & { noSession?: true } {
  return 'error' in result ? { ...result, noSession: true } : result
}

function changedOf(result: { changed?: number } | void): { changed?: number } {
  return typeof result?.changed === 'number' ? { changed: result.changed } : {}
}

const ROW_ACTION_NOT_RUN = 'This action was not run'

const ACTION_DENIED = { success: false, error: 'Access denied or operation failed' } as const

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
  if (normalized instanceof FieldWriteRefusedError) {
    return {
      error: `Cannot ${normalized.operation} "${normalized.fieldName}": it is not a field this session can write.`,
    }
  }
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
  _sharedPlugins?: Record<string, unknown>,
  _transactionOwner?: TransactionRegistry,
  client?: UnsafeCapableClient,
  _unsafeTransaction?: UnsafeTransactionScope,
  _baseContext?: AccessContext,
): StackContext<AccessControlledDB> {
  assertValidSession(givenSession)
  const session = givenSession === null ? null : sealSession(givenSession)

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
    plugins: _sharedPlugins ?? nullPrototypeRegistry(),
    _isSudo,
    _resolveOutputChain: [],
    _transactionOwner,
    isTransactionBound: _transactionOwner !== undefined,
    transactionId: _transactionOwner?.id,
    _transactionOpener: openTransaction,
    _rowLock: lock,
    _config: config,
    _baseContext,
  }
  withOwnSessionVocabulary(context, config)
  withSingletonProbe(context)

  populateDbDelegate(db, config, ormHandle, context, lock)

  if (!_sharedPlugins) {
    const pluginsToExecute = config._plugins || config.plugins || []
    for (const plugin of pluginsToExecute) {
      if (plugin.runtime) {
        try {
          context.plugins[plugin.name] = plugin.runtime(context, sudo)
        } catch (error) {
          console.error(`Error executing runtime for plugin "${plugin.name}":`, error)
        }
      }
    }
  }

  type WrittenRow = { id: unknown } | null | undefined

  async function listQueryable(
    listConfig: OpenSaasConfig['lists'][string],
    listKey: string,
    caller = 'Admin action',
  ): Promise<boolean> {
    const readable = await checkAccess(listConfig.access?.operation?.query, {
      session: context.session,
      context,
    }).catch((error: unknown) => {
      console.error(`${caller} on "${listKey}": query rule threw`, error)
      return false
    })
    return readable === true || (typeof readable === 'object' && readable !== null)
  }

  async function updateUnlessChanged(
    listKey: string,
    id: ListIdValue,
    data: Record<string, unknown>,
    opened: Record<string, unknown>,
  ) {
    const listConfig = config.lists[listKey]
    const denied = { success: false, error: 'Access denied or operation failed' } as const

    return transaction(async (tx) => {
      const txContext = engineContextOf(tx)
      const read = createSecuredRead({
        listName: listKey,
        listConfig,
        ormHandle: txContext.ormHandle,
        context: txContext,
        config,
        rebindDb: rebindDb(config),
        lock: txContext._rowLock,
      })
      const locked = await read
        .where({ id: { equals: id } })
        .forUpdate()
        .first()
      if (locked === null) return denied
      const changed = await changedSinceOpened({ read, listConfig, id, data, opened })
      if (changed === null) return denied
      if (Object.keys(changed).length > 0) {
        return { success: false, error: CHANGED_SINCE_OPENED, changed } as const
      }

      const updated = await tx.db[listKey].update({ where: { id }, data })
      if (updated === null) return denied
      const saved = await readFormValues({
        read,
        listConfig,
        id,
        fieldNames: Object.keys(data),
      })
      return { success: true, data: { id: updated.id, saved: saved ?? {} } } as const
    })
  }

  async function serverAction(props: ServerActionProps) {
    const result = await runServerAction(props)
    return session === null && !_isSudo ? withoutSession(result) : result
  }

  async function runServerAction(props: ServerActionProps): Promise<
    | { success: true; data: unknown }
    | {
        success: false
        error: string
        fieldErrors?: Record<string, string>
        code?: string
        changed?: Record<string, unknown>
      }
    | { deleted: number; total: number; reason?: string }
    | { removed: boolean; error?: string; code?: string }
    | {
        created: boolean
        id?: string
        error?: string
        fieldErrors?: Record<string, string>
        code?: string
      }
    | { bulkAction: true; message?: string; changed?: number }
    | { bulkAction: false; error: string; code?: string }
    | { rowAction: true; message?: string; changed?: number }
    | { rowAction: false; error: string; code?: string }
    | { updated: true; saved?: Record<string, unknown> }
    | {
        updated: false
        error?: string
        fieldErrors?: Record<string, string>
        code?: string
        changed?: Record<string, unknown>
      }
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
    if (!isPlainObject(props) || typeof props.listKey !== 'string') return MALFORMED_ACTION
    if (!Object.hasOwn(config.lists, props.listKey)) return ACTION_DENIED
    const listConfig = config.lists[props.listKey]

    const model = db[props.listKey] as {
      create: (args: { data: Record<string, unknown> }) => Promise<WrittenRow>
      update: (args: {
        where: { id: ListIdValue }
        data: Record<string, unknown>
      }) => Promise<WrittenRow>
      delete: (args: { where: { id: ListIdValue } }) => Promise<WrittenRow>
    }

    const parseId = (listKey: string, raw: unknown): ListIdValue | null => {
      const parsed = parseListId(config, listKey, raw)
      return parsed.ok ? parsed.value : null
    }

    if (props.action === 'bulkDelete') {
      if (!isBulkIdList(props.ids)) return { deleted: 0, total: 0, reason: 'Access denied' }
      let deleted = 0
      let reason: string | undefined
      for (const raw of props.ids) {
        const id = parseId(props.listKey, raw)
        if (id === null) continue
        try {
          const result = await model.delete({ where: { id } })
          if (result !== null && result !== undefined) deleted++
        } catch (error) {
          const failure = clientFailure(error, config, props.listKey, props.action)
          if (props.ids.length === 1) reason = failure.error
        }
      }
      return reason === undefined
        ? { deleted, total: props.ids.length }
        : { deleted, total: props.ids.length, reason }
    }

    if (props.action === 'bulkAction') {
      if (!isBulkIdList(props.ids)) return { bulkAction: false, error: 'Access denied' }
      const bulkActions = listConfig.ui?.listView?.bulkActions ?? []
      const action = bulkActions.find((a) => a.key === props.key)
      if (!action) {
        return {
          bulkAction: false,
          error: `Bulk action "${props.key}" not found on list "${props.listKey}"`,
        }
      }
      if (
        !_isSudo &&
        !(await listQueryable(listConfig, props.listKey, `Bulk action "${props.key}"`))
      ) {
        return { bulkAction: false, error: 'Access denied' }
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
        return { bulkAction: true, message: result?.message, ...changedOf(result) }
      } catch (error) {
        const failure = clientFailure(error, config, props.listKey, props.action, {
          genericMessage: 'Action failed',
        })
        return { bulkAction: false, error: failure.error, code: failure.code }
      }
    }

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
          return { rowAction: true, message: result?.message, ...changedOf(result) } as const
        })
      } catch (error) {
        const failure = clientFailure(error, config, props.listKey, props.action, {
          genericMessage: 'Action failed',
        })
        return { rowAction: false, error: failure.error, code: failure.code }
      }
    }

    if (props.action === 'removeRelated') {
      const relatedId = parseId(props.listKey, props.id)
      if (relatedId === null) return { removed: false, error: 'Access denied or operation failed' }
      try {
        let result: WrittenRow = null
        if (props.mode === 'delete') {
          result = await model.delete({ where: { id: relatedId } })
        } else {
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
            const fieldName = props.field
            const foreignKeyColumn = backRef.foreignKey
            const expectedParentId = parseId(backRef.relatedList, props.parentId)
            if (expectedParentId === null) {
              return { removed: false, error: 'Access denied or operation failed' }
            }
            const outcome = await transaction(async (tx) => {
              const relatedList = tx.db[props.listKey]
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

    if (props.action === 'createRelated') {
      try {
        if (!!props.field !== !!props.parentId) {
          return {
            created: false,
            error: 'createRelated requires both field and parentId, or neither',
          }
        }
        const data: Record<string, unknown> = { ...props.data }
        if (props.field && props.parentId) {
          const backRef = classifyBackReference(props.listKey, props.field, config)
          if (backRef.kind === 'notRelationship') {
            return {
              created: false,
              error: `Field "${props.field}" on list "${props.listKey}" is not a relationship field`,
            }
          }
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

    if (props.action === 'updateRelated') {
      const relatedId = parseId(props.listKey, props.id)
      if (relatedId === null) return { updated: false, error: 'Access denied or operation failed' }
      try {
        const data = { [props.field]: props.value }
        if (props.opened !== undefined) {
          const answer = await updateUnlessChanged(props.listKey, relatedId, data, {
            [props.field]: props.opened,
          })
          if (answer.success) return { updated: true, saved: answer.data.saved }
          const { success: updated, ...refusal } = answer
          return { updated, ...refusal }
        }
        const result = await model.update({ where: { id: relatedId }, data })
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
        const fieldConfig = Object.hasOwn(listConfig.fields, props.field)
          ? listConfig.fields[props.field]
          : undefined
        if (!isRelationshipField(fieldConfig) || !fieldConfig.ref) {
          return ACTION_DENIED
        }
        if (!_isSudo && !(await listQueryable(listConfig, props.listKey))) return ACTION_DENIED
        if (
          (await classifyRowIndependentRead(fieldConfig.access, {
            session: context.session,
            context,
          })) === 'deny'
        ) {
          return ACTION_DENIED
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
        if (props.excludeId !== undefined && relatedListKey === props.listKey) {
          const excluded = parseId(relatedListKey, props.excludeId)
          if (excluded !== null) {
            const notSelf: Where = { id: { notIn: [excluded] } }
            scope = scope ? { AND: [scope, notSelf] } : notSelf
          }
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
        if (props.action === 'update' && props.opened !== undefined) {
          return isPlainObject(props.opened) && isPlainObject(props.data)
            ? await updateUnlessChanged(props.listKey, id, props.data, props.opened)
            : MALFORMED_ACTION
        }
        result =
          props.action === 'update'
            ? await model.update({ where: { id }, data: props.data })
            : await model.delete({ where: { id } })
      }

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
        context._transactionOwner,
        client,
        _unsafeTransaction,
        context._baseContext,
      ),
    )
  }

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
        context._transactionOwner,
        client,
        _unsafeTransaction,
        context._baseContext,
      ),
    )
  }

  function transaction<T>(
    fn: (txContext: StackTransactionContext<AccessControlledDB>) => Promise<T>,
    options?: TransactionOptions,
  ): Promise<T> {
    if (context._transactionOwner) {
      return joinNested(
        fn,
        transactionFace(returned, lock, context._transactionOwner),
        context._transactionOwner,
        options,
      )
    }

    const registry = new TransactionRegistry(options)
    const settled = runTransactionBody(fn, registry, options).then((result) => {
      if (registry.hasWritten) context._invalidateSessionVocabulary?.()
      return result
    })

    return settleTransactionOwner(settled, registry, config)
  }

  async function runTransactionBody<T>(
    fn: (txContext: StackTransactionContext<AccessControlledDB>) => Promise<T>,
    registry: TransactionRegistry,
    options: TransactionOptions | undefined,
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
          context._baseContext ?? context,
        ),
        rowLockSeat(client, unsafeTransaction),
        registry,
      )

    if (openTransaction !== undefined) {
      return openTransaction(async (opened) => {
        const result = await fn(child(opened.ormHandle, opened.unsafe))
        throwIfPoisoned(registry)
        if (!registry.hasReachedUnsafe) return result
        await createLivenessProbe(client?.raw, opened.unsafe)?.().catch((aborted: unknown) => {
          throw registry.isPoisoned
            ? registry.rolledBackError()
            : new TransactionRolledBackError({ cause: aborted })
        })
        return result
      }, options)
    }

    if (_unsafeTransaction !== undefined) {
      assertLevelJoinable(options, 'ReadCommitted')
      return fn(child(ormHandle, _unsafeTransaction)).then((result) => {
        throwIfPoisoned(registry)
        return result
      })
    }

    throw new TransactionUnavailableError()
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
    isTransactionBound: context.isTransactionBound,
    transactionId: context.transactionId,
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
 * transaction client (ADR-0050), so a hook's `context.db` write participates in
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
      const get = resolvingConstraints(
        createGet(listName, listConfig, read, context, createOp, lock),
        config,
      )
      operations.get = get
      operations.getOrThrow = async (args?: Parameters<typeof get>[0]) => {
        const row = await get(args)
        if (row === null || row === undefined) throw new SingletonRowUnavailableError(listName)
        return row
      }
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

/**
 * The read binding's `rebindDb`: a hook's `context.db`, built against the
 * hook's own context and its config, so a procedure's access overrides stop at
 * the procedure's own calls (ADR-0086).
 */
export function rebindDb(config: OpenSaasConfig): (derived: AccessContext) => AccessControlledDB {
  return (derived) => buildDbDelegate(derived._config ?? config, derived.ormHandle, derived)
}

const WRITE_ARG_KEYS = {
  create: ['data', 'hookContext'],
  update: ['where', 'data', 'hookContext'],
  delete: ['where', 'hookContext'],
} as const

function assertWriteArgs(
  args: object | null | undefined,
  listName: string,
  operation: keyof typeof WRITE_ARG_KEYS,
  isSingleton: boolean,
): void {
  const allowed: readonly string[] = WRITE_ARG_KEYS[operation]
  if (args === null || typeof args !== 'object') {
    throw new UsageError(
      [`${operation}() on "${listName}" takes an argument object with ${allowed.join(', ')}.`],
      {},
    )
  }
  if (operation !== 'delete' && !isPlainObject(Reflect.get(args, 'data'))) {
    throw new UsageError(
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
    throw new UsageError([`${operation}() on "${listName}": ${reason}`], {})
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
  return async (args: { data: Record<string, unknown>; hookContext?: unknown }) => {
    assertWriteArgs(args, listName, 'create', resolveListMembers(config, listName).singleton)
    return runWritePipeline({
      listName,
      listConfig,
      ormHandle,
      context,
      config,
      inputData: args.data,
      hookContext: readHookContext(
        args.hookContext,
        listConfig.hookContext,
        `create() on "${listName}"`,
      ),
      strategy: createWriteStrategy(listName, listConfig, config, args.data),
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
  return async (args: {
    where: Record<string, unknown>
    data: Record<string, unknown>
    hookContext?: unknown
  }) => {
    assertWriteArgs(args, listName, 'update', resolveListMembers(config, listName).singleton)
    assertIdentityWhere(args.where, listName, 'update')

    return runWritePipeline({
      listName,
      listConfig,
      ormHandle,
      context,
      config,
      inputData: args.data,
      hookContext: readHookContext(
        args.hookContext,
        listConfig.hookContext,
        `update() on "${listName}"`,
      ),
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
  return async (args: { where: Record<string, unknown>; hookContext?: unknown }) => {
    assertWriteArgs(args, listName, 'delete', resolveListMembers(config, listName).singleton)
    assertIdentityWhere(args.where, listName, 'delete')

    return runWritePipeline({
      listName,
      listConfig,
      ormHandle,
      context,
      config,
      inputData: undefined,
      hookContext: readHookContext(
        args.hookContext,
        listConfig.hookContext,
        `delete() on "${listName}"`,
      ),
      strategy: deleteWriteStrategy(listName, listConfig, config, args.where),
    })
  }
}

function assertBooleanInclude(
  include: Record<string, unknown> | undefined,
  listName: string,
): asserts include is Record<string, boolean> | undefined {
  if (!include) return

  for (const [key, value] of Object.entries(include)) {
    if (typeof value === 'boolean') continue

    throw new UsageError(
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
  return async (args?: { include?: Record<string, unknown>; select?: Record<string, unknown> }) => {
    warnIfSelectIgnored(args, listName, 'get')
    assertBooleanInclude(args?.include, listName)

    const scoped = Object.entries(args?.include ?? {}).reduce(
      (query, [name, requested]) => (requested ? query.include(name) : query),
      read,
    )

    const item = await scoped.first()
    if (item) return item

    if (!autoCreates(listConfig)) return null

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
