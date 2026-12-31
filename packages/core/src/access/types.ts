import type { RowLockLane } from '../secured/lock.js'
import type { Actor } from './actor.js'
import type { SecuredQuery } from '../secured/read.js'
import type { UnsafeTransactionScope } from '../unsafe.js'
import type {
  TransactionId,
  TransactionOptions,
  TransactionRegistry,
} from './transaction-registry.js'

/**
 * Session interface - can be augmented by developers to add custom fields
 *
 * By default, Session is a permissive object that can contain any properties.
 * To get type safety and autocomplete, use module augmentation:
 *
 * @example
 * ```typescript
 * // types/session.d.ts
 * import '@opensaas/stack-core'
 *
 * declare module '@opensaas/stack-core' {
 *   interface Session {
 *     userId: string
 *     email: string
 *     role: 'admin' | 'user'
 *   }
 * }
 * ```
 *
 * After augmentation, session will be fully typed everywhere:
 * - Access control functions
 * - Hooks (resolveInput, validateInput, etc.)
 * - Context object
 *
 * @example
 * ```typescript
 * // With augmentation, this is fully typed:
 * const isAdmin: AccessControl = ({ session }) => {
 *   return session?.role === 'admin'  // ✅ Autocomplete works
 * }
 * ```
 *
 * A context carries a frozen copy of the session it was given, prototype kept
 * and constructor not run, so a session must be plain data or a class with no
 * private (`#`) fields and no methods that write to it.
 */
export interface Session {
  /**
   * Who is acting, on a session a host built: a human through the procedure
   * HTTP host or the in-process caller, or an agent through the MCP host on
   * behalf of the session's user. The key is reserved. A host sets it last and
   * overwrites anything already there, and a minted actor survives only on a
   * session whose own `userId` it was minted for, so no caller, token or
   * session provider can choose it; an application chooses identity only
   * through the `getSession` it gives a host.
   *
   * A session a host did not build has none. Absent is not human: a rule
   * checks `session?.actor?.kind === 'human'` or `=== 'agent'` for the kind
   * it wants.
   */
  actor?: Actor
  [key: string]: unknown
}

export type PrismaModelDelegate = {
  findUnique: (args: unknown) => Promise<unknown>
  findFirst: (args: unknown) => Promise<unknown>
  findMany: (args: unknown) => Promise<unknown[]>
  create: (args: unknown) => Promise<unknown>
  update: (args: unknown) => Promise<unknown>
  delete: (args: unknown) => Promise<unknown>
  count: (args?: unknown) => Promise<number>
}

/**
 * The ORM client the engine drives, structurally. Model keys are resolved at
 * runtime from the config's list names, so the client is reached through an
 * index signature and narrowed to {@link OrmModelDelegate} at the point of
 * use rather than typed per model here — the per-model types belong to the
 * generated bundle, which instantiates them from the emitted contract
 * (ADR-0052).
 *
 * This is the engine's internal handle, not the application's escape hatch:
 * unsecured, and honest about how little the engine assumes of it. An
 * application reaches Prisma through `context.unsafe`.
 *
 * The index signature's `unknown` is deliberate, and is the one place the
 * repo's "never expose `unknown` externally" rule is relaxed. It replaced
 * `PrismaClientLike = any`: `unknown` forces every consumer to narrow before
 * calling — which is what `ormModel()` does, once — where `any` let a
 * mistyped call compile. What would replace it is a per-model type, and that
 * cannot live here: model keys come from the config's list names, so the
 * typed surface is the generated bundle's `DB`, instantiated from the emitted
 * contract (ADR-0052). Reach for `context.db` when you want types; this is
 * the escape hatch beneath it.
 */
export interface OrmClient {
  /**
   * Prisma 7's interactive-transaction opener, which `context.transaction()`
   * still accepts because it is the only shape that carries the transaction
   * options. No Prisma 8 client has it — theirs is `transaction` on the
   * client, reached through {@link TransactionOpener} — so on `prisma-8` this
   * member is only ever populated by a double.
   */
  $transaction?: unknown
  [modelKey: string]: unknown
}

/**
 * A transaction the stack opened, as the engine consumes it: the ORM handle
 * rebound to the transaction's own collections, and the scope the Unsafe
 * surface binds its executors to.
 */
export interface OpenedTransaction {
  readonly ormHandle: OrmClient
  readonly unsafe: UnsafeTransactionScope
  readonly rowLock?: RowLockLane
}

