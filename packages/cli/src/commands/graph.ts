import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { Command } from 'commander'
import { indexRepository, serialiseGraph } from '../graph/index-repo.js'
import {
  formatReports,
  loadPatterns,
  readGraph,
  runPatterns,
  type LoadedPattern,
  type PatternReport,
} from '../graph/pattern.js'
import type { Graph } from '../graph/index-repo.js'
import { loadEslintConfig } from '../graph/eslint-config.js'
import {
  DEFAULT_HUB_THRESHOLD,
  DEFAULT_REPO_WIDE_THRESHOLD,
  buildPublishPayload,
  buildPublishRules,
  needsEslintConfig,
  postPublishPayload,
} from '../graph/publish.js'
import { readRulesFile } from '../graph/rules-file.js'
import {
  countTotals,
  parseRuleCoverage,
  renderRulesFile,
  rewriteTotals,
  sameTotals,
} from '../graph/rules-table.js'
import { readAccessReport, serialiseAccessReport } from '../graph/access-report.js'
import { formatNewViolations, newViolations } from '../graph/diff.js'

class GraphCommandError extends Error {}

function isDirectory(target: string): boolean {
  try {
    return statSync(target).isDirectory()
  } catch {
    return false
  }
}

/** Options for {@link graphIndexCommand}. */
export interface GraphIndexOptions {
  out?: string
}

/** `opensaas graph index <repo>`: write the repository's module and import graph as JSON. */
export function graphIndexCommand(repoPath: string, options: GraphIndexOptions = {}): void {
  if (!isDirectory(repoPath)) throw new GraphCommandError(`Not a directory: ${repoPath}`)
  const graph = indexRepository(repoPath)
  const output = serialiseGraph(graph)
  if (options.out) {
    writeFileSync(options.out, output)
    const typeOnly = graph.edges.filter((edge) => edge.typeOnly).length
    process.stderr.write(
      `${graph.nodes.length} files, ${graph.edges.length - typeOnly} imports, ${typeOnly} type-only -> ${options.out}\n`,
    )
  } else {
    process.stdout.write(output)
  }
}

/**
 * `opensaas graph run <graph> <patterns>`: run every pattern over the graph.
 * Resolves `false` when any pattern reports a violation.
 */
export async function graphRunCommand(graphFile: string, patternsPath: string): Promise<boolean> {
  const { reports } = await runPatternFiles(graphFile, patternsPath)
  process.stdout.write(formatReports(reports))
  return reports.every((r) => r.violations.length === 0)
}

/** Options for {@link graphDiffCommand}. */
export interface GraphDiffOptions {
  out?: string
}

/**
 * `opensaas graph diff <base> <head> <patterns>`: run one set of patterns over
 * two graphs and print, as markdown, only the violations the head adds.
 */
export async function graphDiffCommand(
  baseFile: string,
  headFile: string,
  patternsPath: string,
  options: GraphDiffOptions = {},
): Promise<void> {
  const patterns = await loadPatternModules(patternsPath)
  const base = runPatterns(readGraphFile(baseFile), patterns)
  const head = runPatterns(readGraphFile(headFile), patterns)
  const output = formatNewViolations(newViolations(base, head))
  if (options.out) writeFileSync(options.out, output)
  else process.stdout.write(output)
}

function readGraphFile(graphFile: string): Graph {
  if (!existsSync(graphFile)) throw new GraphCommandError(`No such graph file: ${graphFile}`)
  return readGraph(graphFile)
}

async function loadPatternModules(patternsPath: string): Promise<LoadedPattern[]> {
  if (!existsSync(patternsPath)) {
    throw new GraphCommandError(`No such patterns path: ${patternsPath}`)
  }
  const { patterns, skipped } = await loadPatterns(patternsPath)
  for (const file of skipped) {
    process.stderr.write(`skipped ${file}: exports no name and query\n`)
  }
  if (patterns.length === 0) throw new GraphCommandError(`No patterns found in ${patternsPath}`)
  return patterns
}

