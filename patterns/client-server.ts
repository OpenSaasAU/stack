import path from 'node:path'
import type { GraphEdge, GraphQuery, PatternResult, Violation } from '@opensaas/stack-cli/graph'
import {
  APPLICATION_ROOTS,
  ASSET_EXTENSIONS,
  BUILTIN,
  CLIENT_ENTRIES,
  SERVER_ONLY,
  SKIP_DIRECTORIES,
  SOURCE_EXTENSIONS,
  TEST_FILE,
  UNRESOLVED,
  UNWALKED,
  isServerOnlyPackage,
} from '../scripts/lib/client-server-graph.mjs'

export const name = 'client-server'

export const description = `No runtime import chain from a 'use client' module under packages/*/src or ${APPLICATION_ROOTS.join(', ')}/, or from a client entry, reaches a Node builtin, a server-only package, an unresolvable module or an unwalked file type. A 'use server' module ends the walk. Shares its lists with scripts/check-client-server-graph.mjs.`

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const ROOT_SCOPE = new RegExp(
  `^(?:packages/[^/]+/src/|${APPLICATION_ROOTS.map((dir) => `${escape(dir)}/`).join('|')})`,
)

function inSkippedDirectory(file: string): boolean {
  return path.posix
    .dirname(file)
    .split('/')
    .some((segment) => segment.startsWith('.') || SKIP_DIRECTORIES.has(segment))
}

function breach(edge: GraphEdge): string | null {
  if (edge.resolution === 'builtin') return BUILTIN
  if (edge.resolution === 'package') return isServerOnlyPackage(edge.specifier) ? SERVER_ONLY : null
  if (edge.resolution === 'unresolved' || edge.to === null) return UNRESOLVED
  const extension = path.extname(edge.to)
  return SOURCE_EXTENSIONS.includes(extension) || ASSET_EXTENSIONS.has(extension) ? null : UNWALKED
}

function walk(graph: GraphQuery, root: string): Violation | null {
  const parent = new Map<string, string | null>([[root, null]])
  const queue = [root]
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    if (ASSET_EXTENSIONS.has(path.extname(file))) continue
    if (file !== root && graph.node(file)?.directive === 'server') continue
    for (const edge of graph.edgesFrom(file)) {
      const reason = breach(edge)
      if (reason) {
        const chain = [edge.specifier]
        for (let at = parent.has(file) ? file : null; at !== null; at = parent.get(at) ?? null) {
          chain.unshift(at)
        }
        return { file: root, chain, reason: `reaches ${edge.specifier} (${reason})` }
      }
      if (edge.to !== null && !parent.has(edge.to)) {
        parent.set(edge.to, file)
        queue.push(edge.to)
      }
    }
  }
  return null
}

export function roots(graph: GraphQuery): string[] {
  const found = new Set(CLIENT_ENTRIES.filter((entry) => graph.node(entry) !== null))
  for (const node of graph.nodes) {
    if (
      node.directive === 'client' &&
      ROOT_SCOPE.test(node.path) &&
      !inSkippedDirectory(node.path) &&
      !TEST_FILE.test(path.posix.basename(node.path))
    ) {
      found.add(node.path)
    }
  }
  return [...found].sort()
}

export function query(graph: GraphQuery): PatternResult {
  const exemplars: string[] = []
  const violations: Violation[] = []
  for (const root of roots(graph)) {
    const violation = walk(graph, root)
    if (violation) violations.push(violation)
    else exemplars.push(root)
  }
  return { exemplars, violations }
}