/**
 * Opens one transaction and runs `run` inside it, resolving with `run`'s value
 * and rolling back if it throws.
 *
 * Present on a context built over a Prisma 8 client that is not already inside
 * a transaction, and absent otherwise — so a handle bound to an enclosing
 * transaction, or a hand-built double, joins rather than nesting (ADR-0028).
 * That absence is the signal, not a probe for a method name.
 */
export type TransactionOpener = <T>(
  run: (opened: OpenedTransaction) => Promise<T>,
  options?: TransactionOptions,
) => Promise<T>

/**
 * The arguments an ORM operation takes, before the engine lowers them.
 * Untyped for the same reason as {@link OrmClient}: the shape depends on the
 * list, which is a config value. `Record<string, unknown>` still rejects a
 * non-object and forces a narrow at each use.
 */
export type OrmOperationArgs = Record<string, unknown>

/**
 * One row as the ORM returns it, before Field Visibility runs over it. The
 * typed row is the generated bundle's `Row`; this is what the engine handles
 * on the way there, where the columns are not statically known.
 */
export type OrmRow = Record<string, unknown>

/**
 * One model's operations on {@link OrmClient}. Reached through `ormModel()`,
 * which narrows the key rather than assuming it is present.
 */
export interface OrmModelDelegate {
  findUnique: (args: OrmOperationArgs) => Promise<OrmRow | null>
  findFirst: (args?: OrmOperationArgs) => Promise<OrmRow | null>
  findMany: (args?: OrmOperationArgs) => Promise<OrmRow[]>
  create: (args: OrmOperationArgs) => Promise<OrmRow>
  update: (args: OrmOperationArgs) => Promise<OrmRow>
  delete: (args: OrmOperationArgs) => Promise<OrmRow>
  count: (args?: OrmOperationArgs) => Promise<number>
}

/**
 * One list's access-controlled delegate. Every operation runs the list's
 * access rules and hooks, and denial is silent rather than thrown: a
 * single-record terminal returns `null` and a read of many returns `[]`
 * (Silent failure).
 *
 * Rows are untyped here on purpose: the per-list shapes live in the generated
 * bundle, which instantiates `SecuredList` from the emitted contract
 * (ADR-0052). This is the engine's own view of its output.
 */
export interface AccessControlledDelegate extends SecuredQuery {
  create: (args: OrmOperationArgs) => Promise<OrmRow | null>
  update: (args: OrmOperationArgs) => Promise<OrmRow | null>
  delete: (args: OrmOperationArgs) => Promise<OrmRow | null>
  /** Present only on a list declared `isSingleton` (ADR-0039). */
  get?: (args?: OrmOperationArgs) => Promise<OrmRow | null>
  getOrThrow?: (args?: OrmOperationArgs) => Promise<OrmRow>
}

type OrmClientMarker =
  | '$connect'
  | '$disconnect'
  | '$transaction'
  | '$extends'
  | '$queryRaw'
  | '$queryRawUnsafe'
  | '$executeRaw'
  | '$executeRawUnsafe'

/**
 * Reported in place of a bare `never` when an ORM client is passed where a
 * secured `db` surface belongs, so the constraint failure names its own cause.
 */
export interface OrmClientIsNotADbSurface {
  readonly 'StackContext takes the generated `db` surface, not the ORM client': never
}

/**
 * The bound on a generated `db` surface. The generated `DB` is an `interface`
 * (ADR-0032), which has no implicit index signature, so this cannot demand a
 * per-member shape. What it can do is refuse what the parameter used to hold:
 * before ADR-0052 `StackContext`'s first argument was the Prisma client, and
 * `StackContext<MyPrismaClient>` would otherwise still compile and silently
 * mean `db: MyPrismaClient`.
 */
export type StackDb<DB = object> = [Extract<keyof DB, OrmClientMarker>] extends [never]
  ? object
  : OrmClientIsNotADbSurface

/**
 * The secured `db` surface, keyed by the PascalCase list name — the same
 * spelling the config uses (ADR-0041). List names come from the config at
 * runtime, so this is an index signature; the generated bundle names each
 * member and gives it its contract-derived type, which is where a misspelt
 * key becomes a compile error.
 */
export interface AccessControlledDB {
  [listKey: string]: AccessControlledDelegate
}

export type StorageUtils = {
  uploadFile: (
    providerName: string,
    file: File,
    buffer: Buffer,
    options?: unknown,
  ) => Promise<unknown>

  uploadImage: (
    providerName: string,
    file: File,
    buffer: Buffer,
    options?: unknown,
  ) => Promise<unknown>

  deleteFile: (providerName: string, filename: string) => Promise<void>

  deleteImage: (metadata: unknown) => Promise<void>
}

