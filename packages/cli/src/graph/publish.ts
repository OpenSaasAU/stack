import path from 'node:path'
import { gzipSync } from 'node:zlib'
import type { AccessReport } from './access-report.js'
import { eslintRuleFiles, matchesAnyGlob, type EslintConfig } from './eslint-config.js'
import type { Graph } from './index-repo.js'
import { edgeHitsGuard, type Guard, type PatternReport, type Violation } from './pattern.js'
import { formatCheckedBy, type RuleClass, type RulesFileEntry } from './rules-file.js'

/** One pattern's results as `opensaas graph publish` sends them. */
export interface GraphPublishPattern {
  name: string
  description: string
  exemplars: string[]
  violations: Violation[]
  guards: Guard[]
}

/** One rule as `opensaas graph publish --rules` sends it: its checks written out and the files it applies to. */
export interface GraphPublishRule {
  adr: string
  rule: string
  class: RuleClass
  checkedBy: string
  appliesTo: string[]
}

/**
 * The JSON body `opensaas graph publish` posts to the results store. `graph.edges` includes
 * type-only imports, marked `typeOnly`. `rules` is present only with `--rules`, and
 * `access` only with `--access`.
 */
export interface GraphPublishPayload {
  repository: string
  commit: string
  patterns: GraphPublishPattern[]
  graph: Graph
  rules?: GraphPublishRule[]
  access?: AccessReport
}

const UNPUBLISHED_RESOLUTIONS: ReadonlySet<string> = new Set(['package', 'builtin'])

/**
 * Build the publish payload from pattern reports and the graph, leaving out each
 * module's local path, every builtin edge, and every package edge that is type-only
 * or reaches no pattern's guard. Other type-only edges are kept, marked `typeOnly`.
 */
export function buildPublishPayload(
  repository: string,
  commit: string,
  reports: PatternReport[],
  graph: Graph,
  rules?: GraphPublishRule[],
  access?: AccessReport,
): GraphPublishPayload {
  const guards = reports.flatMap((report) => report.guards)
  const published = (edge: Graph['edges'][number]) =>
    !UNPUBLISHED_RESOLUTIONS.has(edge.resolution) ||
    (edge.resolution === 'package' &&
      !edge.typeOnly &&
      guards.some((guard) => edgeHitsGuard(edge, guard)))
  const payload: GraphPublishPayload = {
    repository,
    commit,
    patterns: reports.map((report) => ({
      name: report.name,
      description: report.description,
      exemplars: report.exemplars,
      violations: report.violations.map((v) => ({
        file: v.file,
        chain: v.chain,
        reason: v.reason,
      })),
      guards: report.guards,
    })),
    graph: {
      version: 1,
      nodes: graph.nodes,
      edges: graph.edges.filter(published),
    },
  }
  return {
    ...payload,
    ...(rules === undefined ? {} : { rules }),
    ...(access === undefined ? {} : { access }),
  }
}

const APPLIES_TO_LIMIT = 2000

function ancestorDirectories(file: string): string[] {
  const parts = file.split('/')
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'))
}

/**
 * The covered files, sorted, with each directory written as `dir/` when every indexed
 * file under it is covered. The outermost such directory wins.
 */
export function collapseAppliesTo(
  covered: ReadonlySet<string>,
  indexed: readonly string[],
): string[] {
  const totals = new Map<string, number>()
  const hits = new Map<string, number>()
  for (const file of indexed) {
    for (const dir of ancestorDirectories(file)) {
      totals.set(dir, (totals.get(dir) ?? 0) + 1)
      if (covered.has(file)) hits.set(dir, (hits.get(dir) ?? 0) + 1)
    }
  }
  const entries = new Set<string>()
  for (const file of covered) {
    const full = ancestorDirectories(file).find((dir) => hits.get(dir) === totals.get(dir))
    entries.add(full === undefined ? file : `${full}/`)
  }
  return [...entries].sort()
}

const REPOSITORY_RESOLUTIONS: ReadonlySet<string> = new Set(['local', 'alias', 'workspace'])

function isRuntimeRepositoryEdge(edge: Graph['edges'][number]): edge is Graph['edges'][number] & {
  to: string
} {
  return !edge.typeOnly && edge.to !== null && REPOSITORY_RESOLUTIONS.has(edge.resolution)
}

