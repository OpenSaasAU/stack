import type { ExtensionDescriptor } from '../config/types.js'

export type PostgresExtension = { name: string; schema?: string }

const POSTGRES_EXTENSION_BY_PACK: ReadonlyMap<string, string> = new Map([
  ['@prisma/orm-extension-pgvector', 'vector'],
  ['@prisma/orm-extension-postgis', 'postgis'],
])

export function postgresExtensionOf({
  from,
  postgresExtension,
}: ExtensionDescriptor): PostgresExtension | undefined {
  const declared = postgresExtension ?? POSTGRES_EXTENSION_BY_PACK.get(from)
  if (declared === undefined) return undefined
  const { name, schema }: PostgresExtension =
    typeof declared === 'string' ? { name: declared } : declared
  return schema === undefined || schema === 'public' ? { name } : { name, schema }
}

export function postgresExtensionsOf(extensions: ExtensionDescriptor[]): PostgresExtension[] {
  return extensions.flatMap((extension) => postgresExtensionOf(extension) ?? [])
}
