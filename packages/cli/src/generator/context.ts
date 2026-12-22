import type { ContractData, OpenSaasConfig } from '@opensaas/stack-core'
import * as fs from 'fs'
import * as path from 'path'
import { withTsExtension } from './extension.js'
import { quote } from './source-text.js'
import { contractTypesImport, DEFAULT_CONTRACT_JSON_IMPORT } from './output-paths.js'

/**
 * The relative specifiers the generated context embeds, resolved by
 * {@link resolveOutputPaths} so the bundle and the Contract module can each be
 * relocated.
 */
export interface ContextReferences {
  /** Specifier for `opensaas.config`, relative to the bundle directory. */
  configImport: string
  /** Specifier for the emitted `contract.json`, relative to the bundle directory. */
  contractJsonImport: string
}

const DEFAULT_REFERENCES: ContextReferences = {
  configImport: '../opensaas.config',
  contractJsonImport: DEFAULT_CONTRACT_JSON_IMPORT,
}

/** What the generated context wires in from the host framework. */
export interface ContextFramework {
  /**
   * Inject Next.js's own `unstable_rethrow` as `isFrameworkControlFlow`,
   * OR'ed with the config's (ADR-0084). Set when the project depends on
   * `next`; see {@link projectDependsOnNext}.
   */
  next: boolean
}

/**
 * Whether the project at `projectDir` declares `next` in its `package.json`
 * dependencies, devDependencies or peerDependencies. A missing or unreadable
 * manifest is not a Next project.
 */
export function projectDependsOnNext(projectDir: string): boolean {
  let manifest: unknown
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf-8'))
  } catch {
    return false
  }
  if (typeof manifest !== 'object' || manifest === null) return false
  return (['dependencies', 'devDependencies', 'peerDependencies'] as const).some((key) => {
    const declared: unknown = key in manifest ? Reflect.get(manifest, key) : undefined
    return typeof declared === 'object' && declared !== null && 'next' in declared
  })
}

const NEXT_CONTROL_FLOW_LOADER = `
async function loadNextControlFlow(): Promise<((thrown: unknown) => boolean) | undefined> {
  try {
    const { unstable_rethrow } = await import('next/navigation')
    return controlFlowFromRethrow(unstable_rethrow)
  } catch {
    return undefined
  }
}
`

function resolvedConfigSource(framework: ContextFramework): string {
  if (!framework.next) {
    return `    resolvedConfig = {
      ...(await configPromise),
      _tables: { dependencies: dependencyTable, constraints: constraintMap },
    }`
  }
  return `    const appConfig = await configPromise
    const isNextControlFlow = await loadNextControlFlow()
    resolvedConfig = {
      ...appConfig,
      ...(isNextControlFlow === undefined
        ? {}
        : {
            isFrameworkControlFlow: eitherControlFlow(isNextControlFlow, appConfig.isFrameworkControlFlow),
          }),
      _tables: { dependencies: dependencyTable, constraints: constraintMap },
    }`
}

function storageUtilities(config: OpenSaasConfig): string {
  const hasStorage = !!config.storage && Object.keys(config.storage).length > 0
  if (!hasStorage) {
    return `
const storage = {
  uploadFile: async () => {
    throw new Error('Storage is not configured. Add storage providers to your opensaas.config.ts')
  },
  uploadImage: async () => {
    throw new Error('Storage is not configured. Add storage providers to your opensaas.config.ts')
  },
  deleteFile: async () => {
    throw new Error('Storage is not configured. Add storage providers to your opensaas.config.ts')
  },
  deleteImage: async () => {
    throw new Error('Storage is not configured. Add storage providers to your opensaas.config.ts')
  },
}
`
  }

  return `
let storageRuntime: typeof import('@opensaas/stack-storage/runtime') | null = null

async function getStorageRuntime() {
  if (!storageRuntime) {
    try {
      storageRuntime = await import('@opensaas/stack-storage/runtime')
    } catch (error) {
      throw new Error(
        'Failed to load @opensaas/stack-storage/runtime. Make sure @opensaas/stack-storage is installed.'
      )
    }
  }
  return storageRuntime
}

const storage = {
  uploadFile: async (providerName: string, file: File, buffer: Buffer, options?: unknown) => {
    const config = await getConfig()
    const runtime = await getStorageRuntime()
    return runtime.uploadFile(config, providerName, { file, buffer }, options as any)
  },

  uploadImage: async (providerName: string, file: File, buffer: Buffer, options?: unknown) => {
    const config = await getConfig()
    const runtime = await getStorageRuntime()
    return runtime.uploadImage(config, providerName, { file, buffer }, options as any)
  },

  deleteFile: async (providerName: string, filename: string) => {
    const config = await getConfig()
    const runtime = await getStorageRuntime()
    return runtime.deleteFile(config, providerName, filename)
  },

  deleteImage: async (metadata: unknown) => {
    const config = await getConfig()
    const runtime = await getStorageRuntime()
    return runtime.deleteImage(config, metadata as any)
  },
}
`
}