export interface AccessContext<DB = AccessControlledDB> {
  session: Session | null
  /**
   * The engine's own ORM handle: the client `db`'s terminals, the Write
   * Pipeline and the access filter run their queries through, narrowed to one
   * model by `ormModel()`. It is engine plumbing, not an application seam —
   * the engine applies the Access Filter, Field Visibility and hooks *around*
   * it, so the handle itself enforces none of them.
   *
   * The application's deliberate bypass is a different thing under a different
   * name: `unsafe` on the request context (`StackBaseContext.unsafe`), which
   * is Prisma's own query lanes with every execution marked intentionally
   * unscoped, and is not a member of this type.
   */
  ormHandle: OrmClient
  db: DB
  storage: StorageUtils
  plugins: Record<string, unknown>
  _isSudo: boolean
  /**
   * The resolve chain: the ordered sequence of `resolveOutput` hook
   * `(listKey, fieldKey)` pairs a read has entered on the way to here. A
   * top-level read starts with an empty chain. Each hook invocation is given
   * a NEW context whose chain extends this one by its own pair — the chain is
   * never mutated in place, so concurrent hook invocations (e.g. sibling rows
   * in a to-many relation processed via `Promise.all`) never observe each
   * other's chain. A hook that would re-enter a pair already on its own chain
   * is refused (`ResolveOutputCycleError`) rather than left to recurse
   * forever; a chain longer than `RESOLVE_CHAIN_MAX_LENGTH` is a separate,
   * non-fatal cost limit. See ADR-0023 and the "Resolve chain" glossary entry
   * in CONTEXT.md.
   */
  _resolveOutputChain: readonly { listKey: string; fieldKey: string }[]
  /**
   * What the write this context belongs to told its own hooks. Every write
   * sets its own, so a write made inside a hook starts with none.
   * @internal
   */
  _hookContext?: Readonly<Record<string, unknown>>
  /**
   * Present when this context is JOINED into an enclosing transaction it did
   * not open (ADR-0028, #899) — set by `context.transaction()`, or by the
   * Write Pipeline when it opens the transaction the current write's hooks
   * are rebound into. A write reached through a context carrying this defers
   * its `afterTransaction` bracket to the registry instead of firing it at
   * write time; `undefined` for a top-level context with no owner. Threaded
   * through the same context-rebind path as `plugins`/`_resolveOutputChain`.
   * @internal
   */
  _transactionOwner?: TransactionRegistry
  /** True inside `context.transaction()` and inside a write's hook context. */
  isTransactionBound: boolean
  /**
   * The identity of the transaction this context is bound to, `undefined` when
   * it is not bound to one. A nested `transaction()` joins its enclosing
   * transaction, so it reports the same identity.
   */
  transactionId: TransactionId | undefined
  /**
   * The nearest ancestor context that is itself base-client-bound — never a
   * transaction client — or `undefined` when this context already is one
   * (ADR-0028, issue #1348). Set only when this context is bound to (or
   * joins) a transaction — by `bindContextToTransaction` in
   * `write-pipeline.ts` for a write's own transaction, and by `getContext`'s
   * transaction-child construction for `context.transaction()` — and carried
   * forward unchanged by `sudo()`/`withSession()`, so it always names the
   * ultimate base regardless of nesting depth.
   *
   * This is a source of an `ormHandle`/`_transactionOpener` to rebind to, NOT
   * a context to hand a hook directly: `resolveAfterTransactionContext` in
   * `write-pipeline.ts` rebuilds `db`/`ormHandle` from it while keeping THIS
   * context's own `session`/`_isSudo`/`plugins` — otherwise a joined write
   * issued through `tx.sudo()`/`tx.withSession()` would lose that elevation
   * for its own `afterTransaction` the moment it resolved to this ancestor's
   * (pre-elevation) session instead.
   * @internal
   */
  _baseContext?: AccessContext
  /**
   * Opens the transaction a write brackets itself with (ADR-0050), when this
   * context is over a client that can open one and is not already inside one.
   * Absent on a context rebound to a transaction, on a joined write, and on a
   * context over a hand-built double — each of which runs directly against the
   * handle it was given.
   * @internal
   */
  _transactionOpener?: TransactionOpener
  /**
   * The lane `forUpdate()` and `advisoryLock()` compose their statements
   * through, present only on a context bound to a transaction (ADR-0047).
   *
   * Carried on the context rather than passed at construction alone because
   * `db`'s terminals capture their lane the way they capture their handle, so
   * every path that REBUILDS the delegate — the Write Pipeline rebinding a
   * hook's `db` to the transaction, `deriveResolveOutputContext` extending the
   * resolve chain — has to hand the lane back or a hook inside
   * `context.transaction()` loses a lock the enclosing context has.
   * @internal
   */
  _rowLock?: RowLockLane
  /**
   * The resolved config this context was built from, so a core surface reached
   * with nothing but a context can resolve a list and a field against the
   * authority rather than against what its caller asserted — see
   * `writePluginOwnedField`. Optional because `AccessContext` is a public type
   * a test double may build; a context core built always carries it, and a
   * surface that needs it refuses a context that does not.
   * @internal
   */
  _config?: import('../config/types.js').OpenSaasConfig
  /**
   * What this context's session may be told about `listKey` ahead of any
   * request, or `null` for a list the config does not declare (ADR-0084).
   * Resolved once per list and kept until a write through this context
   * succeeds; a process-lifetime context keeps nothing (ADR-0084). Asks every rule
   * of the list: use `_sessionVocabularyQuestions` for a few answers about a
   * list, and this only to serialise or advertise the list.
   * @internal
   */
  _sessionVocabulary?: (
    listKey: string,
  ) => Promise<import('./session-vocabulary.js').SessionVocabulary | null>
  /**
   * The questions `_sessionVocabulary(listKey)` answers, asked one at a time:
   * each answer asks only the rules it needs, and shares its memo with
   * `_sessionVocabulary`. `null` for a list the config does not declare.
   * @internal
   */
  _sessionVocabularyQuestions?: (
    listKey: string,
  ) => import('./session-vocabulary.js').SessionVocabularyQuestions | null
  /**
   * `_sessionVocabulary(listKey)` with its row-dependent write answers (a
   * field's `update`, the list's `update` and `delete`) resolved for the row
   * whose id is `id`, against that row as stored, as the write decides them.
   * A row-dependent field `read` stays row-dependent. Not kept: each call
   * reads the row and asks the row-dependent rules again.
   * @internal
   */
  _sessionVocabularyForItem?: (
    listKey: string,
    id: string | number,
  ) => Promise<import('./session-vocabulary.js').SessionVocabulary | null>
  /**
   * {@link AccessContext._sessionVocabularyForItem} for many rows: one stored-row
   * query for all `ids`, each id answered as the single-row form answers it.
   * @internal
   */
  _sessionVocabularyForItems?: (
    listKey: string,
    ids: readonly (string | number)[],
  ) => Promise<Map<string | number, import('./session-vocabulary.js').SessionVocabulary> | null>
  /**
   * Clears what this context's session vocabulary has kept, called when a
   * write through it succeeds (ADR-0084).
   * @internal
   */
  _invalidateSessionVocabulary?: () => void
  /**
   * Whether the singleton list `listKey`'s one row is stored yet, answered on
   * this context's own client without `get()`'s auto-create and without
   * reading any column.
   * @internal
   */
  _singletonRowStored?: (listKey: string) => Promise<boolean>
}

