import type { StorageProvider, BaseStorageConfig, LocalStorageConfig } from '../config/types.js'
import { LocalStorageProvider } from '../providers/local.js'

/**
 * A factory that constructs a {@link StorageProvider} from its provider config.
 *
 * The factory is generic over the concrete config shape so a provider package
 * can register with full type safety (e.g. `S3StorageConfig`), while the
 * registry stores factories against the {@link BaseStorageConfig} contract that
 * every provider config satisfies.
 *
 * @typeParam TConfig - The provider-specific config type (must extend
 * {@link BaseStorageConfig}).
 */
export type StorageProviderFactory<TConfig extends BaseStorageConfig = BaseStorageConfig> = (
  config: TConfig,
) => StorageProvider

type RegisteredFactory = {
  create(config: BaseStorageConfig): StorageProvider
}['create']

const registry = new Map<string, RegisteredFactory>()

/**
 * Registers a storage provider factory for a given provider `type`.
 *
 * The host application calls this to opt in to a provider it uses — either one
 * of the optional provider packages (`@opensaas/stack-storage-s3`,
 * `@opensaas/stack-storage-vercel`) or a custom provider. Once registered,
 * {@link createStorageProvider} can construct that provider when a field is
 * bound to it.
 *
 * Registering an already-registered `type` overwrites the previous factory,
 * allowing a host to replace a built-in (e.g. swap the default `'local'`
 * provider) if needed.
 *
 * @typeParam TConfig - The provider-specific config type.
 * @param type - The provider `type` discriminator used in storage config
 * (e.g. `'s3'`, `'vercel-blob'`, `'cloudflare-r2'`).
 * @param factory - A function that builds the provider from its config.
 *
 * @example
 * ```typescript
 * import { registerStorageProvider } from '@opensaas/stack-storage/runtime'
 * import { S3StorageProvider, type S3StorageConfig } from '@opensaas/stack-storage-s3'
 *
 * registerStorageProvider<S3StorageConfig>('s3', (config) => new S3StorageProvider(config))
 * ```
 */
export function registerStorageProvider<TConfig extends BaseStorageConfig>(
  type: string,
  factory: StorageProviderFactory<TConfig>,
): void {
  registry.set(type, factory)
}

/**
 * Returns the factory registered for a provider `type`, or `undefined` when no
 * provider has been registered under that `type`.
 */
export function getStorageProviderFactory(type: string): StorageProviderFactory | undefined {
  return registry.get(type)
}

/**
 * Returns `true` when a provider factory is registered for the given `type`.
 */
export function hasStorageProvider(type: string): boolean {
  return registry.has(type)
}

/**
 * Resets the registry to only the built-in defaults.
 *
 * Primarily useful in tests to guarantee isolation between cases that register
 * custom providers.
 */
export function resetStorageProviderRegistry(): void {
  registry.clear()
  registerBuiltinProviders()
}

function registerBuiltinProviders(): void {
  registerStorageProvider<LocalStorageConfig>('local', (config) => new LocalStorageProvider(config))
}

registerBuiltinProviders()
