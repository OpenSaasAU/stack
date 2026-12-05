import { Pool } from 'pg'
import type { PostgresOptionsBase, PostgresOptions } from '@prisma/orm-postgres/runtime'
import type { DatabaseClientConfig } from '../config/types.js'
import { findDatabaseConnection, resolveDatabaseUrl, type DatabaseUrlLookupOptions } from './url.js'

const DEV_CONNECTION_TIMEOUT_MS = 20_000

type PostgresBindingOptions = PostgresOptions<never>

/**
 * The connection half of the runtime client's construction options — what the
 * generated context spreads into `postgres()` beside the contract, the
 * extensions and the tripwire. Exactly one of `pg` and `url` is ever present.
 */
export interface RuntimeConnectionOptions {
  /** A pool or client the runtime binds to instead of dialling `url` itself. */
  readonly pg?: NonNullable<PostgresBindingOptions['pg']>
  /** The connection string, when the runtime opens its own pool. */
  readonly url?: string
  /** Timeouts handed to the runtime's own pool, from `db.client.poolOptions`. */
  readonly poolOptions?: PostgresOptionsBase['poolOptions']
  /** Present, and `false`, only on the Dev database (ADR-0063). */
  readonly verifyContractSignature?: PostgresOptionsBase['verifyContractSignature']
}

/**
 * Choose how the generated runtime client connects, from the app's
 * `db.client` binding and the stack's URL lookup (ADR-0049, ADR-0063).
 *
 * Three branches, in order:
 *
 * 1. `db.client.pg` — the app owns the pool. The factory is called here, and
 *    nowhere else, so a config load that never reaches the runtime opens no
 *    connection. Call this once per process, under the client singleton. An
 *    explicit pool wins outright, so it also displaces branch 2: a pool
 *    supplied while the Dev database is running gets neither workaround
 *    ADR-0063 requires, and is warned about rather than silently rebound.
 * 2. Dev-database provenance — a single-connection pool with the contract
 *    marker check off.
 * 3. An env URL — the connection string and Prisma's defaults.
 *
 * The pool built on branch 2 is not owned by anything: rc.8 installs
 * `ownedDispose` for `kind: 'url'` bindings only, so nothing ends it. The dev
 * loop's database is ephemeral and goes with the process, which is why that is
 * survivable here and not on branch 1.
 *
 * @throws {DatabaseUrlUnresolvedError} on branch 2/3 when neither
 *   `DATABASE_URL` nor a running dev database supplies a connection.
 *
 * @example
 * ```typescript
 * postgres<Contract>({
 *   contractJson,
 *   middleware: [originTripwire],
 *   ...resolveRuntimeConnection(config.db.client),
 * })
 * ```
 */
export function resolveRuntimeConnection(
  client?: DatabaseClientConfig,
  options: DatabaseUrlLookupOptions = {},
): RuntimeConnectionOptions {
  const pg = client?.pg?.()
  if (pg !== undefined) {
    if (findDatabaseConnection(options)?.provenance === 'dev-database') {
      console.warn(
        'opensaas: db.client.pg is bound while the dev database is running, so this pool ' +
          'replaces the single-connection binding that database needs (ADR-0063). Expect ' +
          'corrupted session state and a deadlock on the contract marker; unset db.client.pg ' +
          'to run against `opensaas dev`, or point DATABASE_URL at your own Postgres.',
      )
    }
    return { pg }
  }

  const { url, provenance } = resolveDatabaseUrl(options)

  if (provenance === 'dev-database') {
    return {
      pg: new Pool({
        connectionString: url,
        max: 1,
        connectionTimeoutMillis: DEV_CONNECTION_TIMEOUT_MS,
      }),
      verifyContractSignature: false,
    }
  }

  return client?.poolOptions !== undefined ? { url, poolOptions: client.poolOptions } : { url }
}
