import type { TransactionOptions } from '../access/transaction-registry.js'
import { overriddenDb, type DefinedAccessOverrides } from './access-overrides.js'
import { throwReturnedFailure } from './failures.js'
import type {
  ProcedureContext,
  ProcedureHostContext,
  ProcedureHostTransactionContext,
  ProcedureTransactionContext,
} from './procedure.js'

function transactionContextOf<Tx extends ProcedureHostTransactionContext>(
  transaction: Tx,
  overrides: DefinedAccessOverrides | undefined,
): ProcedureTransactionContext<Tx> {
  const face: ProcedureTransactionContext<Tx> = Object.freeze({
    db: overriddenDb(transaction, overrides),
    session: transaction.session,
    storage: transaction.storage,
    plugins: transaction.plugins,
    advisoryLock: (key: string) => transaction.advisoryLock(key),
    transaction: <T>(
      fn: (txContext: ProcedureTransactionContext<Tx>) => Promise<T>,
      options?: TransactionOptions,
    ) =>
      transaction.transaction(async () => {
        const result = await fn(face)
        throwReturnedFailure(result)
        return result
      }, options),
  })
  return face
}

/**
 * The runtime-narrowed context a procedure is handed, its `db` under the
 * procedure's access overrides when it declares any. See ADR-0086.
 */
export function procedureContextOf<
  C extends ProcedureHostContext<Tx>,
  Tx extends ProcedureHostTransactionContext,
>(context: C, overrides?: DefinedAccessOverrides): ProcedureContext<C, Tx> {
  return Object.freeze({
    db: overriddenDb(context, overrides),
    session: context.session,
    storage: context.storage,
    plugins: context.plugins,
    transaction: <T>(
      fn: (txContext: ProcedureTransactionContext<Tx>) => Promise<T>,
      options?: TransactionOptions,
    ) =>
      context.transaction(async (transaction) => {
        const result = await fn(transactionContextOf(transaction, overrides))
        throwReturnedFailure(result)
        return result
      }, options),
  })
}
