import type { GraphEdge, GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'
import { isPackage, sourcesUnder } from '../scripts/lib/import-rules.ts'

export const name = 'rag-no-static-openai'

export const description =
  'docs/topics/files-search-and-field-formats.md: openai is an optional peer of @opensaas/stack-rag, so a shipped rag module reaches it only through a dynamic import(). Exemplars are the modules that load it that way.'

function isOpenai(edge: GraphEdge): boolean {
  return isPackage(edge, ['openai'])
}

export function query(graph: GraphQuery): PatternResult {
  const exemplars: string[] = []
  const violations: PatternResult['violations'] = []
  for (const file of sourcesUnder(graph, 'packages/rag/src/')) {
    const edges = graph.edgesFrom(file).filter(isOpenai)
    const eager = edges.find((edge) => edge.kind !== 'dynamic')
    if (eager) {
      violations.push({
        file,
        chain: [file, eager.specifier],
        reason: `imports openai with a ${eager.kind} import, not import()`,
      })
    } else if (edges.length > 0) {
      exemplars.push(file)
    }
  }
  return { exemplars, violations, guards: [{ package: 'openai' }] }
}