async function runPatternFiles(
  graphFile: string,
  patternsPath: string,
): Promise<{ graph: Graph; reports: PatternReport[] }> {
  const graph = readGraphFile(graphFile)
  const patterns = await loadPatternModules(patternsPath)
  return { graph, reports: runPatterns(graph, patterns) }
}

/** Options for {@link graphAccessCommand}. */
export interface GraphAccessOptions {
  out?: string
}

/**
 * `opensaas graph access <people>`: ask every access rule of the project's config about each
 * person the module at `peopleFile` lists, and write the answers as JSON. Opens no connection,
 * and leaves the process in UTC, so local dates in a rule do not depend on the machine.
 */
export async function graphAccessCommand(
  peopleFile: string,
  options: GraphAccessOptions = {},
): Promise<void> {
  const cwd = process.cwd()
  const peoplePath = path.resolve(cwd, peopleFile)
  if (!existsSync(peoplePath)) throw new GraphCommandError(`No such people file: ${peopleFile}`)
  const configPath = path.join(cwd, 'opensaas.config.ts')
  if (!existsSync(configPath)) throw new GraphCommandError(`No opensaas.config.ts in ${cwd}`)

  process.env.TZ = 'UTC'
  const [
    { executeBeforeGenerateHooks },
    { loadOpenSaasConfig, loadProjectEnvFile },
    { loadAccessPeople },
    { withoutConnections },
    { reportAccess },
  ] = await Promise.all([
    import('@opensaas/stack-core/config/plugin-engine'),
    import('../generator/config-load.js'),
    import('../graph/access-people.js'),
    import('../graph/access-ask.js'),
    import('../graph/access.js'),
  ])
  const report = await withoutConnections(async () => {
    loadProjectEnvFile(cwd)
    const people = await loadAccessPeople(cwd, peopleFile, peoplePath)
    const { config, aliasWarnings } = await loadOpenSaasConfig(cwd, configPath)
    for (const warning of aliasWarnings) process.stderr.write(`${warning}\n`)
    return reportAccess(await executeBeforeGenerateHooks(config), people)
  })
  const output = serialiseAccessReport(report)
  if (options.out === undefined) {
    await new Promise<void>((resolve) => process.stdout.write(output, () => resolve()))
    return
  }
  writeFileSync(options.out, output)
  const lists = new Set(report.answers.map(({ list }) => list)).size
  process.stderr.write(
    `${plural(report.answers.length, 'answer')} about ${report.people.length} ${report.people.length === 1 ? 'person' : 'people'} and ${plural(lists, 'list')} -> ${options.out}\n`,
  )
}

/** Options for {@link graphPublishCommand}. A flag wins over its environment variable. */
export interface GraphPublishOptions {
  url?: string
  token?: string
  repository?: string
  rules?: string
  access?: string
  eslintConfig?: string
  repoWideThreshold?: string
  hubThreshold?: string
}

const REPOSITORY = /^[\w.-]+\/[\w.-]+$/

function nonEmpty(...values: (string | undefined)[]): string | undefined {
  return values.find((value) => value !== undefined && value !== '')
}

function repoWideThreshold(value: string | undefined): number {
  if (value === undefined) return DEFAULT_REPO_WIDE_THRESHOLD
  const threshold = Number(value)
  if (value.trim() === '' || !Number.isFinite(threshold) || threshold <= 0 || threshold > 1) {
    throw new GraphCommandError(
      `--repo-wide-threshold must be a number greater than 0 and at most 1, got ${value}`,
    )
  }
  return threshold
}

function hubThreshold(value: string | undefined): number {
  if (value === undefined) return DEFAULT_HUB_THRESHOLD
  const threshold = Number(value)
  if (value.trim() === '' || !Number.isInteger(threshold) || threshold < 1) {
    throw new GraphCommandError(
      `--hub-threshold must be a whole number of at least 1, got ${value}`,
    )
  }
  return threshold
}

