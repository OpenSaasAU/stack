import { getAuthTables } from 'better-auth/db'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { letsUsersUpdateOwnRow } from '@opensaas/stack-core/internal'
import { buildBetterAuthTableOptions } from './derive-auth-lists.js'
import type { NormalizedAuthConfig } from './types.js'

export function betterAuthUserFields(authConfig: NormalizedAuthConfig): Set<string> {
  const tables = getAuthTables(
    buildBetterAuthTableOptions(authConfig.models, authConfig.betterAuthPlugins),
  )
  return new Set(Object.keys(tables.user?.fields ?? {}))
}

/**
 * Throws when a field the application added to the user list is projected onto
 * the session, users may update their own row, and the field has no `update`
 * rule: a user could then change what every access rule reads about them
 * (ADR-0105). better-auth's own fields are left to ADR-0073's denies.
 */
export async function assertSessionFieldsWriteDecided(
  config: OpenSaasConfig,
  authConfig: NormalizedAuthConfig,
): Promise<void> {
  const userListKey = authConfig.models.user.modelName
  const userList = config.lists[userListKey]
  if (userList === undefined) return

  const ownedByBetterAuth = betterAuthUserFields(authConfig)
  const undecided = authConfig.sessionFields.filter((name) => {
    if (ownedByBetterAuth.has(name) || !Object.hasOwn(userList.fields, name)) return false
    const access = userList.fields[name].access
    return access?.write !== 'hooks' && !access?.update
  })
  if (undecided.length === 0 || !(await letsUsersUpdateOwnRow(userList))) return

  throw new Error(
    undecided
      .map(
        (name) =>
          `[@opensaas/stack-auth] "${userListKey}.${name}" is in sessionFields, so access rules can ` +
          `trust it, but it has no update rule and users may update their own row, so a user can ` +
          `set it to anything. Give the field access: { update: ({ session }) => … } naming who ` +
          `may change it, or () => true if users may choose it themselves.`,
      )
      .join('\n'),
  )
}
