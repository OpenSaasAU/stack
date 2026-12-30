import { AsyncLocalStorage } from 'node:async_hooks'
import { createAdapterFactory } from 'better-auth/adapters'
import { all } from '@prisma/orm-family-sql/orm-client'
import type {
  AdapterFactory,
  AdapterFactoryConfig,
  CleanedWhere,
  CustomAdapter,
  DBAdapter,
} from 'better-auth/adapters'
import type { BetterAuthOptions } from 'better-auth'
import type { Expression, ScopeField } from '@prisma/orm-family-sql/relational-core'
import { listIdColumn } from '@opensaas/stack-core'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import type { UnsafeSurface } from '@opensaas/stack-core/unsafe'
import {
  authCollection,
  authSqlTable,
  type AuthCollection,
  type AuthRow,
  type AuthSqlFieldProxy,
  type AuthSqlFunctions,
} from './surface.js'
import { fitIdToStrategy, fitWhereIds, type ForcedIdStrategy } from './forced-id.js'
import { applyOrmWhere, AuthWhereError, sqlWhere, type AuthFieldResolution } from './where.js'

export { AuthModelUnreachableError } from './surface.js'
export { AuthWhereError } from './where.js'

function refuseEmptyWhere(adapter: DBAdapter): DBAdapter {
  const update = adapter.update.bind(adapter)
  const remove = adapter.delete.bind(adapter)
  return {
    ...adapter,
    update: async (args) => {
      requirePredicate('update', args.model, args.where)
      return await update(args)
    },
    delete: async (args) => {
      requirePredicate('delete', args.model, args.where)
      await remove(args)
    },
  }
}

function requirePredicate(operation: string, model: string, where: readonly unknown[]): void {
  if (where.length === 0) {
    throw new AuthWhereError(`${operation} on "${model}" needs at least one where clause.`)
  }
}

/**
 * The id capabilities to declare to better-auth's adapter factory, derived
 * from the Auth lists' actual resolved `idField` strategy rather than
 * assumed — so they can never contradict the emitted column type (#1239).
 * Every Auth list mints ids the same way (`authPlugin`'s `init` throws at
 * config time on any disagreement between an app-declared list and the
 * plugin's own choice, ADR-0048/0060), so the `user` model's resolved
 * strategy speaks for all of them.
 */
export function authIdCapabilities(
  config: OpenSaasConfig,
  registry: Record<string, string>,
): { supportsUUIDs: boolean; supportsNumericIds: boolean } {
  const strategy = listIdColumn(config, registry.user)?.strategy
  return { supportsUUIDs: strategy === 'uuid7', supportsNumericIds: false }
}

function forcedIdStrategy(
  config: OpenSaasConfig,
  registry: Record<string, string>,
): ForcedIdStrategy {
  const strategy = listIdColumn(config, registry.user)?.strategy
  return strategy === 'uuid7' || strategy === 'cuid' ? strategy : 'cuid2'
}

/** Thrown when the adapter cannot carry out an operation better-auth asked for. */
export class AuthAdapterError extends Error {
  constructor(message: string) {
    super(`[@opensaas/stack-auth] ${message}`)
    this.name = 'AuthAdapterError'
  }
}

/**
 * Thrown when better-auth asks for a model the derived Auth lists do not carry.
 *
 * The registry is built by the same `deriveAuthLists` call that produced the
 * lists, so a miss means better-auth is running with a plugin the OpenSaaS
 * config was not built with — the table was never generated.
 */
export class AuthModelUnregisteredError extends Error {
  constructor(
    readonly model: string,
    readonly registered: readonly string[],
  ) {
    super(
      `[@opensaas/stack-auth] better-auth asked for model "${model}", which \`authPlugin\` ` +
        `derived no list for. Registered models: ${registered.join(', ') || '(none)'}. ` +
        `Pass a better-auth plugin to \`authPlugin({ betterAuthPlugins })\` so its tables ` +
        `reach the generated schema.`,
    )
    this.name = 'AuthModelUnregisteredError'
  }
}

