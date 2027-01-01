import type { OpenSaasConfig, ListConfig } from '../config/types.js'
import type { AccessContext, OrmClient, OrmRow, TransactionOpener } from '../access/types.js'
import { checkCreateAccess, filterWritableFields } from '../access/index.js'
import { refuseUnwritableCallerKeys } from '../access/field-access.js'
import { blockedDeleteError } from '../lib/blocked-delete.js'
import { ForeignKeyViolation } from '../lib/database-errors.js'
import { FieldWriteRefusedError } from '../lib/validation-error.js'
import { resolveListMembers } from '../members/list-members.js'
import {
  executeValidate,
  executeBeforeOperation,
  executeAfterOperation,
  executeFieldValidateHooks,
  executeFieldBeforeOperationHooks,
  executeFieldAfterOperationHooks,
  ValidationError,
} from '../hooks/index.js'
import { UsageError } from '../lib/validation-error.js'
import {
  countRows,
  deleteFirst,
  firstMatching,
  insertRow,
  updateFirst,
  whereCombinators,
  writeCollection,
  type WhereCombinators,
  type WriteCollection,
  type WriteScope,
} from '../secured/write.js'
import { readWrittenRow, writeReturnReadsRelations } from '../secured/read.js'
import { visibleWrittenRow, type VisibleRow } from '../secured/field-visibility.js'
import { assertNonNullColumns } from './non-null-columns.js'
import { bindSessionReadOnly } from '../access/actor.js'
import type { HookContextValues } from '../hooks/hook-context.js'
import { withHookContext } from './derived-context.js'
import { hookPipeline } from './hook-pipeline.js'
import {
  createRuleInput,
  lowerRelationInput,
  refuseNestedRelationInput,
  snapshotCallerInput,
} from './relationship-input.js'
import { enumerateInvolvedLists, runWithTransactionBoundary } from './transaction-boundary.js'
import { TransactionRegistry, TransactionRolledBackError } from '../access/transaction-registry.js'
import { warnOnce } from '../lib/warn-once.js'
import {
  RowLockIdentityError,
  RowLockLaneUnavailableError,
  type RowLockIdentity,
  type RowLockLane,
} from '../secured/lock.js'
import { buildDbDelegate, rebindDb } from './index.js'
import {
  invalidatesSessionVocabularyOf,
  withOwnSessionVocabulary,
} from '../access/session-vocabulary.js'

/**
 * Write Pipeline — runs the canonical, secured write sequence for one
 * create/update/delete; see the "Write Pipeline" glossary entry in CONTEXT.md
 * for the phase order and the hooks ordering in CLAUDE.md. Reads are out of
 * scope (ADR-0001).
 */

export type WriteOperation = 'create' | 'update' | 'delete'

export type { TargetResolution } from './write-target.js'
import { resolveExistingTarget, withSingletonProbe, type TargetResolution } from './write-target.js'

/**
 * Per-operation strategy. Supplies the three axes on which create/update/delete
 * differ; the pipeline owns the shared phase order around them.
 */
export interface WriteStrategy {
  operation: WriteOperation

  /**
   * Axis 1: resolve the target row and check operation-level access.
   * Implementations must honour `context._isSudo`.
   */
  resolveTarget(
    collection: WriteCollection,
    ops: WhereCombinators,
    context: AccessContext,
  ): Promise<TargetResolution>

  /**
   * Axis 2: whether to run the input-shaping phases (resolveInput → validate
   * hooks → built-in field rules → filter-writable). Delete runs only its
   * `validate`/field-validate hooks and skips the rest.
   */
  runInputPhases: boolean

  /**
   * Axis 3: execute the database write and return the persisted/deleted row,
   * or `null` when the scope matched nothing. `data` is the fully-resolved
   * write payload (empty object for delete).
   */
  persist(
    collection: WriteCollection,
    ops: WhereCombinators,
    scope: WriteScope,
    data: Record<string, unknown>,
  ): Promise<OrmRow | null>
}

async function runInTransaction(
  opener: TransactionOpener | undefined,
  ormHandle: OrmClient,
  fn: (tx: OrmClient, rowLock: RowLockLane | undefined) => Promise<WrittenRow | null>,
): Promise<WrittenRow | null> {
  if (opener === undefined) return fn(ormHandle, undefined)
  return opener((opened) => fn(opened.ormHandle, opened.rowLock))
}