/**
 * A filter over one list's rows: conditions on the stored columns of `T` and
 * the relations named by `TRelation`, combined with `AND`, `OR` and `NOT`.
 * On a list annotated with its generated `TypeInfo` a misspelt name is a
 * compile error at any depth; the condition itself is checked when the rule runs.
 */
export type PrismaFilter<
  T = Record<string, unknown>,
  TRelation extends PropertyKey = never,
> = Partial<Record<keyof T | TRelation, unknown>> & {
  AND?: PrismaFilter<T, TRelation> | readonly PrismaFilter<T, TRelation>[]
  OR?: readonly PrismaFilter<T, TRelation>[]
  NOT?: PrismaFilter<T, TRelation> | readonly PrismaFilter<T, TRelation>[]
}

/**
 * Can return:
 * - boolean: true = allow, false = deny
 * - PrismaFilter: Prisma where clause to filter results
 */
export type AccessControl<
  T = Record<string, unknown>,
  TRelation extends PropertyKey = never,
> = (args: {
  session: Session | null
  item?: T
  context: AccessContext
}) => boolean | PrismaFilter<T, TRelation> | Promise<boolean | PrismaFilter<T, TRelation>>

/**
 * A list's `create` rule. No row exists yet, so it is given `inputData`: what
 * the caller passed to `create`, before any default or hook. A to-one
 * relationship is always there under its foreign key, so `authorId` holds the
 * id whether the caller wrote `authorId` or `author: { connect: { id } }`. One
 * the caller left out is `undefined`.
 *
 * @example
 * ```typescript
 * create: ({ session, inputData }) =>
 *   session?.userId != null && inputData.authorId === session.userId
 * ```
 */
