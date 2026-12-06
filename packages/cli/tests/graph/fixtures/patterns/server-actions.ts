import type { GraphQuery, PatternResult } from '@opensaas/stack-cli/graph'

export const name = 'server-actions'
export const description = 'Every server action module lives under lib/'

export function query(graph: GraphQuery): PatternResult {
  const actions = graph.nodes.filter((node) => node.directive === 'server')
  return {
    exemplars: actions.filter((node) => node.path.includes('/lib/')).map((node) => node.path),
    violations: actions
      .filter((node) => !node.path.includes('/lib/'))
      .map((node) => ({ file: node.path, chain: [node.path], reason: 'outside lib/' })),
  }
}