function importedRepositoryFiles(entry: RulesFileEntry, file: string, graph: Graph): string[] {
  if (!graph.nodes.some((node) => node.path === file)) {
    throw new Error(`${entry.adr}: ${file} is not a file in the graph`)
  }
  return graph.edges.flatMap((edge) =>
    edge.from === file && isRuntimeRepositoryEdge(edge) ? [edge.to] : [],
  )
}

function fileStem(file: string): string {
  return path.posix.basename(file).split('.')[0]
}

function isNamedFor(file: string, stem: string): boolean {
  const own = fileStem(file)
  return own === stem || (own === 'index' && path.posix.basename(path.posix.dirname(file)) === stem)
}

function testFolder(file: string): string {
  const folder = path.posix.dirname(file)
  return path.posix.basename(folder) === '__tests__' ? path.posix.dirname(folder) : folder
}

function checkSubjects(testFile: string, imported: string[]): string[] {
  const stem = fileStem(testFile)
  const named = imported.filter((file) => file !== testFile && isNamedFor(file, stem))
  if (named.length > 0) return named
  const folder = testFolder(testFile)
  const local = imported.filter((file) => path.posix.dirname(file) === folder)
  return local.length > 0 ? local : imported
}

/** The number of distinct indexed files that import each file at runtime through a `local`, `alias` or `workspace` edge. */
export function repositoryFanIn(graph: Graph): Map<string, number> {
  const importers = new Map<string, Set<string>>()
  for (const edge of graph.edges) {
    if (!isRuntimeRepositoryEdge(edge)) continue
    const from = importers.get(edge.to) ?? new Set<string>()
    from.add(edge.from)
    importers.set(edge.to, from)
  }
  return new Map([...importers].map(([file, from]) => [file, from.size]))
}

interface RuleScope {
  graph: Graph
  indexed: readonly string[]
  fanIn: ReadonlyMap<string, number>
  hubThreshold: number
  hubs: Map<string, number>
  eslint?: EslintConfig
}

function coveredFiles(entry: RulesFileEntry, scope: RuleScope): Set<string> {
  const { graph, indexed, fanIn, hubThreshold, hubs, eslint } = scope
  const covered = new Set<string>()
  for (const check of entry.checks) {
    if ('file' in check) {
      const imported = checkSubjects(check.file, importedRepositoryFiles(entry, check.file, graph))
      const isHub = (file: string): boolean => (fanIn.get(file) ?? 0) > hubThreshold
      const subjects = imported.filter((file) => !isHub(file))
      if (subjects.length === 0) {
        for (const file of imported) covered.add(file)
        continue
      }
      for (const file of subjects) covered.add(file)
      for (const file of imported.filter(isHub)) hubs.set(file, fanIn.get(file) ?? 0)
      continue
    }
    if (eslint === undefined) {
      throw new Error(`${entry.adr}: an ESLint check needs an ESLint config`)
    }
    const files = eslintRuleFiles(eslint, check.eslint, indexed)
    if (files === null) {
      throw new Error(
        `${entry.adr}: no block in ${eslint.file} enables ESLint rule ${check.eslint}`,
      )
    }
    const applies =
      check.appliesTo === 'exempted'
        ? [...files.exempted].filter((file) => !matchesAnyGlob(file, check.exceptFiles ?? []))
        : files.covered
    for (const file of applies) covered.add(file)
  }
  return covered
}

function limitedAppliesTo(
  entry: RulesFileEntry,
  covered: ReadonlySet<string>,
  indexed: readonly string[],
): string[] {
  const appliesTo = collapseAppliesTo(covered, indexed)
  if (appliesTo.length > APPLIES_TO_LIMIT) {
    throw new Error(
      `${entry.adr} (${entry.rule}): appliesTo has ${appliesTo.length} entries after collapsing, over the limit of ${APPLIES_TO_LIMIT}`,
    )
  }
  return appliesTo
}

/** Whether any entry has an ESLint check, so the ESLint config must be loaded. */
export function needsEslintConfig(entries: readonly RulesFileEntry[]): boolean {
  return entries.some((entry) => entry.checks.some((check) => 'eslint' in check))
}

/** The share of indexed files above which `opensaas graph publish --rules` sends a rule with no files by default. */
export const DEFAULT_REPO_WIDE_THRESHOLD = 0.5

/** The number of importing files above which a file a `{ file }` check imports is a hub, not what the check covers. */
export const DEFAULT_HUB_THRESHOLD = 90