export type CreateAccessControl<
  T = Record<string, unknown>,
  TRelation extends PropertyKey = never,
  TCreateInput = Record<string, unknown>,
> = (args: {
  session: Session | null
  item?: T
  context: AccessContext
  inputData: Readonly<TCreateInput>
}) => boolean | PrismaFilter<T, TRelation> | Promise<boolean | PrismaFilter<T, TRelation>>

type FieldAccessControlArgs<TItem, TCreateInput, TUpdateInput> =
  | {
      session: Session | null
      item: TItem
      context: AccessContext
      inputData?: undefined
      operation: 'read'
    }
  | {
      session: Session | null
      item?: undefined
      context: AccessContext
      inputData: TCreateInput
      operation: 'create'
    }
  | {
      session: Session | null
      item: TItem
      context: AccessContext
      inputData: TUpdateInput
      operation: 'update'
    }

/**
 * The arguments a field rule receives for one or more operations, e.g.
 * `FieldAccessRuleArgs<'read' | 'update'>` for a helper shared by those slots.
 */
export type FieldAccessRuleArgs<
  TOperation extends 'read' | 'create' | 'update',
  TItem = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
> = Extract<FieldAccessControlArgs<TItem, TCreateInput, TUpdateInput>, { operation: TOperation }>

/**
 * For create/update operations, receives inputData to validate incoming values.
 *
 * Unlike operation-level `AccessControl`, this returns `boolean` only. Field
 * access is a per-field visibility decision, not a row filter — a denied
 * field is removed, never used to scope which rows are returned (see the
 * "Field-level access" glossary entry in `CONTEXT.md`, ADR-0001, and
 * ADR-0030). A rule that needs to depend on the row or the write payload
 * should evaluate the condition itself and return a boolean, e.g.
 * `({ item, session }) => item?.ownerId === session?.userId`. The runtime
 * evaluator (`checkFieldAccess`) enforces this: a rule that somehow returns
 * anything other than `true`/`false` (bypassing this type) throws rather than
 * defaulting to allow.
 *
 * This is the general, all-operations union — useful for a single function
 * reused across more than one of `FieldAccess`'s `read`/`create`/`update`
 * slots, narrowing on `operation` to tell the call shapes apart. A function
 * written for exactly one slot doesn't need to: `FieldAccess` picks each
 * slot's own single-operation shape out of this union (see below), so e.g. a
 * `read`-only rule sees `item` as always present with no narrowing required.
 */
export type FieldAccessControl<
  TItem = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
> = (args: FieldAccessControlArgs<TItem, TCreateInput, TUpdateInput>) => boolean | Promise<boolean>

type FieldAccessBase<
  TItem = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
> = {
  read?: (
    args: Extract<FieldAccessControlArgs<TItem, TCreateInput, TUpdateInput>, { operation: 'read' }>,
  ) => boolean | Promise<boolean>
  create?: (
    args: Extract<
      FieldAccessControlArgs<TItem, TCreateInput, TUpdateInput>,
      { operation: 'create' }
    >,
  ) => boolean | Promise<boolean>
  update?: (
    args: Extract<
      FieldAccessControlArgs<TItem, TCreateInput, TUpdateInput>,
      { operation: 'update' }
    >,
  ) => boolean | Promise<boolean>
  evaluateCreateWhenOmitted?: boolean
}

/**
 * `write: 'hooks'` makes the field hook-only: no caller — a session, `sudo()`,
 * a server action, the admin UI, MCP or another list's hook — may name it in a
 * create or update payload (a `ValidationError` names the field). Only the
 * list's own list-level and field-level `resolveInput` may set it. It cannot be
 * combined with `create`/`update` rules; `read` is unaffected.
 *
 * `evaluateCreateWhenOmitted: true` also runs `create` on a non-sudo create
 * where neither the caller nor a hook gave this field a value, with
 * `inputData[field]` undefined, so the rule can require the field as well as
 * constrain its value. A `defaultValue` does not count as giving it one.
 *
 * @example
 * state: select({ options, access: { write: 'hooks' } })
 */
export type FieldAccess<
  TItem = Record<string, unknown>,
  TCreateInput = Record<string, unknown>,
  TUpdateInput = Record<string, unknown>,
> =
  | (FieldAccessBase<TItem, TCreateInput, TUpdateInput> & { write?: undefined })
  | (Pick<FieldAccessBase<TItem, TCreateInput, TUpdateInput>, 'read'> & {
      write: 'hooks'
      create?: never
      update?: never
      evaluateCreateWhenOmitted?: never
    })
