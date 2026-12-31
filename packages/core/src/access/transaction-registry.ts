import type { AfterTransactionErrorReport } from '../config/types.js'

/**
 * How strictly a transaction is kept apart from the ones running beside it.
 * PostgreSQL treats Read Uncommitted as Read Committed, so it is not offered.
 */
export type TransactionIsolationLevel = 'ReadCommitted' | 'RepeatableRead' | 'Serializable'

/** The options of `context.transaction`. */
export interface TransactionOptions {
  /**
   * The level the transaction runs at; the connection's default, Read
   * Committed on PostgreSQL, when omitted. A call that joins an open
   * transaction may name its level or a weaker one, and a stronger one throws
   * `TransactionIsolationError`.
   *
   * `'Serializable'` protects only against other Serializable transactions,
   * so every writer of the rule must ask for it. Above Read Committed any
   * statement and the commit can raise `SerializationFailure`, and retrying
   * the whole call is the caller's.
   */
  readonly isolationLevel?: TransactionIsolationLevel
}

/**
 * What first made a transaction rollback-only: a joined `context.db` write
 * that failed, or a nested `context.transaction()` callback that threw.
 */
export type TransactionPoisonOrigin = 'write' | 'nested-transaction'

const ROLLED_BACK_MESSAGES: Record<TransactionPoisonOrigin, string> = {
  write:
    'The transaction was rolled back: a write inside it failed, and a transaction with a failed ' +
    'write cannot commit even when the failure was caught. See `cause` for the first failure.',
  'nested-transaction':
    'The transaction was rolled back: a nested context.transaction() callback threw, and a ' +
    'transaction whose nested transaction threw cannot commit even when the throw was caught. ' +
    'See `cause` for what it threw.',
}

/**
 * Thrown by a transaction owner that cannot commit: a joined `context.db`
 * write threw, a nested `context.transaction()` callback threw, or the
 * database aborted the transaction, even though the failure was caught and
 * the callback resolved. `cause` is the first failure and `origin` says which
 * kind it was; the owner has already rolled back. A retry loop goes around
 * the whole transaction, never around one write inside it.
 */
export class TransactionRolledBackError extends Error {
  readonly origin: TransactionPoisonOrigin

  constructor(options: { cause: unknown; origin?: TransactionPoisonOrigin }) {
    const origin = options.origin ?? 'write'
    super(ROLLED_BACK_MESSAGES[origin], { cause: options.cause })
    this.name = 'TransactionRolledBackError'
    this.origin = origin
  }
}

const STRENGTH: Record<TransactionIsolationLevel, number> = {
  ReadCommitted: 0,
  RepeatableRead: 1,
  Serializable: 2,
}

/**
 * Thrown by a `context.transaction()` call that joins an open transaction and
 * asks for a stronger isolation level than it has. A transaction's level is
 * fixed when it opens, so ask for it on the outermost call.
 */
export class TransactionIsolationError extends Error {
  readonly requested: TransactionIsolationLevel
  readonly current: TransactionIsolationLevel

  constructor(requested: TransactionIsolationLevel, current: TransactionIsolationLevel) {
    super(
      `context.transaction() asked for ${requested}, but it joins a transaction that runs at ` +
        `${current}, and a level cannot be raised once a transaction is open. Pass ` +
        `{ isolationLevel: '${requested}' } to the outermost context.transaction() instead.`,
    )
    this.name = 'TransactionIsolationError'
    this.requested = requested
    this.current = current
  }
}

export function assertLevelJoinable(
  options: TransactionOptions | undefined,
  current: TransactionIsolationLevel,
): void {
  const requested = options?.isolationLevel
  if (requested === undefined || STRENGTH[requested] <= STRENGTH[current]) return
  throw new TransactionIsolationError(requested, current)
}

/**
 * The outcome the transaction OWNER observed for the transaction as a whole —
 * distinct from a single write's own {@link import('../hooks/index.js').TransactionOutcome},
 * which additionally carries that write's own persisted `item` or `error`.
 */
export interface TransactionSettleOutcome {
  status: 'committed' | 'rolled-back'
  error?: unknown
}

export type AfterTransactionFailure = AfterTransactionErrorReport

/**
 * One deferred write's flush: given the owner's settle outcome, runs that
 * write's `afterTransaction` bracket and appends any hook errors to `errors`.
 */
export type QueuedTransactionFlush = (
  settle: TransactionSettleOutcome,
  errors: AfterTransactionFailure[],
) => Promise<void>

/**
 * An opaque identity for one database transaction. Two contexts bound to the
 * same transaction expose the same value, so `===` tells whether a value
 * created in one transaction is being consumed in that same transaction.
 */
export class TransactionId {
  private readonly kind = 'transaction-id'
}

/**
 * A FIFO queue of deferred transaction-boundary flushes, owned by whichever
 * component opened the enclosing transaction. One registry per owned
 * transaction; a nested `context.transaction()` joins its enclosing owner's
 * registry rather than creating a second one.
 */
export class TransactionRegistry {
  readonly id = new TransactionId()
  readonly isolationLevel: TransactionIsolationLevel
  private readonly queue: QueuedTransactionFlush[] = []
  private poisoned = false
  private firstFailure: unknown
  private firstOrigin: TransactionPoisonOrigin = 'write'
  private unsafeReached = false
  private wrote = false
  private drainedWith: TransactionSettleOutcome | undefined

  constructor(options?: TransactionOptions) {
    this.isolationLevel = options?.isolationLevel ?? 'ReadCommitted'
  }

  /** The caller reached the Unsafe surface, whose failures the stack does not observe. */
  noteUnsafeReached(): void {
    this.unsafeReached = true
  }

  get hasReachedUnsafe(): boolean {
    return this.unsafeReached
  }

  /** A secured write joined to this owner succeeded. */
  noteWrite(): void {
    this.wrote = true
  }

  get hasWritten(): boolean {
    return this.wrote
  }

  /** Marks the owner rollback-only. The first failure recorded is the one reported. */
  poison(failure: unknown, origin: TransactionPoisonOrigin = 'write'): void {
    if (this.poisoned) return
    this.poisoned = true
    this.firstFailure = failure
    this.firstOrigin = origin
  }

  get isPoisoned(): boolean {
    return this.poisoned
  }

  get poisonCause(): unknown {
    return this.firstFailure
  }

  get poisonOrigin(): TransactionPoisonOrigin {
    return this.firstOrigin
  }

  rolledBackError(): TransactionRolledBackError {
    return new TransactionRolledBackError({ cause: this.firstFailure, origin: this.firstOrigin })
  }

  enqueue(flush: QueuedTransactionFlush): void {
    this.queue.push(flush)
  }

  get settledWith(): TransactionSettleOutcome | undefined {
    return this.drainedWith
  }

  async drain(settle: TransactionSettleOutcome, errors: AfterTransactionFailure[]): Promise<void> {
    try {
      for (const flush of this.queue) {
        await flush(settle, errors)
      }
    } finally {
      this.drainedWith = settle
    }
  }
}
