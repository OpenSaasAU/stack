import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { createJiti } from 'jiti'
import { z } from 'zod'
import type { Graph, GraphEdge, GraphNode } from './index-repo.js'
import { isRecord } from './resolve.js'

export interface Violation {
  file: string
  chain: string[]
  reason: string
}

/**
 * A module a pattern guards: one file, every file under a directory ending in `/`,
 * one package, or every package in a scope. With `names`, only imports of those
 * names (or `*`) count.
 */
export type Guard = (
  { file: string } | { under: string } | { package: string } | { packageScope: string }
) & { names?: string[] }

export interface PatternResult {
  exemplars: string[]
  violations: Violation[]
  /** The modules this pattern guards, so a file importing one can be told the pattern applies before it breaks it. */
  guards?: Guard[]
}

export interface Pattern {
  name: string
  description: string
  query: (graph: GraphQuery) => PatternResult
}

export interface LoadedPattern extends Pattern {
  source: string
}

export interface PatternReport {
  name: string
  description: string
  source: string
  exemplars: string[]
  violations: Violation[]
  guards: Guard[]
}

export interface LoadedPatterns {
  patterns: LoadedPattern[]
  skipped: string[]
}

/**
 * The read-only view of a graph a pattern's `query` receives: a frozen copy, so
 * no pattern can change what another one sees. `edges` and `edgesFrom` hold the
 * imports that exist at runtime; `allEdges` and `allEdgesFrom` add type-only ones.
 */
export class GraphQuery {
  readonly nodes: readonly GraphNode[]
  readonly edges: readonly GraphEdge[]
  readonly allEdges: readonly GraphEdge[]
  private readonly nodeByPath: ReadonlyMap<string, GraphNode>
  private readonly edgesByFile: ReadonlyMap<string, readonly GraphEdge[]>
  private readonly allEdgesByFile: ReadonlyMap<string, readonly GraphEdge[]>

  constructor(graph: Graph) {
    const nodes = graph.nodes.map((node) => frozen({ ...node, exports: frozen([...node.exports]) }))
    const allEdges = graph.edges.map((edge) => frozen({ ...edge, names: frozen([...edge.names]) }))
    const edges = allEdges.filter((edge) => !edge.typeOnly)
    this.nodes = frozen(nodes)
    this.edges = frozen(edges)
    this.allEdges = frozen(allEdges)
    this.nodeByPath = new Map(nodes.map((n) => [n.path, n]))
    this.edgesByFile = groupedByFile(edges)
    this.allEdgesByFile = groupedByFile(allEdges)
    Object.freeze(this)
  }

  node(file: string): GraphNode | null {
    return this.nodeByPath.get(file) ?? null
  }

  edgesFrom(file: string): readonly GraphEdge[] {
    return this.edgesByFile.get(file) ?? NO_EDGES
  }

  allEdgesFrom(file: string): readonly GraphEdge[] {
    return this.allEdgesByFile.get(file) ?? NO_EDGES
  }
}

function groupedByFile(edges: readonly GraphEdge[]): ReadonlyMap<string, readonly GraphEdge[]> {
  const byFile = new Map<string, GraphEdge[]>()
  for (const edge of edges) {
    const list = byFile.get(edge.from)
    if (list) list.push(edge)
    else byFile.set(edge.from, [edge])
  }
  for (const list of byFile.values()) Object.freeze(list)
  return byFile
}

function frozen<T extends object>(value: T): T {
  Object.freeze(value)
  return value
}

const NO_EDGES: readonly GraphEdge[] = frozen([])

const nodeSchema = z.object({
  path: z.string(),
  package: z.string().nullable(),
  directive: z.enum(['client', 'server']).nullable(),
  exports: z.array(z.string()),
})

const edgeSchema = z.object({
  from: z.string(),
  specifier: z.string(),
  kind: z.enum(['static', 'dynamic', 'require', 're-export', 'import-equals']),
  names: z.array(z.string()),
  resolution: z.enum(['local', 'alias', 'workspace', 'builtin', 'package', 'unresolved']),
  to: z.string().nullable(),
  package: z.string().nullable(),
  subpath: z.string().nullable().default(null),
  typeOnly: z.boolean().default(false),
})

const graphSchema = z.object({
  version: z.literal(1),
  nodes: z.array(nodeSchema),
  edges: z.array(edgeSchema),
})

const names = { names: z.array(z.string()).optional() }

const guardSchema = z.union([
  z.strictObject({ file: z.string().min(1), ...names }),
  z.strictObject({ under: z.string().min(1), ...names }),
  z.strictObject({ package: z.string().min(1), ...names }),
  z.strictObject({ packageScope: z.string().min(1), ...names }),
])

const resultSchema = z.object({
  exemplars: z.array(z.string()),
  violations: z.array(
    z.object({ file: z.string(), chain: z.array(z.string()), reason: z.string() }),
  ),
  guards: z.array(guardSchema).default([]),
})