/**
 * Render `<opensaasDir>/context.ts` — the generated context factory.
 *
 * The client is constructed from the committed `contract.json`, so the runtime
 * executes the same bytes the emitted artifacts were signed over (PRD user
 * story 6), with the stack-owned tripwire in `middleware` and each declared
 * pack's runtime façade in `extensions`. Its connection is
 * `resolveRuntimeConnection`'s: `db.client.pg` when the config supplies a pool
 * factory, otherwise the stack's URL lookup, whose provenance decides the
 * Dev database's single-connection binding (ADR-0049, ADR-0063).
 *
 * The resolved config carries the emitted dependency-set table and
 * unique-constraint map from `tables.ts` on `_tables`, which is how the
 * engine reaches them (ADR-0051, ADR-0042).
 *
 * Known limits:
 * - `Context` is still the bundle's own type; #1136 rewrites `types.ts` to
 *   instantiate core's contract-keyed generics, and the client's own typed
 *   surface is spec 2's.
 * - Pool lifecycle beyond the module-level singleton — `close()`, the dev
 *   loop's ephemeral database, the pooled/direct split — is still unowned. The
 *   pool `resolveRuntimeConnection` builds for that database is bound as `pg`,
 *   which rc.8 gives no `ownedDispose`, so nothing ends it; it carries a
 *   connection timeout instead of relying on one.
 */