function headCommit(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    throw new GraphCommandError('No commit: set GITHUB_SHA or run inside a git repository')
  }
}

/**
 * `opensaas graph publish <graph> <patterns>`: run every pattern over the graph
 * and POST the results to a results store. Violations alone do not fail it.
 */
export async function graphPublishCommand(
  graphFile: string,
  patternsPath: string,
  options: GraphPublishOptions = {},
): Promise<void> {
  const threshold = repoWideThreshold(options.repoWideThreshold)
  const hub = hubThreshold(options.hubThreshold)
  const url = nonEmpty(options.url, process.env.OPENSAAS_GRAPH_PUBLISH_URL)
  if (!url) {
    throw new GraphCommandError('No publish URL: pass --url or set OPENSAAS_GRAPH_PUBLISH_URL')
  }
  const token = nonEmpty(options.token, process.env.OPENSAAS_GRAPH_PUBLISH_TOKEN)
  if (!token) {
    throw new GraphCommandError(
      'No publish token: set OPENSAAS_GRAPH_PUBLISH_TOKEN or pass --token',
    )
  }
  const repository = nonEmpty(options.repository, process.env.GITHUB_REPOSITORY)
  if (!repository) {
    throw new GraphCommandError(
      'No repository: pass --repository owner/name or set GITHUB_REPOSITORY',
    )
  }
  if (!REPOSITORY.test(repository)) {
    throw new GraphCommandError(`Not an owner/name repository: ${repository}`)
  }
  const commit = nonEmpty(process.env.GITHUB_SHA) ?? headCommit()
  const entries = options.rules === undefined ? undefined : readRulesFile(options.rules)
  const access = options.access === undefined ? undefined : readAccessReport(options.access)
  const eslint =
    entries !== undefined && needsEslintConfig(entries)
      ? await loadEslintConfig(options.eslintConfig, process.cwd())
      : undefined
  const { graph, reports } = await runPatternFiles(graphFile, patternsPath)
  const built =
    entries === undefined
      ? undefined
      : buildPublishRules(entries, graph, eslint, { repoWide: threshold, hub })
  const rules = built?.rules
  process.stdout.write(formatReports(reports))
  for (const { file, importers } of built?.hubs ?? []) {
    process.stdout.write(
      `Hub ${file}: imported by ${importers} files, over the hub threshold of ${hub}, so it is covered only by a file check that imports nothing but hubs\n`,
    )
  }
  for (const left of built?.leftOut ?? []) {
    process.stdout.write(
      `No files listed for ${left.adr} (${left.rule}): applies to ${left.covered} of ${left.indexed} indexed files, over the repo-wide threshold of ${threshold}\n`,
    )
  }
  if (options.rules !== undefined && rules?.length === 0) {
    process.stderr.write(
      `${options.rules}: no rules; the store's rules for this repository will be replaced with none\n`,
    )
  }
  await postPublishPayload(
    url,
    token,
    buildPublishPayload(repository, commit, reports, graph, rules, access),
  )
  const sent = [
    plural(reports.length, 'pattern'),
    ...(rules === undefined ? [] : [plural(rules.length, 'rule')]),
    ...(access === undefined ? [] : [plural(access.answers.length, 'access answer')]),
  ]
  process.stdout.write(`Published ${sent.join(' and ')} for ${repository}@${commit}\n`)
}

/** Options for {@link graphRulesCommand}. */
export interface GraphRulesOptions {
  write?: string
  check?: string
  root?: string
}

function readTextFile(file: string): string | null {
  try {
    return readFileSync(file, 'utf-8')
  } catch {
    return null
  }
}

/**
 * `opensaas graph rules <table>`: build a rules file from a rule-coverage table. Prints it,
 * or with `write` writes it and rewrites the table's totals, or with `check` resolves `false`
 * when the rules file or the totals differ from what the rows make. Every `{ file }` check
 * and every document a rule names must exist under `root`, and every pattern row must have a
 * module `patterns/<name>.ts` under it.
 */