interface ModelCoordinate {
  readonly listKey: string
  readonly table: string
  readonly namespace: string
}

/**
 * Runs `body` against one lane. The root adapter's is the running context's
 * own transaction; a transaction-bound adapter's is the identity on the lane
 * it is already bound to, because Postgres has no nested transaction to open.
 */
export type AuthTransactionBracket = <R>(body: (lane: UnsafeSurface) => Promise<R>) => Promise<R>

/** What {@link opensaasAuthAdapter} needs to address the database. */
export interface OpenSaasAuthAdapterOptions {
  /** The resolved OpenSaaS config, for each derived list's table and schema. */
  config: OpenSaasConfig
  /** The running context's Unsafe surface — the lanes every operation runs on. */
  unsafe: UnsafeSurface
  /** better-auth model key → derived list key, from `getAuthListRegistry`. */
  registry: Record<string, string>
  /**
   * Run `body` in one database transaction, against that transaction's own
   * Unsafe surface. Both the factory's transaction option and `consumeOne`'s
   * resolve-then-delete pair are carried on this (ADR-0060).
   */
  transaction: AuthTransactionBracket
}

function asAdapterResult<T>(row: unknown): T {
  return row as T
}

function isColumnValues(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isIdentity(value: unknown): value is string {
  return typeof value === 'string'
}

function clientIssuedValue(
  fns: AuthSqlFunctions,
  column: Expression<ScopeField>,
  value: unknown,
): Expression<ScopeField> {
  const { returnType } = column
  if (value === null) return fns.raw`NULL`.returns({ ...returnType, nullable: true })
  const comparison = fns.eq(column, value).buildAst()
  if (comparison.kind !== 'binary') {
    throw new AuthAdapterError(`the typed-SQL lane answered "${comparison.kind}" for an equality.`)
  }
  return { returnType, buildAst: () => comparison.right }
}

function renameKeys(
  row: Record<string, unknown>,
  rename: (key: string) => string | undefined,
): AuthRow {
  const renamed: AuthRow = {}
  for (const [key, value] of Object.entries(row)) {
    renamed[rename(key) ?? key] = value
  }
  return renamed
}

/**
 * The stack-authored better-auth adapter: better-auth's own adapter factory
 * over the Unsafe surface (ADR-0060).
 *
 * Eight of the ten methods are Collection calls on the surface's ORM lane.
 * `incrementOne` and an unconditional `deleteMany` are single typed-SQL
 * statements through the surface's executors, because a Collection expresses
 * neither `SET n = n + δ` nor a `DELETE` with no `WHERE`.
 *
 * Every query runs marked as intentionally unscoped: this is auth's own
 * bookkeeping, outside the Access Filter by construction (ADR-0038, ADR-0049).
 *
 * The factory's transaction option is implemented by a second factory
 * instance, built once and reading its lane from an AsyncLocalStorage store —
 * the transaction-bound Unsafe surface inside a transaction, the outer surface
 * when there is none — so sign-up's user, account and session writes commit or
 * roll back as one. ADR-0042's rule applies unchanged: no isolation level is
 * selectable, and auth transactions run at Read Committed.
 *
 * The ROOT factory instance (what `opensaasAuthAdapter` itself returns, and
 * therefore what better-auth's `AuthContext.adapter` is — reached via a
 * `databaseHooks` `before`/`after` hook's `GenericEndpointContext.context.adapter`,
 * as opposed to the transaction-bound instance that `getCurrentAdapter` hands
 * `internalAdapter`) reads its lane from the SAME AsyncLocalStorage store as
 * the transaction-bound instance, not a closed-over `unsafe`. Both instances
 * run inside the same `boundLane.run(lane, …)` call for the life of the
 * transaction — the outer `config.transaction` callback IS that call — so a
 * hook awaiting `context.context.adapter.findOne(...)` during sign-up reaches
 * the transaction-bound lane exactly like a call through `getCurrentAdapter`
 * would, without better-auth's own ALS routing (`runWithTransaction` →
 * `getCurrentAdapter`, which the root instance is never registered with)
 * needing to change. Outside a transaction `boundLane` holds nothing and the
 * outer lane answers, as before. See #1252.
 *
 * Known limits:
 * - **No joins.** `advanced.database.joins` is refused at config time rather
 *   than left to the factory's silent per-model fallback.
 * - **No `createSchema`.** The Auth lists derive from `getAuthTables` and the
 *   stack's generator emits the contract, so better-auth's CLI (`generate`,
 *   `migrate`) is unsupported against this adapter.
 * - **No account-identity uniqueness.** better-auth's own `getAuthTables()`
 *   declares no table-level unique constraint on the account identity
 *   (`providerId` + `accountId`) — it tried one scoped by a new `issuer`
 *   column in 1.7.0/1.7.1 (issue #986) and reverted it in 1.7.4
 *   ([better-auth/better-auth#11153](https://github.com/better-auth/better-auth/pull/11153),
 *   see [#1596](https://github.com/OpenSaasAU/stack/issues/1596)), committing
 *   to no further core schema changes for the rest of v1. Nothing in the
 *   database stops two concurrent sign-ins through the same provider
 *   identity from creating two accounts; better-auth's own existence check is
 *   all that stands between them.
 * - **Forced ids are mapped, not preserved,** except on a `cuid` list, whose
 *   `text` column takes an id of any shape. Elsewhere a forced id that does not
 *   fit the list's id strategy is stored as a deterministic UUIDv5 (or cuid-shaped hash)
 *   of it, so the row's `id` differs from the one better-auth asked for, and
 *   only an `id` clause is remapped, not a foreign key holding it.
 * - Errors arrive as the driver's own: the Unsafe surface is excluded from the
 *   stack's error normalisation (ADR-0042).
 */
export function opensaasAuthAdapter(
  options: OpenSaasAuthAdapterOptions,
): AdapterFactory<BetterAuthOptions> {
  const { config, unsafe, registry, transaction } = options
  const { supportsUUIDs, supportsNumericIds } = authIdCapabilities(config, registry)
  const idStrategy = forcedIdStrategy(config, registry)

  function coordinate(model: string, toModelKey: (model: string) => string): ModelCoordinate {
    const listKey = registry[toModelKey(model)]
    if (listKey === undefined) {
      throw new AuthModelUnregisteredError(model, Object.keys(registry))
    }
    const listDb = config.lists[listKey]?.db
    return { listKey, table: listDb?.map ?? listKey, namespace: listDb?.schema ?? 'public' }
  }

  function factoryOn(
    keepsForcedUuids: boolean,
    laneOf: () => UnsafeSurface,
    bracket: AuthTransactionBracket,
    factoryTransaction: AdapterFactoryConfig['transaction'],
  ): AdapterFactory<BetterAuthOptions> {
    return createAdapterFactory<BetterAuthOptions>({
      config: {
        adapterId: 'opensaas-stack',
        adapterName: 'OpenSaaS Stack',
        disableIdGeneration: !keepsForcedUuids,
        supportsUUIDs,
        supportsNumericIds,
        supportsDates: false,
        supportsBooleans: true,
        supportsJSON: false,
        supportsArrays: false,
        transaction: factoryTransaction,
      },
      adapter: ({
        getDefaultModelName,
        getDefaultFieldName,
        getFieldName,
        getFieldAttributes,
        schema,
      }): CustomAdapter => {
        const at = (model: string): ModelCoordinate => coordinate(model, getDefaultModelName)

        const collectionFor = (model: string, lane: UnsafeSurface = laneOf()): AuthCollection => {
          const { namespace, listKey } = at(model)
          return authCollection(lane, namespace, listKey)
        }

        const toFieldKey =
          (model: string) =>
          (column: string): string => {
            try {
              return getDefaultFieldName({ model, field: column })
            } catch {
              return column
            }
          }

        const toColumn =
          (model: string) =>
          (fieldKey: string): string | undefined => {
            try {
              return getFieldName({ model, field: fieldKey })
            } catch {
              return undefined
            }
          }

        const isBigInt = (model: string, fieldKey: string): boolean => {
          try {
            return getFieldAttributes({ model, field: fieldKey }).bigint === true
          } catch {
            return false
          }
        }

        const resolveField =
          (model: string) =>
          (column: string): AuthFieldResolution => {
            const key = toFieldKey(model)(column)
            return { key, isBigInt: isBigInt(model, key) }
          }

        const narrow = (
          model: string,
          where: readonly CleanedWhere[],
          lane: UnsafeSurface = laneOf(),
        ): AuthCollection =>
          applyOrmWhere(
            collectionFor(model, lane),
            fitWhereIds(idStrategy, where),
            resolveField(model),
          )

        const outward = (model: string, row: AuthRow | null): AuthRow | null => {
          if (row === null) return null
          const narrowed: AuthRow = {}
          for (const [key, value] of Object.entries(row)) {
            narrowed[key] =
              typeof value === 'bigint' && isBigInt(model, key) ? Number(value) : value
          }
          return renameKeys(narrowed, toColumn(model))
        }

        const inward = (model: string, data: Record<string, unknown>): AuthRow => {
          const widened: AuthRow = {}
          for (const [column, value] of Object.entries(data)) {
            const field = resolveField(model)(column)
            widened[field.key] =
              column === 'id' && typeof value === 'string'
                ? fitIdToStrategy(idStrategy, value)
                : field.isBigInt && typeof value === 'number'
                  ? BigInt(value)
                  : value
          }
          return widened
        }

        const columnsOf = (model: string): string[] => {
          const fields = schema[getDefaultModelName(model)]?.fields ?? {}
          return ['id', ...Object.keys(fields).map((field) => getFieldName({ model, field }))]
        }

        const project = (
          collection: AuthCollection,
          model: string,
          select?: string[],
        ): AuthCollection =>
          !select || select.length === 0
            ? collection
            : collection.select(...select.map(toFieldKey(model)))

        const sqlColumn = (
          fields: AuthSqlFieldProxy,
          table: string,
          column: string,
        ): Expression<ScopeField> => {
          const target = fields[column]
          if (target === undefined) {
            throw new AuthAdapterError(
              `the typed-SQL lane exposes no column "${column}" on "${table}".`,
            )
          }
          return target
        }

        return {
          async create({ model, data, select }) {
            const created = await project(collectionFor(model), model, select).create(
              inward(model, data),
            )
            return asAdapterResult(outward(model, created))
          },

          async findOne({ model, where, select }) {
            requirePredicate('findOne', model, where)
            const found = await project(narrow(model, where), model, select).first()
            return asAdapterResult(outward(model, found))
          },

          async findMany({ model, where, limit, select, sortBy, offset }) {
            let collection = project(narrow(model, where ?? []), model, select)
            if (sortBy) {
              const fieldKey = toFieldKey(model)(sortBy.field)
              const descending = sortBy.direction === 'desc'
              collection = collection.orderBy((accessor) => {
                const field = accessor[fieldKey]
                if (!field) {
                  throw new AuthAdapterError(
                    `the ORM lane exposes no field "${fieldKey}" on "${model}" to sort on.`,
                  )
                }
                return descending ? field.desc() : field.asc()
              })
            }
            if (typeof offset === 'number') collection = collection.offset(offset)
            const rows = await collection.limit(limit).all()
            return asAdapterResult(rows.map((row) => outward(model, row)))
          },

          async count({ model, where }) {
            const counted = await narrow(model, where ?? []).aggregate((aggregate) => ({
              n: aggregate.count(),
            }))
            return counted.n
          },

          async update({ model, where, update }) {
            if (!isColumnValues(update)) {
              throw new AuthAdapterError(
                `update on "${model}" expects an object of column values, got ${typeof update}.`,
              )
            }
            const updated = await narrow(model, where).updateFirst(inward(model, update))
            return asAdapterResult(outward(model, updated))
          },

          async updateMany({ model, where, update }) {
            const rows =
              where.length > 0 ? narrow(model, where) : collectionFor(model).where(() => all())
            return await rows.updateAndCount(inward(model, update))
          },

          async delete({ model, where }) {
            await narrow(model, where).deleteFirst()
          },

          async deleteMany({ model, where }) {
            if (where.length > 0) return await narrow(model, where).deleteAndCount()

            const { namespace, table } = at(model)
            const surface = laneOf()
            const stats = await surface.execute(
              authSqlTable(surface, namespace, table).delete().build(),
            )
            return stats.affectedRows
          },

          async consumeOne({ model, where }) {
            requirePredicate('consumeOne', model, where)
            return await bracket(async (lane) => {
              const target = await narrow(model, where, lane).first()
              if (target === null) return asAdapterResult(null)

              const identity = target.id
              if (!isIdentity(identity)) {
                throw new AuthAdapterError(
                  `consumeOne on "${model}" resolved a row with no string id to delete by.`,
                )
              }

              const claimed = await narrow(
                model,
                [
                  ...where,
                  {
                    field: 'id',
                    operator: 'eq',
                    value: identity,
                    connector: 'AND',
                    mode: 'sensitive',
                  },
                ],
                lane,
              ).deleteAndCount()
              return asAdapterResult(claimed > 0 ? outward(model, target) : null)
            })
          },

          async incrementOne({ model, where, increment, set }) {
            requirePredicate('incrementOne', model, where)
            const { namespace, table } = at(model)
            const surface = laneOf()
            const plan = authSqlTable(surface, namespace, table)
              .update((fields: AuthSqlFieldProxy, fns: AuthSqlFunctions) => {
                const assignments: Record<string, Expression<ScopeField>> = {}
                for (const [column, delta] of Object.entries(increment)) {
                  const target = sqlColumn(fields, table, column)
                  const widened =
                    resolveField(model)(column).isBigInt && typeof delta === 'number'
                      ? BigInt(delta)
                      : delta
                  assignments[column] =
                    fns.raw`${target} + ${clientIssuedValue(fns, target, widened)}`.returns({
                      codecId: target.returnType.codecId,
                      nullable: true,
                    })
                }
                for (const [column, value] of Object.entries(set ?? {})) {
                  const widened =
                    resolveField(model)(column).isBigInt && typeof value === 'number'
                      ? BigInt(value)
                      : value
                  assignments[column] = clientIssuedValue(
                    fns,
                    sqlColumn(fields, table, column),
                    widened,
                  )
                }
                return assignments
              })
              .where((fields, fns) =>
                sqlWhere(fields, fns, fitWhereIds(idStrategy, where), resolveField(model)),
              )
              .returning(...columnsOf(model))
              .build()

            const updated = await surface.query<AuthRow>(plan).first()
            return asAdapterResult(outward(model, updated))
          },
        }
      },
    })
  }

  const boundLane = new AsyncLocalStorage<UnsafeSurface>()
  const laneOf = (): UnsafeSurface => boundLane.getStore() ?? unsafe

  const bound = (keepsForcedUuids: boolean) =>
    factoryOn(keepsForcedUuids, laneOf, (body) => body(laneOf()), false)

  return (betterAuthOptions) => {
    const keepsForcedUuids =
      supportsUUIDs && betterAuthOptions.advanced?.database?.generateId === 'uuid'
    const boundAdapter = refuseEmptyWhere(bound(keepsForcedUuids)(betterAuthOptions))
    const rootBracket: AuthTransactionBracket = (body) => {
      const lane = boundLane.getStore()
      return lane === undefined ? transaction(body) : body(lane)
    }
    return refuseEmptyWhere(
      factoryOn(keepsForcedUuids, laneOf, rootBracket, (callback) =>
        transaction(async (lane) => await boundLane.run(lane, () => callback(boundAdapter))),
      )(betterAuthOptions),
    )
  }
}