class WriteAbandonedSignal extends Error {
  constructor() {
    super('The write produced no row after its hooks ran.')
    this.name = 'WriteAbandonedSignal'
  }
}

function warnNoTransactionCapability(listName: string, operation: WriteOperation): void {
  warnOnce(
    `no-transaction:${listName}.${operation}`,
    `[@opensaas/stack-core] context.db.${listName}.${operation}() is running with no ` +
      `transaction and no rollback guarantee: this context was built without getContext's ` +
      `\`client\` argument. Pass the Prisma 8 client through (the generated context and ` +
      `requireOrmHandle(config, client.orm) both do) to restore it.`,
  )
}

export interface WritePipelineBase {
  /** What the caller tells this write's hooks, already checked against the list's declaration. */
  hookContext: HookContextValues
  listName: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>
  ormHandle: OrmClient
  context: AccessContext
  config: OpenSaasConfig
  /** The per-operation strategy (see {@link WriteStrategy}). */
  strategy: WriteStrategy
  /**
   * The target resolution computed once before the transaction opens, and
   * reused inside it rather than resolved a second time — see the
   * pre-transaction gate in {@link runWritePipeline}.
   */
  preResolvedTarget?: TargetResolution
  /** Called with the row as resolved under the row lock, before any in-transaction hook runs. */
  onTargetLocked?: (originalItem: OrmRow | undefined) => void
}

export interface InputWritePipelineArgs extends WritePipelineBase {
  inputData: Record<string, unknown>
}

export interface DeleteWritePipelineArgs extends WritePipelineBase {
  inputData: undefined
}

export type WritePipelineArgs = InputWritePipelineArgs | DeleteWritePipelineArgs

/**
 * Run the canonical secured write sequence once. Phase order matches the
 * "Write Pipeline" glossary entry in CONTEXT.md.
 *
 * Contract preserved exactly:
 *   - missing target / access denied / filter non-match → `null` (silent),
 *     BEFORE the DB call and BEFORE `beforeOperation`.
 *   - validation failure → THROW `ValidationError` (never silent).
 *   - sudo mode skips access checks and writable-field filtering.
 *   - `afterOperation` receives `originalItem` for update/delete (undefined for
 *     create).
 */
export async function runWritePipeline(called: WritePipelineArgs): Promise<VisibleRow | null> {
  const applicationConfig = called.context._config ?? called.config
  const args = {
    ...called,
    context: withHookContext(called.context, applicationConfig, called.hookContext),
  }
  const { ormHandle, listName, listConfig, context, config, inputData, strategy } = args
  const ops = await whereCombinators()

  let gate: TargetResolution
  try {
    gate = await strategy.resolveTarget(writeCollection(ormHandle, listName), ops, context)
    if (gate.status === 'denied') {
      return null
    }

    refuseNestedRelationInput(listName, config, inputData)
  } catch (err) {
    context._transactionOwner?.poison(err)
    throw err
  }

  const involvedLists = enumerateInvolvedLists({
    listName,
    listConfig,
    operation: strategy.operation,
    inputData,
    originalItem: gate.originalItem,
  })

  const existingOwner = context._transactionOwner
  const opener = existingOwner ? undefined : context._transactionOpener
  if (existingOwner === undefined && opener === undefined) {
    warnNoTransactionCapability(listName, strategy.operation)
  }
  const ownedRegistry = opener ? new TransactionRegistry() : undefined
  const transactionOwnerForBody = existingOwner ?? ownedRegistry

  return runWithTransactionBoundary({
    config,
    involvedLists,
    context,
    afterTransactionContext: resolveAfterTransactionContext(context, applicationConfig),
    joinedOwner: existingOwner,
    ownedRegistry,
    runTransaction: async () => {
      let written: Awaited<ReturnType<typeof runWriteInTransaction>>
      try {
        written = await runInTransaction(opener, ormHandle, async (tx, openedLock) => {
          const written = await runWriteInTransaction(
            {
              ...args,
              ormHandle: tx,
              preResolvedTarget: gate,
              onTargetLocked: (lockedItem) => {
                for (const involved of involvedLists) involved.originalItem = lockedItem
              },
              context: bindContextToTransaction(args, tx, transactionOwnerForBody, openedLock),
            },
            ops,
          )
          if (ownedRegistry?.isPoisoned) {
            throw ownedRegistry.rolledBackError()
          }
          return written
        })
      } catch (error) {
        if (!(error instanceof WriteAbandonedSignal)) throw error
        ;(existingOwner ?? ownedRegistry)?.poison(error)
        written = null
      }
      if (written !== null) {
        context._invalidateSessionVocabulary?.()
        existingOwner?.noteWrite()
      }
      return written
    },
  })
}

