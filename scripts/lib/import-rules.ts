import type { GraphEdge, GraphQuery, PatternResult, Violation } from '@opensaas/stack-cli/graph'
import { TEST_FILE } from './client-server-graph.mjs'

export interface ImportWalk {
  follow: (edge: GraphEdge) => boolean
  breach: (edge: GraphEdge, from: string) => string | null
  breachFile?: (file: string) => string | null
}

const DECLARATION_FILE = /\.d\.[cm]?ts$/
const SOURCE_FILE = /\.[cm]?[jt]sx?$/

export function isShippedSource(file: string): boolean {
  const base = file.slice(file.lastIndexOf('/') + 1)
  return SOURCE_FILE.test(base) && !DECLARATION_FILE.test(base) && !TEST_FILE.test(base)
}

export function sourcesUnder(graph: GraphQuery, directory: string): string[] {
  return graph.nodes
    .map((node) => node.path)
    .filter((file) => file.startsWith(directory) && isShippedSource(file))
    .sort()
}

export function reachesModule(edge: GraphEdge): boolean {
  return edge.to !== null && edge.resolution !== 'package' && edge.resolution !== 'builtin'
}

export function isPackage(edge: GraphEdge, names: readonly string[]): boolean {
  return edge.package !== null && names.includes(edge.package)
}

export function isUnder(edge: GraphEdge, directories: readonly string[]): boolean {
  const target = edge.to
  return target !== null && directories.some((directory) => target.startsWith(directory))
}

function chainTo(parent: Map<string, string | null>, file: string, last: string[]): string[] {
  const chain = [...last]
  for (let at: string | null = file; at !== null; at = parent.get(at) ?? null) chain.unshift(at)
  return chain
}

export function firstBreach(graph: GraphQuery, root: string, walk: ImportWalk): Violation | null {
  if (graph.node(root) === null) {
    return { file: root, chain: [root], reason: 'is not in the graph: the guarded module moved' }
  }
  const parent = new Map<string, string | null>([[root, null]])
  const queue = [root]
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    const fileReason = walk.breachFile?.(file) ?? null
    if (fileReason !== null) {
      return { file: root, chain: chainTo(parent, file, []), reason: fileReason }
    }
    for (const edge of graph.edgesFrom(file)) {
      const reason = walk.breach(edge, file)
      if (reason !== null) {
        return { file: root, chain: chainTo(parent, file, [edge.specifier]), reason }
      }
      if (edge.to !== null && walk.follow(edge) && !parent.has(edge.to)) {
        parent.set(edge.to, file)
        queue.push(edge.to)
      }
    }
  }
  return null
}

export function checkRoots(
  graph: GraphQuery,
  roots: readonly string[],
  walk: ImportWalk,
): Required<Pick<PatternResult, 'exemplars' | 'violations'>> {
  const exemplars: string[] = []
  const violations: Violation[] = []
  for (const root of roots) {
    const violation = firstBreach(graph, root, walk)
    if (violation) violations.push(violation)
    else exemplars.push(root)
  }
  return { exemplars, violations }
}
