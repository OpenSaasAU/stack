import type { GraphQuery, PatternResult, Violation } from '@opensaas/stack-cli/graph'
import { findChain } from './helpers/walk.ts'

export const name = 'client-builtins'
export const description = 'A client module reaches no Node builtin'

export function query(graph: GraphQuery): PatternResult {
  const exemplars: string[] = []
  const violations: Violation[] = []
  for (const node of graph.nodes) {
    if (node.directive !== 'client') continue
    const found = findChain(graph, node.path, (edge) => edge.resolution === 'builtin')
    if (found === null) exemplars.push(node.path)
    else
      violations.push({
        file: node.path,
        chain: found.chain,
        reason: `reaches builtin ${found.edge.specifier}`,
      })
  }
  return { exemplars, violations }
}