async function lockTarget(
  args: WritePipelineArgs,
  collection: WriteCollection,
  ops: WhereCombinators,
  gated: TargetResolution,
): Promise<TargetResolution> {
  const lane = args.context._rowLock
  if (args.strategy.operation === 'create' || lane === undefined || gated.status !== 'ok') {
    return gated
  }
  const { originalItem } = gated
  if (originalItem === undefined) return gated
  let identity: RowLockIdentity
  try {
    identity = lane.identity(args.listName)
  } catch (error) {
    if (error instanceof RowLockIdentityError || error instanceof RowLockLaneUnavailableError) {
      return gated
    }
    throw error
  }
  const key = originalItem[identity.column]
  if (typeof key !== 'string' && typeof key !== 'number') return gated
  const strength = args.strategy.operation === 'update' ? 'forNoKeyUpdate' : 'forUpdate'
  const held = await lane.lock(args.listName, identity, [key], strength)
  if (held.length === 0) return { status: 'denied' }
  return args.strategy.resolveTarget(collection, ops, args.context)
}

function bindContextToTransaction(
  args: WritePipelineArgs,
  tx: OrmClient,
  transactionOwner: TransactionRegistry | undefined,
  openedLock: RowLockLane | undefined,
): AccessContext {
  const { context } = args
  const config = context._config ?? args.config
  const txContext: AccessContext = {
    ...context,
    ormHandle: tx,
    _transactionOwner: transactionOwner,
    isTransactionBound: transactionOwner !== undefined,
    transactionId: transactionOwner?.id,
    _transactionOpener: undefined,
    _rowLock: openedLock ?? (tx === context.ormHandle ? context._rowLock : undefined),
    _config: config,
    _baseContext: context._baseContext ?? context,
  }
  bindSessionReadOnly(txContext)
  txContext.db = buildDbDelegate(config, tx, txContext)
  return withSingletonProbe(withOwnSessionVocabulary(txContext, config))
}

function resolveAfterTransactionContext(
  context: AccessContext,
  config: OpenSaasConfig,
): AccessContext {
  const base = context._baseContext
  if (base === undefined) return context

  const afterTransactionContext: AccessContext = {
    ...context,
    ormHandle: base.ormHandle,
    _transactionOwner: undefined,
    isTransactionBound: false,
    transactionId: undefined,
    _transactionOpener: base._transactionOpener,
    _rowLock: undefined,
    _baseContext: undefined,
    _config: config,
  }
  bindSessionReadOnly(afterTransactionContext)
  afterTransactionContext.db = buildDbDelegate(config, base.ormHandle, afterTransactionContext)
  return withSingletonProbe(
    invalidatesSessionVocabularyOf(
      invalidatesSessionVocabularyOf(
        withOwnSessionVocabulary(afterTransactionContext, config),
        context,
      ),
      base,
    ),
  )
}

interface WrittenRow {
  visible: VisibleRow
  raw: OrmRow
}

