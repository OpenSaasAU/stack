import type { GraphEdge, GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'
import { checkRoots, reachesModule, sourcesUnder } from '../scripts/lib/import-rules.ts'

export const name = 'filter-no-orm'

export const description =
  'ADR-0055: no import chain from a shipped module of packages/core/src/filter/ reaches an @prisma/ package, statically or dynamically.'

function breach(edge: GraphEdge): string | null {
  return edge.package?.startsWith('@prisma/') === true ? `reaches the ORM (${edge.package})` : null
}

export function query(graph: GraphQuery): PatternResult {
  return checkRoots(graph, sourcesUnder(graph, 'packages/core/src/filter/'), {
    follow: reachesModule,
    breach,
  })
}