function guardKey(guard: Guard): string {
  const names = guard.names === undefined ? [] : [...new Set(guard.names)].sort()
  const { names: _names, ...module } = guard
  return JSON.stringify([Object.entries(module)[0], names])
}

function sortedGuards(guards: Guard[]): Guard[] {
  const unique = new Map<string, Guard>()
  for (const guard of guards) {
    const key = guardKey(guard)
    if (unique.has(key)) continue
    unique.set(
      key,
      guard.names === undefined ? guard : { ...guard, names: [...new Set(guard.names)].sort() },
    )
  }
  return [...unique.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, g]) => g)
}

/** Whether an import edge reaches a module the guard names, and one of its names when it lists any. */
export function edgeHitsGuard(edge: GraphEdge, guard: Guard): boolean {
  const reached =
    'file' in guard
      ? edge.to === guard.file
      : 'under' in guard
        ? edge.to?.startsWith(guard.under) === true
        : 'package' in guard
          ? edge.package === guard.package
          : edge.package?.startsWith(`${guard.packageScope}/`) === true
  if (!reached || guard.names === undefined) return reached
  return edge.names.some((name) => name === '*' || guard.names?.includes(name) === true)
}

/** Read a graph file written by `opensaas graph index`, refusing anything else. */
export function readGraph(file: string): Graph {
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    throw new Error(`Not a version 1 graph file: ${file}`)
  }
  const result = graphSchema.safeParse(parsed)
  if (!result.success) throw new Error(`Not a version 1 graph file: ${file}`)
  return result.data
}

const PATTERN_FILE = /\.[cm]?[jt]s$/
const DECLARATION_FILE = /\.d\.[cm]?ts$/

function patternFiles(target: string): string[] {
  if (statSync(target).isFile()) return [path.resolve(target)]
  const found: string[] = []
  const entries = readdirSync(target, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  )
  for (const entry of entries) {
    const full = path.join(target, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      found.push(...patternFiles(full))
    } else if (
      entry.isFile() &&
      PATTERN_FILE.test(entry.name) &&
      !DECLARATION_FILE.test(entry.name)
    ) {
      found.push(path.resolve(full))
    }
  }
  return found
}

function asPattern(module: unknown, source: string): LoadedPattern | null {
  if (!isRecord(module)) return null
  const { name, description, query } = module
  if (typeof name !== 'string' || name === '' || typeof query !== 'function') return null
  return {
    name,
    description: typeof description === 'string' ? description : '',
    source,
    query: (graph) => {
      let output: unknown
      try {
        output = query(graph)
      } catch (error) {
        throw new Error(`${source}: ${error instanceof Error ? error.message : String(error)}`, {
          cause: error,
        })
      }
      const result = resultSchema.safeParse(output)
      if (!result.success) {
        throw new Error(`${source}: query did not return { exemplars, violations, guards? }`)
      }
      return result.data
    },
  }
}

/**
 * Load every pattern module under `target`, a file or a directory. A module
 * that does not export both `name` and `query` is a helper and is skipped.
 */
export async function loadPatterns(target: string): Promise<LoadedPatterns> {
  const patterns: LoadedPattern[] = []
  const skipped: string[] = []
  for (const file of patternFiles(target)) {
    const jiti = createJiti(file, { moduleCache: false, fsCache: false })
    const module = await jiti.import<unknown>(file)
    const pattern = asPattern(module, file)
    if (pattern) patterns.push(pattern)
    else skipped.push(file)
  }
  return { patterns, skipped }
}

/**
 * Run each pattern over one frozen view of the graph, sorting exemplars and
 * violations by file.
 */
export function runPatterns(graph: Graph, patterns: LoadedPattern[]): PatternReport[] {
  const query = new GraphQuery(graph)
  return patterns.map((pattern) => {
    const result = pattern.query(query)
    return {
      name: pattern.name,
      description: pattern.description,
      source: pattern.source,
      exemplars: [...result.exemplars].sort(),
      violations: [...result.violations].sort((a, b) =>
        a.file < b.file ? -1 : a.file > b.file ? 1 : 0,
      ),
      guards: sortedGuards(result.guards ?? []),
    }
  })
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

/**
 * The text `opensaas graph run` prints for a set of reports. Each violation is
 * one line starting `VIOLATION [<pattern>] <file>: <reason>` at column 0, so
 * `grep '^VIOLATION'` finds every one; its chain follows as `  -> <step>` lines.
 */
export function formatReports(reports: PatternReport[]): string {
  const lines: string[] = []
  for (const report of reports) {
    lines.push(
      `${report.name}: ${plural(report.exemplars.length, 'exemplar')}, ${plural(report.violations.length, 'violation')}`,
    )
    if (report.description) lines.push(`  ${report.description}`)
    for (const v of report.violations) {
      lines.push(`VIOLATION [${report.name}] ${v.file}: ${v.reason}`)
      for (const step of v.chain.slice(1)) lines.push(`  -> ${step}`)
    }
  }
  return lines.join('\n') + '\n'
}
