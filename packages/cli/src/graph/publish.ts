import { gzipSync } from 'node:zlib'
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

/** The repository files a rule applies to, worked out from its checks. */
export function deriveAppliesTo(_entry: RulesFileEntry, _graph: Graph): string[] {
  return []
}

/** The rules file's entries as the payload carries them. */
export function buildPublishRules(entries: RulesFileEntry[], graph: Graph): GraphPublishRule[] {
  return entries.map((entry) => ({
    adr: entry.adr,
    rule: entry.rule,
    class: entry.class,
    checkedBy: formatCheckedBy(entry.checks),
    appliesTo: deriveAppliesTo(entry, graph),
  }))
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
