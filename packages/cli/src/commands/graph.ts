import { existsSync, statSync, writeFileSync } from 'node:fs'
import { Command } from 'commander'
import { indexRepository, serialiseGraph } from '../graph/index-repo.js'
import { formatReports, loadPatterns, readGraph, runPatterns } from '../graph/pattern.js'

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
    process.stderr.write(
      `${graph.nodes.length} files, ${graph.edges.length} imports -> ${options.out}\n`,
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
  if (!existsSync(graphFile)) throw new GraphCommandError(`No such graph file: ${graphFile}`)
  if (!existsSync(patternsPath)) {
    throw new GraphCommandError(`No such patterns path: ${patternsPath}`)
  }
  const graph = readGraph(graphFile)
  const { patterns, skipped } = await loadPatterns(patternsPath)
  for (const file of skipped) {
    process.stderr.write(`skipped ${file}: exports no name and query\n`)
  }
  if (patterns.length === 0) throw new GraphCommandError(`No patterns found in ${patternsPath}`)
  const reports = runPatterns(graph, patterns)
  process.stdout.write(formatReports(reports))
  return reports.every((r) => r.violations.length === 0)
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

  return graph
}