export function graphRulesCommand(tableFile: string, options: GraphRulesOptions = {}): boolean {
  if (options.write !== undefined && options.check !== undefined) {
    throw new GraphCommandError('Pass --write or --check, not both')
  }
  const markdown = readTextFile(tableFile)
  if (markdown === null) throw new GraphCommandError(`No such table file: ${tableFile}`)
  const { entries, patterns, documents, totals } = parseRuleCoverage(markdown, tableFile)
  const root = options.root ?? process.cwd()
  const missing = [
    ...new Set(
      entries.flatMap((entry) =>
        entry.checks.flatMap((check) =>
          'file' in check && !existsSync(path.join(root, check.file))
            ? [`${entry.adr}: ${check.file}`]
            : [],
        ),
      ),
    ),
  ]
  if (missing.length > 0) {
    throw new GraphCommandError(
      `${tableFile}: checks name files that do not exist under ${root}:\n${missing.map((line) => `  ${line}`).join('\n')}`,
    )
  }
  const missingDocuments = documents.filter((document) => !existsSync(path.join(root, document)))
  if (missingDocuments.length > 0) {
    throw new GraphCommandError(
      `${tableFile}: rules name documents that do not exist under ${root}:\n${missingDocuments.map((document) => `  ${document}`).join('\n')}`,
    )
  }
  const unbuilt = patterns.filter(
    ({ pattern }) => !existsSync(path.join(root, 'patterns', `${pattern}.ts`)),
  )
  if (unbuilt.length > 0) {
    throw new GraphCommandError(
      `${tableFile}: pattern rows name patterns with no module under ${root}:\n${unbuilt
        .map(({ adr, line, pattern }) => `  line ${line} (${adr}): patterns/${pattern}.ts`)
        .join('\n')}`,
    )
  }
  const rules = renderRulesFile(entries)
  if (options.write !== undefined) {
    if (readTextFile(options.write) !== rules) writeFileSync(options.write, rules)
    readRulesFile(options.write)
    const rewritten = rewriteTotals(markdown, tableFile)
    if (rewritten !== markdown) writeFileSync(tableFile, rewritten)
    process.stdout.write(`${plural(entries.length, 'rule')} -> ${options.write}\n`)
    return true
  }
  if (options.check === undefined) {
    process.stdout.write(rules)
    return true
  }
  const drift: string[] = []
  if (readTextFile(options.check) !== rules) {
    drift.push(`${options.check} is not what the rows of ${tableFile} make`)
  }
  if (!sameTotals(totals, countTotals(entries))) {
    drift.push(`${tableFile}: the totals by class do not add up to its rows`)
  }
  for (const line of drift) process.stderr.write(`${line}\n`)
  if (drift.length > 0) {
    process.stderr.write(
      `Run opensaas graph rules ${tableFile} --write ${options.check} to rewrite both\n`,
    )
    return false
  }
  process.stdout.write(`${plural(entries.length, 'rule')} in ${options.check} match ${tableFile}\n`)
  return true
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

async function reportFailure(action: () => Promise<void> | void): Promise<void> {
  try {
    await action()
  } catch (error) {
    if (!(error instanceof Error)) throw error
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  }
}

/** The `graph` command group. */
export function createGraphCommand(): Command {
  const graph = new Command('graph').description(
    'Index a repository into a module and import graph, and run patterns over it',
  )

  graph
    .command('index')
    .description('Write the module and import graph of a repository as JSON')
    .argument('<repo>', 'The repository to index')
    .option('--out <file>', 'Write the graph to this file instead of stdout')
    .action(async (repo: string, options: GraphIndexOptions) => {
      await reportFailure(() => graphIndexCommand(repo, options))
    })

  graph
    .command('run')
    .description('Run pattern modules over a graph and exit 1 on any violation')
    .argument('<graph>', 'A graph file written by `opensaas graph index`')
    .argument('<patterns>', 'A pattern module, or a directory of them')
    .action(async (graphFile: string, patternsPath: string) => {
      await reportFailure(async () => {
        if (!(await graphRunCommand(graphFile, patternsPath))) process.exitCode = 1
      })
    })

  graph
    .command('diff')
    .description(
      'Run pattern modules over a base and a head graph and print, as markdown, the violations only the head has. Violations do not fail it',
    )
    .argument('<base>', 'The graph of the base commit, written by `opensaas graph index`')
    .argument('<head>', 'The graph of the head commit')
    .argument('<patterns>', 'A pattern module, or a directory of them')
    .option('--out <file>', 'Write the markdown to this file instead of stdout')
    .action(
      async (
        baseFile: string,
        headFile: string,
        patternsPath: string,
        options: GraphDiffOptions,
      ) => {
        await reportFailure(() => graphDiffCommand(baseFile, headFile, patternsPath, options))
      },
    )

  graph
    .command('rules')
    .description(
      'Build a rules file from a rule-coverage table and print it, write it, or check it has not drifted',
    )
    .argument('<table>', 'A rule-coverage markdown file')
    .option('--write <rules>', "Write the rules file here and rewrite the table's totals by class")
    .option(
      '--check <rules>',
      "Exit 1 when this rules file or the table's totals differ from what the rows make",
    )
    .option(
      '--root <dir>',
      "The repository root the checks' paths are relative to, else the working directory",
    )
    .action(async (tableFile: string, options: GraphRulesOptions) => {
      await reportFailure(() => {
        if (!graphRulesCommand(tableFile, options)) process.exitCode = 1
      })
    })

  graph
    .command('access')
    .description(
      'Ask every access rule in opensaas.config.ts about each kind of person and write the answers as JSON, without a database',
    )
    .argument(
      '<people>',
      'A module whose default export lists the people, each { name, description, session }',
    )
    .option('--out <file>', 'Write the answers to this file instead of stdout')
    .action(async (peopleFile: string, options: GraphAccessOptions) => {
      await reportFailure(() => graphAccessCommand(peopleFile, options))
      process.exit()
    })

  graph
    .command('publish')
    .description(
      'Run pattern modules over a graph and POST the results and the graph, gzipped, to a results store. Violations alone do not fail it',
    )
    .argument('<graph>', 'A graph file written by `opensaas graph index`')
    .argument('<patterns>', 'A pattern module, or a directory of them')
    .option('--url <url>', 'The results store URL, else OPENSAAS_GRAPH_PUBLISH_URL')
    .option(
      '--token <token>',
      'The bearer token, else OPENSAAS_GRAPH_PUBLISH_TOKEN. Prefer the variable in CI: a flag can show in logs and process lists',
    )
    .option(
      '--repository <owner/name>',
      'The repository the results are for, else GITHUB_REPOSITORY',
    )
    .option(
      '--rules <file>',
      'A JSON array of rules to send, each { adr, rule, class, checks: [{ eslint: <rule id> } | { file: <repo path> }] }',
    )
    .option(
      '--access <file>',
      'Also send the answers `opensaas graph access` wrote to this file. They describe who can do what in the app, so they go only to the store the publish URL names',
    )
    .option(
      '--eslint-config <file>',
      'The ESLint flat config an { eslint } check reads, else eslint.config.js, .mjs or .cjs in the working directory',
    )
    .option(
      '--repo-wide-threshold <fraction>',
      'With --rules, send a rule that applies to more than this share of the indexed files with no files',
      String(DEFAULT_REPO_WIDE_THRESHOLD),
    )
    .option(
      '--hub-threshold <count>',
      'With --rules, a file imported by more than this many files is a hub: a { file } check does not cover it',
      String(DEFAULT_HUB_THRESHOLD),
    )
    .addHelpText(
      'after',
      '\nThe commit is GITHUB_SHA, else `git rev-parse HEAD`. A flag wins over its variable.',
    )
    .action(async (graphFile: string, patternsPath: string, options: GraphPublishOptions) => {
      await reportFailure(() => graphPublishCommand(graphFile, patternsPath, options))
    })

  return graph
}