/** A file a `{ file }` check imports but does not cover, because more than the hub threshold of files import it and the check imports some file that is not a hub. */
export interface HubFile {
  file: string
  importers: number
}

/** A rule sent with an empty `appliesTo`, so left out of file lookups, because it applies to more than the repo-wide threshold of the indexed files. */
export interface LeftOutRule {
  adr: string
  rule: string
  covered: number
  indexed: number
}

/** The rules to send and those of them left out of file lookups as repo-wide, each in rules-file order, and the hub files some `{ file }` check left uncovered, sorted by path. */
export interface PublishRules {
  rules: GraphPublishRule[]
  leftOut: LeftOutRule[]
  hubs: HubFile[]
}

/** Thresholds for {@link buildPublishRules}. */
export interface PublishRuleThresholds {
  repoWide?: number
  hub?: number
}

/**
 * The rules file's entries as the payload carries them. `eslint` is needed when any entry
 * has an ESLint check. A rule covering more than `repoWideThreshold` of the indexed files
 * is sent with an empty `appliesTo`, never collapsed or held to the 2000-entry limit. A `{ file }`
 * check's subjects are the files it imports that are named after it (`http.test.ts` names
 * `http.ts` and `http/index.ts`), else the files it imports from its own folder (the parent of a
 * `__tests__` folder), else every file it imports. It covers the subjects that at most `hub`
 * indexed files import, or every subject when each is imported by more. Type-only imports never count.
 */
export function buildPublishRules(
  entries: RulesFileEntry[],
  graph: Graph,
  eslint?: EslintConfig,
  thresholds: PublishRuleThresholds = {},
): PublishRules {
  const repoWideThreshold = thresholds.repoWide ?? DEFAULT_REPO_WIDE_THRESHOLD
  const indexed = graph.nodes.map((node) => node.path)
  const hubs = new Map<string, number>()
  const scope: RuleScope = {
    graph,
    indexed,
    fanIn: repositoryFanIn(graph),
    hubThreshold: thresholds.hub ?? DEFAULT_HUB_THRESHOLD,
    hubs,
    eslint,
  }
  const result: PublishRules = { rules: [], leftOut: [], hubs: [] }
  for (const entry of entries) {
    const covered = coveredFiles(entry, scope)
    const isRepoWide = covered.size / indexed.length > repoWideThreshold
    if (isRepoWide) {
      result.leftOut.push({
        adr: entry.adr,
        rule: entry.rule,
        covered: covered.size,
        indexed: indexed.length,
      })
    }
    result.rules.push({
      adr: entry.adr,
      rule: entry.rule,
      class: entry.class,
      checkedBy: formatCheckedBy(entry.checks),
      appliesTo: isRepoWide ? [] : limitedAppliesTo(entry, covered, indexed),
    })
  }
  result.hubs = [...hubs]
    .map(([file, importers]) => ({ file, importers }))
    .sort((a, b) => a.file.localeCompare(b.file))
  return result
}

/** The payload as `opensaas graph publish` sends it: gzipped JSON. */
export function encodePublishPayload(payload: GraphPublishPayload): Buffer {
  return gzipSync(JSON.stringify(payload))
}

const HEADER_SAFE_TOKEN = /^[\x21-\x7e]+$/
const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/

function errorCode(cause: unknown): string | null {
  if (!(cause instanceof Error) || !('code' in cause)) return null
  const { code } = cause
  return typeof code === 'string' && ERROR_CODE.test(code) ? code : null
}

/** POST the payload gzipped with a bearer token, throwing on a failed request or a non-2xx answer. */
export async function postPublishPayload(
  url: string,
  token: string,
  payload: GraphPublishPayload,
): Promise<void> {
  if (!HEADER_SAFE_TOKEN.test(token)) {
    throw new Error('The publish token contains a character not allowed in an HTTP header')
  }
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-encoding': 'gzip',
        authorization: `Bearer ${token}`,
      },
      body: encodePublishPayload(payload),
    })
  } catch (error) {
    const code = errorCode(error instanceof Error ? error.cause : undefined)
    throw new Error(
      code
        ? `Publish request failed: ${code}`
        : 'Publish request failed: the request could not be sent to the publish URL',
    )
  }
  if (!response.ok) {
    const body = await response.text()
    throw new Error(`Publish failed: ${response.status} ${response.statusText}\n${body}`)
  }
}
