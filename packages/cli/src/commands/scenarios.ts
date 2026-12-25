import { readFileSync, writeFileSync } from 'node:fs'
import { Command } from 'commander'
import { isRecord } from '../graph/access-report.js'
import { isHeaderSafe } from '../graph/store-request.js'
import { checkStatus, formatCheck } from '../scenarios/check-report.js'
import {
  StoreUnavailableError,
  postCheck,
  readAnswers,
  type ScenarioCheckRequest,
  type ScenarioTableAnswer,
} from '../scenarios/check.js'
import { CommandError, REPOSITORY, exitAfterOutput, nonEmpty, reportFailure } from './shared.js'

/** Options for {@link scenariosCheckCommand}. */
export interface ScenariosCheckOptions {
  pullRequest?: string
  commit?: string
  out?: string
  status?: string
  closed?: boolean
}

function required(name: string): string {
  const value = nonEmpty(process.env[name])
  if (value === undefined) throw new CommandError(`Set ${name}`)
  return value
}

function pullRequestEvent(): { number?: string; head?: string } {
  const file = nonEmpty(process.env.GITHUB_EVENT_PATH)
  if (file === undefined) return {}
  const event: unknown = JSON.parse(readFileSync(file, 'utf-8'))
  if (!isRecord(event) || !isRecord(event.pull_request)) return {}
  const { number, head } = event.pull_request
  return {
    number: typeof number === 'number' ? String(number) : undefined,
    head: isRecord(head) && typeof head.sha === 'string' ? head.sha : undefined,
  }
}

function describeChange(options: ScenariosCheckOptions): ScenarioCheckRequest {
  const repository = required('GITHUB_REPOSITORY')
  if (!REPOSITORY.test(repository)) {
    throw new CommandError(`Not an owner/name repository: ${repository}`)
  }
  const event = pullRequestEvent()
  const number = nonEmpty(options.pullRequest, event.number)
  if (number === undefined) throw new CommandError('No pull request: pass --pull-request <number>')
  if (!/^[1-9]\d*$/.test(number)) {
    throw new CommandError(`--pull-request must be a pull request number, got ${number}`)
  }
  const commit = nonEmpty(options.commit, event.head)
  if (commit === undefined) {
    throw new CommandError("No commit: pass the pull request's head commit with --commit <sha>")
  }
  return {
    version: 1,
    repository,
    pullRequest: Number(number),
    commit,
    state: options.closed ? 'closed' : 'open',
    tables: [],
  }
}

async function askStore(
  url: string,
  token: string,
  request: ScenarioCheckRequest,
): Promise<ScenarioTableAnswer[] | null> {
  try {
    const body = await postCheck(url, token, request)
    return readAnswers(
      body,
      request.tables.map(({ name }) => name),
    )
  } catch (error) {
    if (!(error instanceof StoreUnavailableError)) throw error
    process.stderr.write(`The scenario store could not be asked: ${error.message}\n`)
    return null
  }
}

/**
 * `opensaas scenarios check <globs>`: post an app's scenario tables, without running them, and
 * write what the store says about each. It resolves whatever the store answers: the state says
 * whether the change may go in.
 */
export async function scenariosCheckCommand(
  globs: string[],
  options: ScenariosCheckOptions = {},
): Promise<void> {
  const url = required('OPENSAAS_SCENARIOS_URL')
  const token = required('OPENSAAS_SCENARIOS_TOKEN')
  if (!isHeaderSafe(token)) {
    throw new CommandError(
      'OPENSAAS_SCENARIOS_TOKEN contains a character not allowed in an HTTP header',
    )
  }
  const request = describeChange(options)
  if (options.closed) {
    await postCheck(url, token, request)
    process.stdout.write(`Told the store that pull request ${request.pullRequest} closed\n`)
    return
  }
  if (globs.length === 0) {
    throw new CommandError('Name the scenario files to check, or pass --closed')
  }
  const { loadScenarioTables } = await import('../scenarios/tables.js')
  const tables = await loadScenarioTables(process.cwd(), globs)
  const answers = await askStore(url, token, { ...request, tables })
  const status = checkStatus(answers)
  if (options.out !== undefined) writeFileSync(options.out, formatCheck(answers))
  if (options.status !== undefined) {
    writeFileSync(options.status, `${JSON.stringify(status, null, 2)}\n`)
  }
  const link = status.link === null ? '' : ` ${status.link}`
  process.stdout.write(`${status.state}: ${status.description}${link}\n`)
}

/** The `scenarios` command group. */
export function createScenariosCommand(): Command {
  const scenarios = new Command('scenarios').description(
    'Compare the scenario tables of an app with the ones accepted for it',
  )
  scenarios
    .command('check')
    .description(
      'Ask a store whether a pull request changes an accepted scenario table. The files are loaded, and no case is run. Exits 0 whatever the answer is: read the state from --status',
    )
    .argument('[globs...]', 'The files that export scenario tables')
    .option('--pull-request <number>', 'The pull request, else the one in the GitHub event')
    .option('--commit <sha>', "The pull request's head commit, else the one in the GitHub event")
    .option('--out <file>', 'Write a comment in Markdown: what changed, and where to accept it')
    .option('--status <file>', 'Write { state, description, link, changed } as JSON')
    .option('--closed', 'Tell the store the pull request closed, and check nothing')
    .addHelpText(
      'after',
      '\nThe store is OPENSAAS_SCENARIOS_URL, the bearer token OPENSAAS_SCENARIOS_TOKEN and the repository GITHUB_REPOSITORY.\nUse a token that can only ask: the code of a pull request runs next to it.',
    )
    .action(async (globs: string[], options: ScenariosCheckOptions) => {
      await reportFailure(() => scenariosCheckCommand(globs, options))
      await exitAfterOutput()
    })
  return scenarios
}
