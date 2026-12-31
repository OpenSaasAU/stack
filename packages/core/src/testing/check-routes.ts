import { declaredRoutesOf } from '../access/routes.js'
import type { AccessContext, PrismaFilter } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import { deriveContext } from '../context/derived-context.js'
import { engineContextOf, type AnyStackContext } from '../context/engine-context.js'
import { rebindDb } from '../context/index.js'
import { resolveExistingTarget } from '../context/write-target.js'
import { createSecuredRead } from '../secured/read.js'
import type { Where } from '../secured/vocabulary.js'
import { whereCombinators, writeCollection } from '../secured/write.js'

/** Where a list's declared routes and its real rule disagree, as {@link checkRoutes} found it. */
export interface RouteCheck {
  /** Ids of the rows the rule lets through that no declared route matches. */
  undeclared: (string | number)[]
  /** Declared routes that match none of the rows the rule lets through. */
  unused: PrismaFilter[]
}

type RowId = string | number

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFilter(value: unknown): value is Where {
  return isRecord(value)
}

function idOf(row: unknown): RowId {
  const id: unknown = isRecord(row) ? row.id : undefined
  if (typeof id !== 'string' && typeof id !== 'number') throw new Error('A row has no id.')
  return id
}

function filtersFrom(declared: unknown, list: string): Where[] {
  if (Array.isArray(declared) && declared.every(isFilter)) return declared
  throw new Error(`The routes of ${list} must be a list of filters.`)
}

/**
 * Compares the routes a list declares with `withRoutes` against its real rule, over the rows
 * in the test database and as `context`'s session. Fill the list with a row for each way in
 * and one that nobody should reach, and run it once for each kind of person.
 *
 * It proves the routes only for the rows that are there: an empty list reports every route as
 * unused.
 *
 * @example
 * ```typescript
 * import { checkRoutes, createTestDatabase } from '@opensaas/stack-core/testing'
 *
 * test('comments say how an editor reaches them', async () => {
 *   const editor = database.context({ userId: 'u1', role: 'editor' })
 *   expect(await checkRoutes(editor, 'Comment')).toEqual({ undeclared: [], unused: [] })
 * })
 * ```
 */
export async function checkRoutes(
  context: AnyStackContext,
  list: string,
  operation: 'query' | 'update' | 'delete' = 'query',
): Promise<RouteCheck> {
  const engine = engineContextOf(context)
  const config = engine._config
  if (config === undefined) throw new Error('checkRoutes() needs a context the engine built.')
  const listConfig = config.lists[list]
  if (listConfig === undefined) throw new Error(`There is no list named ${list}.`)
  const routes = declaredRoutesOf(listConfig.access?.operation?.[operation])
  if (routes === undefined) {
    throw new Error(`The ${operation} rule of ${list} declares no routes. Wrap it in withRoutes().`)
  }

  const everything = deriveContext(engine, config, { _isSudo: true })
  const reached =
    operation === 'query'
      ? await idsRead(engine, config, list)
      : await idsWritable(engine, config, list, operation, await idsRead(everything, config, list))
  const matched = new Set<RowId>()
  const unused: PrismaFilter[] = []
  for (const filter of filtersFrom(routes({ session: engine.session }), list)) {
    const ids = await idsRead(everything, config, list, filter)
    const used = [...reached].filter((id) => ids.has(id))
    if (used.length === 0) unused.push(filter)
    for (const id of used) matched.add(id)
  }
  return { undeclared: [...reached].filter((id) => !matched.has(id)), unused }
}

async function idsRead(
  context: AccessContext,
  config: OpenSaasConfig,
  list: string,
  filter: Where = {},
): Promise<Set<RowId>> {
  const rows = await createSecuredRead({
    listName: list,
    listConfig: config.lists[list],
    ormHandle: context.ormHandle,
    context,
    config,
    rebindDb: rebindDb(config),
    whereIsDeclaredByApp: true,
  })
    .where(filter)
    .select('id')
    .all()
  return new Set(rows.map(idOf))
}

async function idsWritable(
  context: AccessContext,
  config: OpenSaasConfig,
  list: string,
  operation: 'update' | 'delete',
  stored: ReadonlySet<RowId>,
): Promise<Set<RowId>> {
  const collection = writeCollection(context.ormHandle, list)
  const ops = await whereCombinators()
  const writable = new Set<RowId>()
  for (const id of stored) {
    const resolve = resolveExistingTarget(list, config.lists[list], config, { id }, operation)
    if ((await resolve(collection, ops, context)).status === 'ok') writable.add(id)
  }
  return writable
}
