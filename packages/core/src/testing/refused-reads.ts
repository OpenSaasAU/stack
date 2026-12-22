import type { AccessContext } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import { engineContextOf, type AnyStackContext } from '../context/engine-context.js'
import { rebindDb } from '../context/index.js'
import { resolveListMembers, type ListMembers } from '../members/list-members.js'
import { createSecuredRead } from '../secured/read.js'

/** One read that threw, as {@link refusedReads} reports it. */
export interface RefusedRead {
  list: string
  /** The relation the read included; absent when the list itself could not be read. */
  relation?: string
  error: unknown
}

function relationsOf(members: ListMembers): string[] {
  return [...members.members.values()].flatMap((member) =>
    member.kind === 'syntheticBackRelation' ||
    (member.kind === 'field' && member.storage.kind === 'relation')
      ? [member.name]
      : [],
  )
}

async function errorOf(read: () => Promise<unknown>): Promise<{ error: unknown } | undefined> {
  try {
    await read()
    return undefined
  } catch (error) {
    return { error }
  }
}

async function refusedReadsOf(
  context: AccessContext,
  config: OpenSaasConfig,
  list: string,
): Promise<RefusedRead[]> {
  const rows = createSecuredRead({
    listName: list,
    listConfig: config.lists[list],
    ormHandle: context.ormHandle,
    context,
    config,
    rebindDb: rebindDb(config),
  })
  const unread = await errorOf(() => rows.first())
  if (unread !== undefined) return [{ list, ...unread }]

  const refused: RefusedRead[] = []
  for (const relation of relationsOf(resolveListMembers(config, list))) {
    const failed = await errorOf(() => rows.include(relation).first())
    if (failed !== undefined) refused.push({ list, relation, ...failed })
  }
  return refused
}

/**
 * Reads every list, and every relation of every list, as `context`'s session,
 * and reports each read whose access rules throw rather than answer. Two lists
 * scoped through each other are refused only when they are read, and only for a
 * session whose rule returns a filter, so run this once per role.
 *
 * It finds a rule that throws, not one that hides too much: a list nobody may
 * see reads as empty and is not reported. A field rule runs only on a row, so
 * it is covered only for the lists the test has filled.
 *
 * @example
 * ```typescript
 * import { createTestDatabase, refusedReads } from '@opensaas/stack-core/testing'
 *
 * test.each(['admin', 'teacher', 'parent'])('a %s can read every list', async (role) => {
 *   expect(await refusedReads(database.context({ userId: 'u1', role }))).toEqual([])
 * })
 * ```
 */
export async function refusedReads(context: AnyStackContext): Promise<RefusedRead[]> {
  const engine = engineContextOf(context)
  const config = engine._config
  if (config === undefined) throw new Error('refusedReads() needs a context the engine built.')

  const refused: RefusedRead[] = []
  for (const list of Object.keys(config.lists)) {
    refused.push(...(await refusedReadsOf(engine, config, list)))
  }
  return refused
}