export function generateContext(
  config: OpenSaasConfig,
  data: ContractData,
  references: Partial<ContextReferences> = {},
  framework: ContextFramework = { next: false },
): string {
  const { configImport, contractJsonImport } = { ...DEFAULT_REFERENCES, ...references }
  const configImportPath = withTsExtension(configImport)
  const contractTypesPath = contractTypesImport(contractJsonImport)

  const runtimeExtensionImports = data.extensions
    .map(
      (extension) => `import ${extension.name}Runtime from ${quote(`${extension.from}/runtime`)}`,
    )
    .join('\n')
  const runtimeExtensions = data.extensions
    .map((extension) => `${extension.name}Runtime`)
    .join(', ')

  return `/**
 * Auto-generated context factory
 *
 * DO NOT EDIT - This file is automatically generated by 'pnpm generate'
 */

import { getContext as getOpensaasContext, requireOrmHandle } from '@opensaas/stack-core'
import { resolveRuntimeConnection } from '@opensaas/stack-core/db-client'
import { originTripwire } from '@opensaas/stack-core/origin'
import { assertNoHeldChange, ${framework.next ? 'controlFlowFromRethrow, eitherControlFlow, ' : ''}processGlobal, processLifetimeContext } from '@opensaas/stack-core/internal'
import type { Session as OpensaasSession, OpenSaasConfig } from '@opensaas/stack-core'
import postgres from '@prisma/orm-postgres/runtime'
import { contractFromJson } from '@prisma/orm-postgres/static'
${runtimeExtensionImports}${runtimeExtensionImports ? '\n' : ''}import type { Contract } from ${quote(contractTypesPath)}
import contractJson from ${quote(contractJsonImport)} with { type: 'json' }
import type { Context } from './types.ts'
import { constraintMap, dependencyTable } from './tables.ts'
import configOrPromise from ${quote(configImportPath)}

const configPromise = Promise.resolve(configOrPromise)
let resolvedConfig: OpenSaasConfig | null = null
${framework.next ? NEXT_CONTROL_FLOW_LOADER : ''}
function createClient(config: OpenSaasConfig) {
  return postgres({
    contract: contractFromJson<Contract>(contractJson),
    extensions: [${runtimeExtensions}],
    middleware: [originTripwire],
    ...resolveRuntimeConnection(config.db.client),
  })
}

type RuntimeClient = ReturnType<typeof createClient>

interface PublishedClient {
  hash: string
  client: RuntimeClient
}

function isPublishedClient(value: unknown): value is PublishedClient {
  return (
    typeof value === 'object' &&
    value !== null &&
    'hash' in value &&
    typeof value.hash === 'string' &&
    'client' in value &&
    typeof value.client === 'object' &&
    value.client !== null &&
    'orm' in value.client &&
    'sql' in value.client &&
    'raw' in value.client &&
    'transaction' in value.client
  )
}

const contractHash: string = JSON.stringify([
  contractJson.storage.storageHash,
  contractJson.roots,
  contractJson.domain,
])

let clientPromise: Promise<RuntimeClient> | null = null

function getClient() {
  if (clientPromise) return clientPromise
  const attempt = (async () => {
    const config = await getConfig()
    const published = processGlobal('client', isPublishedClient, () => ({
      hash: contractHash,
      client: createClient(config),
    }))
    if (published.hash === contractHash) return published.client
    const stale = published.client
    const replacement = createClient(config)
    published.client = replacement
    published.hash = contractHash
    void Promise.resolve(stale.close()).catch(() => {})
    return replacement
  })().catch((error: unknown) => {
    if (clientPromise === attempt) clientPromise = null
    throw error
  })
  clientPromise = attempt
  return attempt
}

async function getConfig() {
  if (!resolvedConfig) {
${resolvedConfigSource(framework)}
  }
  return resolvedConfig
}

function ormHandleFor(config: OpenSaasConfig, client: ReturnType<typeof createClient>) {
  return requireOrmHandle(config, client.orm)
}
${storageUtilities(config)}
/**
 * Get OpenSaas context with optional session
 *
 * @param session - Optional session object (structure defined by your application)
 *
 * @example
 * \`\`\`typescript
 * // Anonymous access
 * const context = await getContext()
 * const posts = await context.db.Post.all()
 *
 * // Authenticated access
 * const context = await getContext({ userId: 'user-123' })
 * const myPosts = await context.db.Post.all()
 * \`\`\`
 */
export async function getContext<TSession extends OpensaasSession = OpensaasSession>(session?: TSession): Promise<Context<TSession>> {
  assertNoHeldChange()
  const config = await getConfig()
  const db = await getClient()
  return getOpensaasContext(config, ormHandleFor(config, db), session ?? null, storage, false, undefined, undefined, db) as unknown as Context<TSession>
}

async function buildRawContext(): Promise<Context> {
  assertNoHeldChange()
  const config = await getConfig()
  const db = await getClient()
  return processLifetimeContext(getOpensaasContext(config, ormHandleFor(config, db), null, storage, false, undefined, undefined, db)) as unknown as Context
}

let rawContextPromise: Promise<Context> | null = null

function getRawContext(): Promise<Context> {
  if (rawContextPromise) return rawContextPromise
  const attempt = buildRawContext().catch((error: unknown) => {
    if (rawContextPromise === attempt) rawContextPromise = null
    throw error
  })
  rawContextPromise = attempt
  return attempt
}

/**
 * Raw context for module-init-time consumers that can't \`await\` directly
 * (e.g., Better-auth setup). Pass this value itself to helpers like
 * \`createAuth\` that defer real construction behind a lazy Proxy until it
 * resolves - do not await it at module scope.
 */
export const rawOpensaasContext: Promise<Context> = {
  then: (
    onFulfilled?: ((value: Context) => Context | PromiseLike<Context>) | null,
    onRejected?: ((reason: unknown) => Context | PromiseLike<Context>) | null,
  ): Promise<Context> => getRawContext().then(onFulfilled, onRejected),
  catch: (
    onRejected?: ((reason: unknown) => Context | PromiseLike<Context>) | null,
  ): Promise<Context> => getRawContext().catch(onRejected),
  finally: (onFinally?: (() => void) | null): Promise<Context> => getRawContext().finally(onFinally),
} as unknown as Promise<Context>

/**
 * The resolved config, for admin pages and server actions.
 */
export const config = getConfig()
`
}

export function writeContext(
  config: OpenSaasConfig,
  data: ContractData,
  outputPath: string,
  references?: Partial<ContextReferences>,
  framework?: ContextFramework,
): void {
  const content = generateContext(config, data, references, framework)

  const dir = path.dirname(outputPath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }

  fs.writeFileSync(outputPath, content, 'utf-8')
}
