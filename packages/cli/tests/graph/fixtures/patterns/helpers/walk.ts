import { type GraphEdge, type GraphQuery } from '@opensaas/stack-cli/graph'

const FOLLOWED = new Set(['local', 'alias', 'workspace'])

export function findChain(
  graph: GraphQuery,
  start: string,
  isBad: (edge: GraphEdge) => boolean,
): { chain: string[]; edge: GraphEdge } | null {
  const previous = new Map<string, string | null>([[start, null]])
  const queue = [start]
  while (queue.length > 0) {
    const file = queue.shift()
    if (file === undefined) break
    for (const edge of graph.edgesFrom(file)) {
      if (isBad(edge)) {
        const chain: string[] = []
        for (let at: string | null = file; at !== null; at = previous.get(at) ?? null) {
          chain.unshift(at)
        }
        return { chain: [...chain, edge.specifier], edge }
      }
      if (edge.to !== null && FOLLOWED.has(edge.resolution) && !previous.has(edge.to)) {
        previous.set(edge.to, file)
        queue.push(edge.to)
      }
    }
  }
  return null
}