async function runWriteInTransaction(
  args: WritePipelineArgs,
  ops: WhereCombinators,
): Promise<WrittenRow | null> {
  const { listName, listConfig, ormHandle: tx, context, config, strategy } = args
  const { operation } = strategy
  const collection = writeCollection(tx, listName)

  const gated = args.preResolvedTarget ?? (await strategy.resolveTarget(collection, ops, context))
  const resolution = await lockTarget(args, collection, ops, gated)
  if (resolution.status === 'denied') {
    if (gated.status === 'ok') args.onTargetLocked?.(undefined)
    return null
  }
  const { originalItem, scope } = resolution
  args.onTargetLocked?.(originalItem)

  if (args.inputData === undefined) {
    if (originalItem === undefined) {
      throw new Error(`Delete on "${listName}" resolved no target row`)
    }
    return runDeletePath({
      ormHandle: tx,
      listName,
      listConfig,
      context,
      config,
      originalItem,
      collection,
      ops,
      scope,
      strategy,
    })
  }

  const writeOp: 'create' | 'update' = operation === 'create' ? 'create' : 'update'

  const input = args.inputData
  const callerInput = snapshotCallerInput(input)

  const ruleContext = bindSessionReadOnly({ ...context, _isSudo: context._isSudo })
  const { resolvedData, splitData, defaultedFields } = await hookPipeline
    .run({
      operation: writeOp,
      listName,
      listConfig,
      config,
      inputData: input,
      item: originalItem,
      context,
      defaults: { timestampNativeType: config.db.defaults?.timestamp?.nativeType },
    })
    .catch(async (error: unknown) => {
      if (error instanceof ValidationError && !(error instanceof FieldWriteRefusedError)) {
        await refuseUnwritableCallerKeys({
          operation: writeOp,
          inputData: callerInput,
          item: originalItem,
          context: ruleContext,
          listName,
          config,
        })
      }
      throw error
    })

  refuseNestedRelationInput(listName, config, splitData)

  const data = await filterWritableFields(splitData, writeOp, {
    session: context.session,
    item: originalItem,
    context: ruleContext,
    inputData: callerInput,
    listName,
    config,
    defaultedFields,
  })

  const linked = await lowerRelationInput({
    listName,
    config,
    context,
    ormHandle: tx,
    ops,
    data,
    inputData: callerInput,
    originalItem,
  })
  if (linked.status === 'unreachable') throw new WriteAbandonedSignal()
  const writeData = linked.data
  if (operation !== 'delete') {
    assertNonNullColumns(listName, listConfig, config, operation, writeData)
  }

  await executeFieldBeforeOperationHooks(
    input,
    resolvedData,
    listConfig.fields,
    writeOp,
    context,
    listName,
    originalItem,
  )

  await executeBeforeOperation(
    listConfig.hooks,
    operation === 'create'
      ? {
          listKey: listName,
          operation: 'create',
          inputData: input,
          resolvedData,
          context,
        }
      : {
          listKey: listName,
          operation: 'update',
          inputData: input,
          item: originalItem,
          resolvedData,
          context,
        },
  )

  const item = await strategy.persist(collection, ops, scope, writeData)
  if (item === null) throw new WriteAbandonedSignal()
  context._invalidateSessionVocabulary?.()

  await executeAfterOperation(
    listConfig.hooks,
    operation === 'create'
      ? {
          listKey: listName,
          operation: 'create',
          inputData: input,
          item,
          resolvedData,
          context,
        }
      : {
          listKey: listName,
          operation: 'update',
          inputData: input,
          originalItem: requireOriginalItem(listName, originalItem),
          item,
          resolvedData,
          context,
        },
  )

  await executeFieldAfterOperationHooks(
    item,
    input,
    resolvedData,
    listConfig.fields,
    writeOp,
    context,
    listName,
    originalItem,
  )

  const binding = {
    listName,
    listConfig,
    ormHandle: tx,
    context,
    config,
    rebindDb: rebindDb(config),
  }
  const visible = await visibleWrittenRow(binding, item, await readWrittenRow(binding, item.id))
  return { visible, raw: item }
}

function requireOriginalItem(listName: string, originalItem: OrmRow | undefined): OrmRow {
  if (originalItem === undefined) {
    throw new Error(`Update on "${listName}" resolved no target row`)
  }
  return originalItem
}

async function runDeletePath(args: {
  ormHandle: OrmClient
  listName: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>
  context: AccessContext
  config: OpenSaasConfig
  originalItem: OrmRow
  collection: WriteCollection
  ops: WhereCombinators
  scope: WriteScope
  strategy: WriteStrategy
}): Promise<WrittenRow | null> {
  const {
    ormHandle,
    listName,
    listConfig,
    context,
    config,
    originalItem,
    collection,
    ops,
    scope,
    strategy,
  } = args
  const item = originalItem
  const binding = { listName, listConfig, ormHandle, context, config, rebindDb: rebindDb(config) }

  const lockedRead = writeReturnReadsRelations(binding)
    ? await readWrittenRow(binding, item.id)
    : undefined

  await executeValidate(listConfig.hooks, {
    listKey: listName,
    operation: 'delete',
    item,
    context,
  })

  await executeFieldValidateHooks(
    undefined,
    undefined,
    listConfig.fields,
    'delete',
    context,
    listName,
    item,
  )

  await executeFieldBeforeOperationHooks(
    {},
    {},
    listConfig.fields,
    'delete',
    context,
    listName,
    item,
  )

  await executeBeforeOperation(listConfig.hooks, {
    listKey: listName,
    operation: 'delete',
    item,
    context,
  })

  const read = lockedRead ?? (await readWrittenRow(binding, item.id))

  const deleted = await strategy
    .persist(collection, ops, scope, {})
    .catch(async (error: unknown) => {
      if (!(error instanceof ForeignKeyViolation)) throw error
      throw await blockedDeleteError(error, listName, config, context)
    })
  if (deleted === null) throw new WriteAbandonedSignal()
  context._invalidateSessionVocabulary?.()

  await executeAfterOperation(listConfig.hooks, {
    listKey: listName,
    operation: 'delete',
    originalItem: item,
    context,
  })

  await executeFieldAfterOperationHooks(
    deleted,
    undefined,
    undefined,
    listConfig.fields,
    'delete',
    context,
    listName,
    item,
  )

  const visible = await visibleWrittenRow(binding, deleted, read)
  return { visible, raw: deleted }
}

