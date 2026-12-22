import { listIdColumn } from '@opensaas/stack-core'
import type { Plugin } from '@opensaas/stack-core/extend'
import type { AuthConfig, NormalizedAuthConfig } from './types.js'
import { normalizeAuthConfig } from './index.js'
import { assertSessionFieldsWriteDecided } from './session-field-writes.js'
import { getAuthLists } from '../lists/index.js'

function resolveAuthIdField(
  idField: NormalizedAuthConfig['idField'],
  appDefault: 'uuid7' | 'cuid2' | 'cuid' | 'int autoincrement' | undefined,
): 'uuid7' | 'cuid2' | 'cuid' {
  const resolved = idField ?? appDefault ?? 'uuid7'
  if (resolved === 'int autoincrement') {
    throw new Error(
      "[@opensaas/stack-auth] the Auth lists cannot use `db.idField: 'int autoincrement'` — " +
        "better-auth's adapter treats every id as a string (ADR-0048, ADR-0060), and the app's " +
        `own \`db.idField\` default resolves to "int autoincrement". Pass ` +
        "`authPlugin({ idField: 'uuid7' })`, `'cuid2'` or `'cuid'` to pick a " +
        'string strategy for just the Auth lists.',
    )
  }
  return resolved
}

/**
 * Auth plugin for OpenSaas Stack
 * Provides Better-auth integration with automatic list generation and session management
 *
 * @example
 * ```typescript
 * import { config } from '@opensaas/stack-core'
 * import { authPlugin } from '@opensaas/stack-auth'
 *
 * export default config({
 *   plugins: [
 *     authPlugin({
 *       emailAndPassword: { enabled: true },
 *       sessionFields: ['userId', 'email', 'name', 'role']
 *     })
 *   ],
 *   db: { provider: 'postgresql' },
 *   lists: { Post: list({...}) }
 * })
 * ```
 */
export function authPlugin(config: AuthConfig): Plugin {
  const normalized = normalizeAuthConfig(config)

  return {
    name: 'auth',
    dataType: "import('@opensaas/stack-auth').NormalizedAuthConfig",
    version: '0.1.0',

    runtimeServiceTypes: {
      import: "import type { AuthRuntimeServices } from '@opensaas/stack-auth'",
      typeName: 'AuthRuntimeServices',
    },

    init: async (context) => {
      const authLists = getAuthLists(
        normalized.extendUserList,
        normalized.models,
        normalized.access,
        normalized.betterAuthPlugins,
        normalized.credentialFields,
        normalized.fieldAccess,
      )

      const idField = resolveAuthIdField(normalized.idField, context.config.db.idField)

      for (const [listName, derived] of Object.entries(authLists)) {
        const listConfig = { ...derived, db: { ...derived.db, idField } }
        if (context.config.lists[listName]) {
          const existingIdField = listIdColumn(context.config, listName)?.strategy
          if (existingIdField !== idField) {
            throw new Error(
              `[@opensaas/stack-auth] "${listName}" already exists (declared by the application, ` +
                `or by another plugin that ran before authPlugin) with its own \`db.idField\` ` +
                `resolving to "${existingIdField}", but authPlugin's Auth lists resolve to ` +
                `"${idField}". Both must mint ids the same way — set "${listName}"'s own ` +
                `\`db.idField\` to "${idField}", or pass \`authPlugin({ idField: ` +
                `'${existingIdField}' })\` if that is 'uuid7', 'cuid2' or 'cuid'.`,
            )
          }

          context.extendList(listName, {
            fields: listConfig.fields,
            hooks: listConfig.hooks,
            mcp: listConfig.mcp,
          })
        } else {
          context.addList(listName, listConfig)
        }
      }

      context.setPluginData<NormalizedAuthConfig>('auth', normalized)
    },

    beforeGenerate: async (generationConfig) => {
      await assertSessionFieldsWriteDecided(generationConfig, normalized)

      const authSchemas = Array.from(
        new Set(
          Object.values(normalized.models)
            .map((model) => model.schema)
            .filter((schema): schema is string => Boolean(schema)),
        ),
      )

      if (authSchemas.length === 0) {
        return generationConfig
      }

      const schemas = Array.from(
        new Set(['public', ...(generationConfig.db.schemas ?? []), ...authSchemas]),
      )

      const lists = Object.fromEntries(
        Object.entries(generationConfig.lists).map(([listKey, listConfig]) => {
          if (listConfig.db?.schema) {
            return [listKey, listConfig]
          }
          return [listKey, { ...listConfig, db: { ...listConfig.db, schema: 'public' } }]
        }),
      )

      return {
        ...generationConfig,
        db: { ...generationConfig.db, schemas },
        lists,
      }
    },

    runtime: (context, sudo) => {
      const userDbKey = normalized.models.user.modelName

      return {
        getUser: async (userId: string) => {
          return await sudo().db[userDbKey].where({ id: userId }).first()
        },

        getCurrentUser: async () => {
          if (!context.session?.userId) {
            return null
          }
          return await sudo().db[userDbKey].where({ id: context.session.userId }).first()
        },
      }
    },
  }
}
