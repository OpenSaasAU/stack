import {
  authFlowTestSuite,
  caseInsensitiveTestSuite,
  enableJoinTests,
  normalTestSuite,
  testAdapter,
  transactionsTestSuite,
  uuidTestSuite,
} from '@better-auth/test-utils/adapter'
import { randomUUID } from 'node:crypto'
import { getAuthTables } from 'better-auth/db'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import { config as defineConfig } from '@opensaas/stack-core'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import type { BetterAuthOptions, BetterAuthPlugin } from 'better-auth'
import type { DBFieldAttribute } from 'better-auth/db'
import { authPlugin } from '../src/config/plugin.js'
import { getAuthListRegistry } from '../src/lists/index.js'
import type { NormalizedAuthConfig } from '../src/config/types.js'
import { opensaasAuthAdapter } from '../src/adapter/index.js'
import type { AuthConfig, AuthModelConfig } from '../src/config/types.js'

const NOT_IMPLEMENTED: Record<string, boolean> = {
  ...Object.fromEntries(Object.keys(enableJoinTests).map((name) => [name, true])),
  'create - should use generateId if provided': true,
}

const HARDCODED_NON_UUID_ID: Record<string, boolean> = {
  'findOne - should not throw on record not found': true,
  'findMany - should return an empty array when no models are found': true,
  'delete - should not throw on record not found': true,
}

const BASE_MODELS = ['user', 'session', 'account', 'verification'] as const

type BaseModel = (typeof BASE_MODELS)[number]

function modelOptionsOf(options: BetterAuthOptions, model: BaseModel): AuthModelConfig {
  const declared = options[model]
  const modelName = declared && 'modelName' in declared ? declared.modelName : undefined
  const fields = declared && 'fields' in declared ? declared.fields : undefined
  return {
    ...(modelName !== undefined ? { tableName: modelName } : {}),
    ...(fields !== undefined ? { fields } : {}),
  }
}

function additionalFieldsPlugin(options: BetterAuthOptions): BetterAuthPlugin | undefined {
  const schema: Record<string, { fields: Record<string, DBFieldAttribute> }> = {}
  for (const model of BASE_MODELS) {
    const declared = options[model]
    const additional =
      declared && 'additionalFields' in declared ? declared.additionalFields : undefined
    if (additional && Object.keys(additional).length > 0) {
      schema[model] = { fields: { ...additional } }
    }
  }
  if (Object.keys(schema).length === 0) return undefined
  return { id: 'conformance-additional-fields', schema }
}

function authConfigFor(options: BetterAuthOptions): AuthConfig {
  const plugins = [...(options.plugins ?? [])]
  const additional = additionalFieldsPlugin(options)
  if (additional) plugins.push(additional)

  return {
    emailAndPassword: { enabled: true },
    betterAuthPlugins: plugins,
    user: modelOptionsOf(options, 'user'),
    session: modelOptionsOf(options, 'session'),
    account: modelOptionsOf(options, 'account'),
    verification: modelOptionsOf(options, 'verification'),
  }
}

async function opensaasConfigFor(options: BetterAuthOptions): Promise<OpenSaasConfig> {
  return await defineConfig({
    plugins: [authPlugin(authConfigFor(options))],
    db: { provider: 'postgresql' },
    lists: {},
  })
}

function schemaFingerprint(options: BetterAuthOptions): string {
  const tables = getAuthTables(options)
  return JSON.stringify(
    Object.entries(tables)
      .map(([key, table]) => [
        key,
        table.modelName,
        Object.entries(table.fields)
          .map(([field, attributes]) => [
            field,
            attributes.fieldName ?? field,
            attributes.type,
            attributes.required ?? true,
            attributes.unique ?? false,
            attributes.references?.model ?? null,
          ])
          .sort(),
      ])
      .sort(),
  )
}

let database: TestDatabase | undefined
let opensaasConfig: OpenSaasConfig | undefined
let fingerprint: string | undefined

async function standUp(options: BetterAuthOptions): Promise<void> {
  const next = schemaFingerprint(options)
  if (database !== undefined && next === fingerprint) return

  const built = await opensaasConfigFor(options)
  const rebuilt = await createTestDatabase(built)
  await database?.close()
  database = rebuilt
  opensaasConfig = built
  fingerprint = next
}

await testAdapter({
  adapter: async (options) => {
    await standUp(options)
    const current = database
    const built = opensaasConfig
    if (!current || !built) throw new Error('The conformance database was not stood up.')
    const normalized = built._pluginData?.auth as NormalizedAuthConfig
    const context = current.context()
    return opensaasAuthAdapter({
      config: built,
      unsafe: context.unsafe,
      registry: getAuthListRegistry(normalized.models, normalized.betterAuthPlugins),
      transaction: (body) => context.transaction((tx) => body(tx.unsafe)),
    })
  },
  runMigrations: async (options) => {
    await standUp(options)
  },
  customIdGenerator: () => randomUUID(),
  onFinish: async () => {
    await database?.close()
    database = undefined
    fingerprint = undefined
  },
  tests: [
    normalTestSuite({ disableTests: { ...NOT_IMPLEMENTED, ...HARDCODED_NON_UUID_ID } }),
    uuidTestSuite({ disableTests: NOT_IMPLEMENTED }),
    caseInsensitiveTestSuite(),
    transactionsTestSuite(),
    authFlowTestSuite(),
  ],
}).then((suite) => suite.execute())
