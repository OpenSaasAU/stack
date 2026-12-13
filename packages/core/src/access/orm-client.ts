import type { OrmClient, OrmModelDelegate } from './types.js'

/**
 * Thrown when the ORM client carries no delegate for a list the config
 * declares — the client and the config disagree about what the database
 * holds, which is a generation or wiring fault rather than an access denial,
 * so it is reported rather than silently treated as an empty result.
 */
export class OrmModelMissingError extends Error {
  constructor(readonly listName: string) {
    super(
      `The ORM client has no model for list "${listName}". ` +
        `Re-run \`opensaas generate\` so the emitted contract matches the config.`,
    )
    this.name = 'OrmModelMissingError'
  }
}

export function hasFunctionMembers(value: unknown, members: readonly string[]): boolean {
  if (typeof value !== 'object' || value === null) return false
  return members.every((member) => typeof Reflect.get(value, member) === 'function')
}

function isDelegate(value: unknown): value is OrmModelDelegate {
  return hasFunctionMembers(value, [
    'findUnique',
    'findFirst',
    'findMany',
    'create',
    'update',
    'delete',
    'count',
  ])
}

/**
 * Resolve one list's delegate off the ORM client. List names are config values
 * resolved at runtime, so the client is indexed by key and the result checked
 * rather than assumed — this is the single place that step happens, and the
 * reason {@link OrmClient} needs no per-model type.
 */
export function ormModel(ormHandle: OrmClient, listName: string): OrmModelDelegate {
  const delegate = ormHandle[listName]
  if (!isDelegate(delegate)) {
    throw new OrmModelMissingError(listName)
  }
  return delegate
}
