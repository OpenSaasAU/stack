import { gzipSync } from 'node:zlib'
import { eslintRuleFiles, type EslintConfig } from './eslint-config.js'
import type { Graph } from './index-repo.js'
import type { PatternReport, Violation } from './pattern.js'
import { formatCheckedBy, type RuleClass, type RulesFileEntry } from './rules-file.js'

/** One pattern's results as `opensaas graph publish` sends them. */
export interface GraphPublishPattern {
  name: string
  description: string
  exemplars: string[]
  violations: Violation[]
}

/** One rule as `opensaas graph publish --rules` sends it: its checks written out and the files it applies to. */
export interface GraphPublishRule {
  adr: string
  rule: string
  class: RuleClass
  checkedBy: string
  appliesTo: string[]
}

/** The JSON body `opensaas graph publish` posts to the results store. `rules` is present only with `--rules`. */
export interface GraphPublishPayload {
  repository: string
  commit: string
  patterns: GraphPublishPattern[]
  graph: Graph
  rules?: GraphPublishRule[]
}

const UNPUBLISHED_RESOLUTIONS: ReadonlySet<string> = new Set(['package', 'builtin'])

/**
 * Build the publish payload from pattern reports and the graph, leaving out each
 * module's local path and every edge that resolves to a package or a builtin.
 */
export function buildPublishPayload(
  repository: string,
  commit: string,
  reports: PatternReport[],
  graph: Graph,
  rules?: GraphPublishRule[],
): GraphPublishPayload {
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
    })),
    graph: {
      version: 1,
      nodes: graph.nodes,
      edges: graph.edges.filter((edge) => !UNPUBLISHED_RESOLUTIONS.has(edge.resolution)),
    },
  }
  return rules === undefined ? payload : { ...payload, rules }
}

const APPLIES_TO_LIMIT = 500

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

function importedRepositoryFiles(entry: RulesFileEntry, file: string, graph: Graph): string[] {
  if (!graph.nodes.some((node) => node.path === file)) {
    throw new Error(`${entry.adr}: ${file} is not a file in the graph`)
  }
  return graph.edges.flatMap((edge) =>
    edge.from === file && edge.to !== null && REPOSITORY_RESOLUTIONS.has(edge.resolution)
      ? [edge.to]
      : [],
  )
}

function coveredFiles(
  entry: RulesFileEntry,
  graph: Graph,
  indexed: readonly string[],
  eslint?: EslintConfig,
): Set<string> {
  const covered = new Set<string>()
  for (const check of entry.checks) {
    if ('file' in check) {
      for (const file of importedRepositoryFiles(entry, check.file, graph)) covered.add(file)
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
    for (const file of files) covered.add(file)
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

/**
 * The repository files a rule applies to, worked out from its checks and collapsed.
 * Throws naming the rule when an ESLint check's id is enabled by no config block, when
 * a file check names a path that is not in the graph, or when more than 500 entries
 * remain after collapsing.
 */
export function deriveAppliesTo(
  entry: RulesFileEntry,
  graph: Graph,
  eslint?: EslintConfig,
): string[] {
  const indexed = graph.nodes.map((node) => node.path)
  return limitedAppliesTo(entry, coveredFiles(entry, graph, indexed, eslint), indexed)
}

/** Whether any entry has an ESLint check, so the ESLint config must be loaded. */
export function needsEslintConfig(entries: readonly RulesFileEntry[]): boolean {
  return entries.some((entry) => entry.checks.some((check) => 'eslint' in check))
}

/** The share of indexed files above which `opensaas graph publish --rules` leaves a rule out by default. */
export const DEFAULT_REPO_WIDE_THRESHOLD = 0.5

/** A rule left out of the payload because it applies to more than the repo-wide threshold of the indexed files. */
export interface LeftOutRule {
  adr: string
  rule: string
  covered: number
  indexed: number
}

/** The rules to send, and the rules left out as repo-wide, each in rules-file order. */
export interface PublishRules {
  rules: GraphPublishRule[]
  leftOut: LeftOutRule[]
}

/**
 * The rules file's entries as the payload carries them. `eslint` is needed when any entry
 * has an ESLint check. A rule covering more than `repoWideThreshold` of the indexed files
 * is left out before its `appliesTo` is collapsed or held to the 500-entry limit.
 */
export function buildPublishRules(
  entries: RulesFileEntry[],
  graph: Graph,
  eslint?: EslintConfig,
  repoWideThreshold: number = DEFAULT_REPO_WIDE_THRESHOLD,
): PublishRules {
  const indexed = graph.nodes.map((node) => node.path)
  const result: PublishRules = { rules: [], leftOut: [] }
  for (const entry of entries) {
    const covered = coveredFiles(entry, graph, indexed, eslint)
    if (covered.size / indexed.length > repoWideThreshold) {
      result.leftOut.push({
        adr: entry.adr,
        rule: entry.rule,
        covered: covered.size,
        indexed: indexed.length,
      })
      continue
    }
    result.rules.push({
      adr: entry.adr,
      rule: entry.rule,
      class: entry.class,
      checkedBy: formatCheckedBy(entry.checks),
      appliesTo: limitedAppliesTo(entry, covered, indexed),
    })
  }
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
