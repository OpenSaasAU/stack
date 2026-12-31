import type { GraphEdge, GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'
import { checkRoots, isPackage, isUnder, sourcesUnder } from '../scripts/lib/import-rules.ts'

export const name = 'storage-no-provider-packages'

export const description =
  'docs/topics/files-search-and-field-formats.md: no shipped module of @opensaas/stack-storage imports @opensaas/stack-storage-s3 or @opensaas/stack-storage-vercel, by package name or by relative path, statically or dynamically. A host registers a provider instead.'

const PROVIDERS = ['@opensaas/stack-storage-s3', '@opensaas/stack-storage-vercel']
const PROVIDER_DIRECTORIES = ['packages/storage-s3/', 'packages/storage-vercel/']

function breach(edge: GraphEdge): string | null {
  if (!isPackage(edge, PROVIDERS) && !isUnder(edge, PROVIDER_DIRECTORIES)) return null
  return `imports the storage provider ${edge.package ?? edge.to ?? edge.specifier}`
}

export function query(graph: GraphQuery): PatternResult {
  return {
    ...checkRoots(graph, sourcesUnder(graph, 'packages/storage/src/'), {
      follow: () => false,
      breach,
    }),
    guards: PROVIDERS.map((provider) => ({ package: provider })),
  }
}
