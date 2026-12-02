/**
 * @opensaas/stack-auth — Better-auth integration for OpenSaas Stack.
 *
 * @example
 * ```typescript
 * // opensaas.config.ts
 * import { config } from '@opensaas/stack-core'
 * import { authPlugin } from '@opensaas/stack-auth'
 *
 * export default config({
 *   plugins: [
 *     authPlugin({
 *       emailAndPassword: { enabled: true },
 *       emailVerification: { enabled: true },
 *     })
 *   ],
 *   db: { provider: 'postgresql' },
 *   lists: { ... }
 * })
 * ```
 */

export { normalizeAuthConfig } from './config/index.js'
export { authPlugin } from './config/plugin.js'
export type { AuthConfig, NormalizedAuthConfig } from './config/index.js'
export type * from './config/types.js'

export { deriveAuthLists } from './config/derive-auth-lists.js'
export type { DerivedAuthLists } from './config/derive-auth-lists.js'

export { adoptBetterAuthTables } from './config/adopt-better-auth-tables.js'
export type {
  AdoptBetterAuthTablesOptions,
  AdoptBetterAuthTablesConfig,
} from './config/adopt-better-auth-tables.js'

export type { AuthRuntimeServices } from './runtime/types.js'

export {
  getAuthLists,
  createUserList,
  createSessionList,
  createAccountList,
  createVerificationList,
} from './lists/index.js'
export type { ExtendUserListConfig } from './lists/index.js'
