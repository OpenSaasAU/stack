import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseModule, type Directive, type ImportKind } from './parse.js'
import {
  DECLARATION_FILE,
  Resolver,
  SOURCE_EXTENSIONS,
  isRecord,
  type ResolutionKind,
  type WorkspacePackage,
} from './resolve.js'

export const SKIPPED_DIRECTORIES = [
  'node_modules',
  'dist',
  'coverage',
  '.git',
  '.next',
  '.turbo',
  '.vercel',
  '.cache',
  '.parcel-cache',
  '.svelte-kit',
  '.nuxt',
  '.output',
  '.nx',
  '.yarn',
  '.pnpm-store',
  '.opensaas',
]

export interface GraphNode {
  path: string
  package: string | null
  directive: Directive
  exports: string[]
}

export interface GraphEdge {
  from: string
  specifier: string
  kind: ImportKind
  names: string[]
  resolution: ResolutionKind
  to: string | null
  package: string | null
  subpath: string | null
  /**
   * Whether the compiler erases the import, such as `import type`. One statement importing both
   * values and types gives two edges. Not recorded: `import('./x').T` and JSDoc imports.
   */
  typeOnly: boolean
}

/** Every indexed file and every import between them, type-only imports included. */
export interface Graph {
  version: 1
  nodes: GraphNode[]
  edges: GraphEdge[]
}

function byName(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function isNestedCheckout(dir: string): boolean {
  return existsSync(path.join(dir, '.git'))
}

function walk(dir: string, sources: string[], manifests: string[]): void {
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => byName(a.name, b.name))
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (SKIPPED_DIRECTORIES.includes(entry.name) || isNestedCheckout(full)) continue
      walk(full, sources, manifests)
    } else if (entry.isFile()) {
      if (entry.name === 'package.json') manifests.push(full)
      else if (
        SOURCE_EXTENSIONS.includes(path.extname(entry.name)) &&
        !DECLARATION_FILE.test(entry.name)
      ) {
        sources.push(full)
      }
    }
  }
}

function loadPackages(manifests: string[]): WorkspacePackage[] {
  const packages: WorkspacePackage[] = []
  const seen = new Set<string>()
  for (const file of manifests) {
    let manifest: unknown
    try {
      manifest = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      continue
    }
    if (!isRecord(manifest) || typeof manifest.name !== 'string' || seen.has(manifest.name)) {
      continue
    }
    seen.add(manifest.name)
    packages.push({ name: manifest.name, dir: path.dirname(file), manifest })
  }
  return packages
}

function subpathOf(specifier: string, packageName: string | null): string | null {
  if (packageName === null) return null
  const bare = specifier.replace(/^node:/, '')
  return bare.startsWith(`${packageName}/`) ? bare.slice(packageName.length + 1) : null
}

function compareEdges(a: GraphEdge, b: GraphEdge): number {
  return (
    byName(a.from, b.from) ||
    byName(a.specifier, b.specifier) ||
    byName(a.kind, b.kind) ||
    Number(a.typeOnly) - Number(b.typeOnly)
  )
}

/**
 * Index every source file under `repoPath` into a module and import graph.
 * Paths are relative to `repoPath`, and nodes and edges are sorted, so the
 * same tree always gives the same graph.
 */
export function indexRepository(repoPath: string): Graph {
  const root = path.resolve(repoPath)
  const sources: string[] = []
  const manifests: string[] = []
  walk(root, sources, manifests)
  const resolver = new Resolver(root, loadPackages(manifests))
  const nodes: GraphNode[] = []
  const edges: GraphEdge[] = []
  for (const file of sources) {
    const parsed = parseModule(readFileSync(file, 'utf8'), file)
    const from = resolver.relative(file)
    nodes.push({
      path: from,
      package: resolver.packageOf(file),
      directive: parsed.directive,
      exports: parsed.exports,
    })
    for (const found of parsed.imports) {
      const resolved = resolver.resolve(found.specifier, file)
      edges.push({
        from,
        specifier: found.specifier,
        kind: found.kind,
        names: found.names,
        resolution: resolved.resolution,
        to: resolved.to,
        package: resolved.package,
        subpath: subpathOf(found.specifier, resolved.package),
        typeOnly: found.typeOnly,
      })
    }
  }
  nodes.sort((a, b) => byName(a.path, b.path))
  edges.sort(compareEdges)
  return { version: 1, nodes, edges }
}

/** The graph as the JSON `opensaas graph index` writes. */
export function serialiseGraph(graph: Graph): string {
  return JSON.stringify(graph, null, 2) + '\n'
}