/**
 * Create strategy for {@link WriteStrategy}.
 *
 * Axis 1: checks `create` access with no existing row; a filter result
 * throws `InvalidCreateAccessResultError` rather than proceeding unchecked —
 * create has no row to re-check a filter against, unlike update/delete
 * (#1009). Enforces the singleton-create constraint even under sudo.
 * Axis 2: runs all input phases.
 * Axis 3: `collection.create(row)`, prepending `id: 1` for singleton lists.
 */
export function createWriteStrategy(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  config: OpenSaasConfig,
  inputData: Record<string, unknown>,
): WriteStrategy {
  const { singleton } = resolveListMembers(config, listName)
  return {
    operation: 'create',
    runInputPhases: true,
    async resolveTarget(collection, _ops, context) {
      if (singleton) {
        const existing = await countRows(collection, listName)
        if (existing > 0) {
          throw new UsageError(
            [`Cannot create: ${listName} is a singleton list with an existing record`],
            {},
          )
        }
      }

      if (!context._isSudo) {
        const allowed = await checkCreateAccess(listName, listConfig.access?.operation?.create, {
          session: context.session,
          context,
          inputData: createRuleInput(listName, config, inputData),
        })
        if (!allowed) {
          return { status: 'denied' }
        }
      }

      return { status: 'ok', originalItem: undefined, scope: [] }
    },
    async persist(collection, _ops, _scope, data) {
      return insertRow(collection, singleton ? { id: 1, ...data } : data)
    },
  }
}

/**
 * Update strategy for {@link WriteStrategy}.
 *
 * Axis 1: read the row, check `update` access, re-read under a filter result.
 * Axis 2: runs all input phases.
 * Axis 3: `collection.where(scope).updateFirst(row)`; afterOperation gets `originalItem`.
 */
export function updateWriteStrategy(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  config: OpenSaasConfig,
  where: { id: string | number },
): WriteStrategy {
  return {
    operation: 'update',
    runInputPhases: true,
    resolveTarget: resolveExistingTarget(listName, listConfig, config, where, 'update'),
    async persist(collection, ops, scope, data) {
      if (Object.values(data).every((value) => value === undefined))
        return firstMatching(collection, scope, ops)
      return updateFirst(collection, scope, ops, data)
    },
  }
}

/**
 * Delete strategy for {@link WriteStrategy}.
 *
 * Axis 1: enforce singleton constraint (even under sudo), read the row, check
 * `delete` access, re-read under a filter result.
 * Axis 2: skips input phases (runs only validate/field-validate).
 * Axis 3: `collection.where(scope).deleteFirst()`; afterOperation gets `originalItem`.
 */
export function deleteWriteStrategy(
  listName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ListConfig must accept any TypeInfo
  listConfig: ListConfig<any>,
  config: OpenSaasConfig,
  where: { id: string | number },
): WriteStrategy {
  const resolveTarget = resolveExistingTarget(listName, listConfig, config, where, 'delete')
  return {
    operation: 'delete',
    runInputPhases: false,
    async resolveTarget(collection, ops, context) {
      if (resolveListMembers(config, listName).singleton) {
        throw new UsageError([`Cannot delete: ${listName} is a singleton list`], {})
      }
      return resolveTarget(collection, ops, context)
    },
    async persist(collection, ops, scope) {
      return deleteFirst(collection, scope, ops)
    },
  }
}
