import type { GraphEdge, GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'
import { firstBreach, isPackage, reachesModule, sourcesUnder } from '../scripts/lib/import-rules.ts'

export const name = 'core-no-static-pglite'

export const description =
  'docs/topics/dev-database-and-dev-loop.md: no shipped module of @opensaas/stack-core imports PGlite or its socket or pgvector packages except through import(), and no static import chain from the testing entry point reaches PGlite, pg or the dev-database module. Exemplars are the modules that load them through import().'

const PGLITE = [
  '@electric-sql/pglite',
  '@electric-sql/pglite-socket',
  '@electric-sql/pglite-pgvector',
]
const TESTING_ENTRY = 'packages/core/src/testing/index.ts'
const DEV_DATABASE = 'packages/core/src/db/dev-database.ts'

function isLazyOnly(edge: GraphEdge, includePg: boolean): boolean {
  return (
    isPackage(edge, PGLITE) ||
    (includePg && isPackage(edge, ['pg'])) ||
    (includePg && edge.to === DEV_DATABASE)
  )
}

function eager(includePg: boolean) {
  return (edge: GraphEdge): string | null =>
    edge.kind !== 'dynamic' && isLazyOnly(edge, includePg)
      ? `reaches ${edge.to ?? edge.package ?? edge.specifier} with a ${edge.kind} import, not import()`
      : null
}

export function query(graph: GraphQuery): PatternResult {
  const violations: PatternResult['violations'] = []
  const exemplars: string[] = []
  for (const file of sourcesUnder(graph, 'packages/core/src/')) {
    const edges = graph.edgesFrom(file).filter((edge) => isLazyOnly(edge, false))
    const found = edges.find((edge) => edge.kind !== 'dynamic')
    if (found) {
      violations.push({
        file,
        chain: [file, found.specifier],
        reason: `imports ${found.package} with a ${found.kind} import, not import()`,
      })
    } else if (edges.length > 0) {
      exemplars.push(file)
    }
  }
  const fromEntry = firstBreach(graph, TESTING_ENTRY, {
    follow: (edge) => edge.kind !== 'dynamic' && reachesModule(edge),
    breach: eager(true),
  })
  if (fromEntry) violations.push(fromEntry)
  else exemplars.push(TESTING_ENTRY)
  return {
    exemplars,
    violations,
    guards: PGLITE.map((pkg) => ({ package: pkg })),
  }
}
