import type { AfterTransactionErrorReport } from '../config/types.js'

/**
 * Thrown by a transaction owner that cannot commit: a joined `context.db`
 * write threw, or the database aborted the transaction, even though the
 * the failure was caught or a write came back `null`, and the callback resolved. `cause` is the first
 * failure; the owner has already rolled back.
 */
export class TransactionRolledBackError extends Error {
  constructor(options: { cause: unknown }) {
    super(
      'The transaction was rolled back: a write inside it failed or returned nothing, ' +
        'but a transaction with a failed write cannot commit. See `cause` for the first failure.',
      options,
    )
    this.name = 'TransactionRolledBackError'
  }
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

declare const transactionIdBrand: unique symbol

/**
 * An opaque identity for one database transaction. Two contexts bound to the
 * same transaction expose the same value, so `===` tells whether a value
 * created in one transaction is being consumed in that same transaction.
 */
export interface TransactionId {
  readonly [transactionIdBrand]: true
}

/**
 * A FIFO queue of deferred transaction-boundary flushes, owned by whichever
 * component opened the enclosing transaction. One registry per owned
 * transaction; a nested `context.transaction()` joins its enclosing owner's
 * registry rather than creating a second one.
 */
export class TransactionRegistry {
  readonly id: TransactionId = Object.freeze({}) as TransactionId
  private readonly queue: QueuedTransactionFlush[] = []
  private poisoned = false
  private firstFailure: unknown
  private unsafeReached = false
  private wrote = false
  private drainedWith: TransactionSettleOutcome | undefined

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
  poison(failure: unknown): void {
    if (this.poisoned) return
    this.poisoned = true
    this.firstFailure = failure
  }

  get isPoisoned(): boolean {
    return this.poisoned
  }

  get poisonCause(): unknown {
    return this.firstFailure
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
