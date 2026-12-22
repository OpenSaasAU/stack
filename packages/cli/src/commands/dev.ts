import * as fs from 'fs'
import * as path from 'path'
import chalk from 'chalk'
import chokidar, { type FSWatcher } from 'chokidar'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import {
  clearHeldChange,
  connectionStringFault,
  findDatabaseConnection,
  writeHeldChange,
} from '@opensaas/stack-core/internal'
import {
  DevDatabaseInUseError,
  startDevDatabase,
  type DevDatabase,
  type DevDatabaseExtension,
} from '@opensaas/stack-core/dev-database'
import {
  generateCommand,
  GenerationFailedError,
  type GenerationOutput,
  type GenerationResult,
} from './generate.js'
import { loadOpenSaasConfig, loadProjectEnvFile, runPrismaCli } from '../generator/index.js'
import { createAppRunner, type AppRunner } from '../dev/app-runner.js'
import {
  liveDevLoopPid,
  startControlChannel,
  type ControlChannel,
  type ControlReply,
} from '../dev/control.js'
import { renameCandidates } from '../dev/rename-candidates.js'
import {
  DATABASE_UPDATE,
  changedSince,
  describePlan,
  filesystemNow,
  planId,
  planDatabaseUpdate,
  promoteStagedGeneration,
  restoreMigrationRefs,
  restoreRefsAfterReconcile,
  snapshotMigrationRefs,
  summarisePlan,
  STAGING_DIR,
  type ReconcilePlan,
} from '../dev/staged-reconcile.js'

const CONFIG_WRITE_SETTLE_MS = 200

const DEFAULT_APP_COMMAND = ['next', 'dev'] as const

const NOTHING_TO_RECONCILE_ROUTE =
  'To regenerate and reconcile anyway — after a failed reconcile — run `pnpm db:update` ' +
  '(`opensaas db update`) in another terminal.\n'

interface ParkedChange {
  readonly id: string
  readonly routes: string
}

const WHY_DATA_LOSS = 'This change would destroy data, so it was not applied'

const WHY_ENVIRONMENT =
  'The database came from the environment and would change, so nothing was applied'

function parkedChange(plan: ReconcilePlan, generation: GenerationResult): ParkedChange {
  const id = planId(plan)
  const command = `pnpm db:update --plan ${id}`
  const candidates = renameCandidates(
    generation.livePaths.contractJson,
    generation.paths.contractJson,
    plan.dataLoss,
  )
  const renames = candidates.map((candidate) => {
    const [from, to] = candidate.split(':')
    return `  • If you renamed ${from} to ${to}, keep its data: \`${command} --rename ${candidate}\``
  })
  const routes = [
    ...renames,
    ...(renames.length > 1 ? ['    For several renames, repeat `--rename` in one command.'] : []),
    plan.dataLoss.length > 0
      ? `  • To apply the plan and lose that data: \`${command}\``
      : `  • To apply the plan: \`${command}\``,
    '  • To drop the change: undo the edit to your config.',
  ]
  return { id, routes: `In another terminal:\n${routes.join('\n')}\n` }
}

const NOT_YET_APPLIED =
  '`opensaas dev` held a change to your config back, and the config on disk is not applied yet. ' +
  'If its terminal shows an error, fix the config and save it, or run `pnpm db:update` in another terminal.'

const DEV_DATABASE_DIR = path.join('.opensaas', 'dev-db')

const DEV_DATABASE_EXTENSIONS: Readonly<Record<string, DevDatabaseExtension>> = {
  pgvector: 'vector',
  vector: 'vector',
  '@prisma/orm-extension-pgvector': 'vector',
}

/** Options for {@link devCommand}. */
export interface DevCommandOptions {
  /**
   * The app command to run in place of `next dev` — what a caller wrote after
   * `opensaas dev --`.
   */
  appCommand?: readonly string[]
  /** Consent, for the whole session, to schema changes applied to a database named by the environment. */
  yes?: boolean
  /** Print every generation step and every statement applied on each save, not one line per save. */
  verbose?: boolean
}

function declaredDevDatabaseExtensions(config: OpenSaasConfig): DevDatabaseExtension[] {
  const loadable = new Set<DevDatabaseExtension>()
  for (const extension of config.db.extensions ?? []) {
    const name = DEV_DATABASE_EXTENSIONS[extension.name] ?? DEV_DATABASE_EXTENSIONS[extension.from]
    if (name !== undefined) loadable.add(name)
  }
  return [...loadable]
}

function assertExtensionsLoaded(
  config: OpenSaasConfig,
  loaded: readonly DevDatabaseExtension[],
): void {
  const missing = declaredDevDatabaseExtensions(config).filter((name) => !loaded.includes(name))
  if (missing.length === 0) return
  throw new Error(
    `The config now declares the ${missing.join(', ')} extension pack, which the running Dev database ` +
      'did not load: PGlite loads extensions only when it starts. Restart `opensaas dev` to pick it up.',
  )
}

async function reconcile(cwd: string): Promise<boolean> {
  console.log(chalk.gray('\nReconciling the database with the emitted contract...\n'))

  const refs = snapshotMigrationRefs(cwd)
  const run = await runPrismaCli(cwd, DATABASE_UPDATE, 'interactive')
  restoreRefsAfterReconcile(cwd, refs)
  if (run.exitCode === 0) {
    console.log(
      chalk.gray(
        'Any "Advanced ref" line above is Prisma\'s own: the loop restores migration refs.',
      ),
    )
    return true
  }

  console.error(
    chalk.red(
      `\nprisma db update did not apply (exit ${run.exitCode ?? run.signal ?? 'unknown'}).`,
    ),
  )
  console.error(chalk.gray('The app was not started; the database is unchanged.'))
  console.error(
    chalk.gray(
      'Only if the output above reports a contract-space violation or orphan marker after removing an extension pack, ' +
        `delete \`${DEV_DATABASE_DIR}/\` to reset the Dev database, or see "Removing an extension pack" in the migration guide.\n`,
    ),
  )
  return false
}

async function consentToStartupPlan(cwd: string, generation: GenerationResult): Promise<boolean> {
  const refs = snapshotMigrationRefs(cwd)
  const planned = await planDatabaseUpdate(cwd, generation.prismaConfig, { dryRun: true })
  restoreMigrationRefs(cwd, refs)
  if (!planned.ok) {
    console.error(chalk.red('\nprisma db update could not plan against the database:'))
    const output = planned.failure.output.trim()
    if (output.length > 0) console.error(chalk.red(output))
    console.error(chalk.gray('The app was not started; the database is unchanged.\n'))
    return false
  }
  if (planned.plan.operations.length === 0) return true

  console.log(
    chalk.yellow(
      '\nThe database came from the environment and would change, so nothing was applied:\n',
    ),
  )
  for (const line of describePlan(planned.plan)) console.log(chalk.yellow(line))
  console.log(chalk.yellow(`\nPlan id: ${planId(planned.plan)}`))
  console.log(
    chalk.yellow(
      '\nThe app was not started. Re-run `opensaas dev --yes` (or set OPENSAAS_DEV_YES=1) to apply this plan.\n',
    ),
  )
  return false
}

/** The dev loop: Dev database, generate, reconcile, app child, config watch (ADR-0063). */
export async function devCommand(options: DevCommandOptions = {}): Promise<void> {
  const cwd = process.cwd()
  const configPath = path.join(cwd, 'opensaas.config.ts')

  if (!fs.existsSync(configPath)) {
    console.error(chalk.red('Error: opensaas.config.ts not found in current directory'))
    console.error(chalk.gray('   Please run this command from your project root'))
    process.exit(1)
  }

  console.log(chalk.bold.cyan('\nOpenSaas Dev Mode\n'))

  const envSources = loadProjectEnvFile(cwd)
  const connectionVariable = ['DIRECT_DATABASE_URL', 'DATABASE_URL'].find(
    (name) => (process.env[name] ?? '').length > 0,
  )
  const connectionFault =
    connectionVariable === undefined
      ? undefined
      : connectionStringFault(process.env[connectionVariable] ?? '')
  if (connectionVariable !== undefined && connectionFault !== undefined) {
    console.error(
      chalk.red(
        `Error: ${connectionVariable} ${connectionFault}. Point it at a Postgres server (postgres://…), or unset it so \`opensaas dev\` starts the dev database.`,
      ),
    )
    process.exit(1)
  }
  const connectionFile =
    connectionVariable === undefined ? undefined : envSources.get(connectionVariable)

  const appCommand =
    options.appCommand !== undefined && options.appCommand.length > 0
      ? options.appCommand
      : DEFAULT_APP_COMMAND

  const stagingDir = path.join(cwd, STAGING_DIR)
  const previousStateFile = process.env.OPENSAAS_DEV_DATABASE_STATE_FILE

  let database: DevDatabase | undefined
  let watcher: FSWatcher | undefined
  let control: ControlChannel | undefined
  let app: AppRunner | undefined
  let interrupted = false
  let loadedExtensions: readonly DevDatabaseExtension[] = []

  let parked: ParkedChange | undefined
  let unpromotedPlanId: string | undefined
  let queue = Promise.resolve()
  let reconciledSource: string | undefined

  let watchedModules: string[] = []

  let reconciledModules: Map<string, string | null> = new Map()

  let appIsStopped = false

  const withdrawParkedPlan = (): void => {
    parked = undefined
    if (!appIsStopped) return
    reconciledSource = undefined
    writeHeldChange(cwd, NOT_YET_APPLIED)
  }

  const letAppRun = (): void => {
    parked = undefined
    appIsStopped = false
    clearHeldChange(cwd)
  }

  const park = (plan: ReconcilePlan, generation: GenerationResult, why: string): ParkedChange => {
    parked = parkedChange(plan, generation)
    appIsStopped = true
    writeHeldChange(
      cwd,
      `\`opensaas dev\` is holding a change to your config back, and the app cannot run until you choose what to do with it. ${why}.\n\n${parked.routes}`,
    )
    return parked
  }

  const announceParked = (plan: ReconcilePlan, change: ParkedChange, why: string): void => {
    console.log(chalk.yellow(`\n${why}:\n`))
    for (const line of describePlan(plan)) console.log(chalk.yellow(line))
    console.log(chalk.yellow(`\nPlan id: ${change.id}`))
    console.log(
      chalk.yellow(
        `\nThe app has already loaded the edited config, so it stops with this message until you choose. ${change.routes}`,
      ),
    )
  }

  const snapshotModules = (paths: readonly string[]): Map<string, string | null> => {
    const snapshot = new Map<string, string | null>()
    for (const modulePath of paths) {
      try {
        snapshot.set(modulePath, fs.readFileSync(modulePath, 'utf-8'))
      } catch {
        snapshot.set(modulePath, null)
      }
    }
    return snapshot
  }

  const modulesGeneratedFrom = (
    generation: GenerationResult,
    before: ReadonlyMap<string, string | null>,
  ): Map<string, string | null> => {
    const snapshot = snapshotModules(
      generation.resolvedModules.filter((modulePath) => !before.has(modulePath)),
    )
    for (const modulePath of generation.resolvedModules) {
      const bytes = before.get(modulePath)
      if (bytes !== undefined) snapshot.set(modulePath, bytes)
    }
    return snapshot
  }

  const moduleSnapshotsEqual = (
    a: ReadonlyMap<string, string | null>,
    b: ReadonlyMap<string, string | null>,
  ): boolean => {
    if (a.size !== b.size) return false
    for (const [modulePath, content] of a) {
      if (b.get(modulePath) !== content) return false
    }
    return true
  }

  const syncWatchedModules = (nextModules: readonly string[]): void => {
    const next = new Set(nextModules)
    const stale = watchedModules.filter((modulePath) => !next.has(modulePath))
    const added = nextModules.filter((modulePath) => !watchedModules.includes(modulePath))
    if (stale.length > 0) watcher?.unwatch(stale)
    if (added.length > 0) watcher?.add(added)
    watchedModules = [...nextModules]
  }

  const stop = async (): Promise<void> => {
    await watcher?.close()
    await control?.close()
    clearHeldChange(cwd)
    await database?.stop()
  }

  const onSignal = (signal: 'SIGINT' | 'SIGTERM'): void => {
    interrupted = true
    app?.kill(signal)
  }
  const onSigint = (): void => onSignal('SIGINT')
  const onSigterm = (): void => onSignal('SIGTERM')

  const onExit = (): void => {
    app?.kill('SIGTERM')
    control?.clearFile()
    clearHeldChange(cwd)
    if (database !== undefined) fs.rmSync(database.stateFile, { force: true })
  }

  process.once('SIGINT', onSigint)
  process.once('SIGTERM', onSigterm)
  process.once('exit', onExit)

  const sayNothingStaged = (say: (message: string) => void, error: unknown): undefined => {
    say(
      `Generation failed, so nothing was staged: ${
        error instanceof Error ? error.message : String(error)
      }`,
    )
    say(
      'The database and generated bundle stay at the last good contract. Routes that import opensaas.config.ts will error until the file is fixed.',
    )
    return undefined
  }

  const stage = async (
    say: (message: string) => void,
    output: GenerationOutput = options.verbose === true ? 'steps' : 'warnings',
    onWithheldWarning?: (warning: string) => void,
  ): Promise<GenerationResult | undefined> => {
    withdrawParkedPlan()
    fs.rmSync(stagingDir, { recursive: true, force: true })
    try {
      return await generateCommand({
        stagingDir,
        output,
        onWithheldWarning,
        checkConfig: (config) =>
          database === undefined ? undefined : assertExtensionsLoaded(config, loadedExtensions),
      })
    } catch (error) {
      if (error instanceof GenerationFailedError) {
        syncWatchedModules([...new Set([...watchedModules, ...error.resolvedModules])])
      }
      return sayNothingStaged(say, error)
    }
  }

  const promote = (generation: GenerationResult): boolean => {
    promoteStagedGeneration(generation.paths, generation.livePaths, stagingDir)
    letAppRun()
    const completedFailedPromote = unpromotedPlanId !== undefined
    unpromotedPlanId = undefined
    return completedFailedPromote
  }

  const restartApp = (say: (message: string) => void): void => {
    say('Restarting the app: a client cached across a reload would query a column that is gone.')
    app?.restart()
  }

  const reportFailure = (say: (message: string) => void, output: string): void => {
    say('prisma db update did not apply. Nothing was promoted.')
    const trimmed = output.trim()
    if (trimmed.length > 0) say(trimmed)
  }

  const sessionConsent = options.yes === true || process.env.OPENSAAS_DEV_YES === '1'

  const parksWithoutConsent = (plan: ReconcilePlan): boolean =>
    plan.destructive || (database === undefined && !sessionConsent && plan.operations.length > 0)

  const onConfigChange = async (): Promise<void> => {
    const say = (message: string): void => console.log(chalk.gray(message))

    let source: string
    try {
      source = fs.readFileSync(configPath, 'utf-8')
    } catch (error) {
      sayNothingStaged(say, error)
      return
    }

    const currentModules = snapshotModules(watchedModules)

    if (source === reconciledSource && moduleSnapshotsEqual(currentModules, reconciledModules)) {
      console.log(chalk.gray('\nConfig saved with no change: nothing to reconcile.'))
      console.log(
        chalk.gray(
          parked === undefined
            ? NOTHING_TO_RECONCILE_ROUTE
            : `The change staged earlier is still parked. ${parked.routes}`,
        ),
      )
      return
    }

    console.log(chalk.yellow('Config changed: applying it...'))

    const refs = snapshotMigrationRefs(cwd)

    const generation = await stage(say)
    if (generation === undefined) {
      restoreMigrationRefs(cwd, refs)
      return
    }
    reconciledSource = source
    const generatedModules = modulesGeneratedFrom(generation, currentModules)

    const planned = await planDatabaseUpdate(cwd, generation.prismaConfig, { dryRun: true })
    if (!planned.ok) {
      reconciledSource = undefined
      restoreMigrationRefs(cwd, refs)
      reportFailure((message) => console.error(chalk.red(message)), planned.failure.output)
      return
    }

    if (parksWithoutConsent(planned.plan)) {
      restoreMigrationRefs(cwd, refs)
      const why = planned.plan.destructive ? WHY_DATA_LOSS : WHY_ENVIRONMENT
      const change = park(planned.plan, generation, why)
      syncWatchedModules(generation.resolvedModules)
      reconciledModules = generatedModules
      announceParked(planned.plan, change, why)
      return
    }

    const applied = await planDatabaseUpdate(cwd, generation.prismaConfig)
    if (!applied.ok) {
      reconciledSource = undefined
      restoreMigrationRefs(cwd, refs)
      reportFailure((message) => console.error(chalk.red(message)), applied.failure.output)
      return
    }

    restoreRefsAfterReconcile(cwd, refs)
    const completedFailedPromote = promote(generation)
    syncWatchedModules(generation.resolvedModules)
    reconciledModules = generatedModules
    if (options.verbose === true) for (const line of describePlan(applied.plan)) say(line)
    console.log(chalk.green(summarisePlan(applied.plan)))
    if (completedFailedPromote) restartApp(say)
  }

  const onDatabaseUpdateRequest = async (
    requestedPlanId: string | undefined,
    requestedRenames: readonly string[],
    reply: ControlReply,
  ): Promise<void> => {
    const say = (message: string): void => {
      console.log(chalk.gray(message))
      reply.log(message)
    }

    const startedAt = filesystemNow(cwd)
    const refs = snapshotMigrationRefs(cwd)

    reconciledSource = undefined

    const generation = await stage(say)
    if (generation === undefined) {
      restoreMigrationRefs(cwd, refs)
      reply.finish(false, 'Nothing was staged: generation refused the current config.')
      return
    }

    const planned = await planDatabaseUpdate(cwd, generation.prismaConfig, { dryRun: true })
    if (!planned.ok) {
      restoreMigrationRefs(cwd, refs)
      reportFailure(say, planned.failure.output)
      reply.finish(false, 'The database is unchanged and nothing was promoted.')
      return
    }

    const id = planId(planned.plan)
    const change = parksWithoutConsent(planned.plan)
      ? park(planned.plan, generation, planned.plan.destructive ? WHY_DATA_LOSS : WHY_ENVIRONMENT)
      : undefined

    const refuse = (message: string): void => {
      restoreMigrationRefs(cwd, refs)
      fs.rmSync(stagingDir, { recursive: true, force: true })
      syncWatchedModules(generation.resolvedModules)
      reply.finish(false, message)
    }

    const renames = planned.plan.operations.length === 0 ? [] : requestedRenames
    let chosen = planned.plan
    if (renames.length > 0) {
      const renamed = await planDatabaseUpdate(cwd, generation.prismaConfig, {
        dryRun: true,
        renames,
      })
      if (!renamed.ok) {
        reportFailure(say, renamed.failure.output)
        refuse('The rename could not be planned, so nothing was applied.')
        return
      }
      chosen = renamed.plan
    }
    const chosenId = planId(chosen)
    const asksNothingNew =
      chosen.dataLoss.every((subject) => planned.plan.dataLoss.includes(subject)) &&
      chosen.accessChanges.every((subject) => planned.plan.accessChanges.includes(subject))
    const consented = requestedPlanId === chosenId || (requestedPlanId === id && asksNothingNew)

    if (chosen.destructive && !consented) {
      say(`${WHY_DATA_LOSS}:`)
      for (const line of describePlan(chosen)) say(line)
      say(`Plan id: ${chosenId}`)
      const routes =
        renames.length > 0 || change === undefined
          ? `To apply it with the rename: \`pnpm db:update --plan ${chosenId}${renames.map((rename) => ` --rename ${rename}`).join('')}\``
          : change.routes.trim()
      refuse(
        requestedPlanId === undefined
          ? `Destructive changes need the plan's id. ${routes}`
          : `Plan ${requestedPlanId} is not the current plan. ${routes}`,
      )
      return
    }

    const retryingPromote =
      planned.plan.operations.length === 0 && requestedPlanId === unpromotedPlanId

    if (requestedPlanId !== undefined && !consented && !retryingPromote) {
      if (planned.plan.operations.length > 0) {
        refuse(
          `Plan ${requestedPlanId} is not the current plan, so nothing was applied. To apply the config as it stands, run \`pnpm db:update\`.`,
        )
      } else if (unpromotedPlanId === undefined) {
        refuse(
          `Plan ${requestedPlanId} is no longer current: the database already matches the config, so nothing was applied.`,
        )
      } else {
        refuse(
          `Plan ${requestedPlanId} is not the plan whose promote failed, so nothing was applied. The generated files are still behind the database: run \`pnpm db:update\` to finish promoting them.`,
        )
      }
      return
    }

    if (changedSince([configPath, ...generation.resolvedModules], startedAt)) {
      refuse(
        'The config changed while this request was planning, so nothing was applied. Run the command again to plan from the config as it stands.',
      )
      return
    }

    const applied = await planDatabaseUpdate(cwd, generation.prismaConfig, {
      consent: chosen,
      renames,
    })
    if (!applied.ok) {
      restoreMigrationRefs(cwd, refs)
      reportFailure(say, applied.failure.output)
      reply.finish(false, 'The database is unchanged and nothing was promoted.')
      return
    }

    restoreRefsAfterReconcile(cwd, refs)
    let completedFailedPromote: boolean
    try {
      completedFailedPromote = promote(generation)
    } catch (error) {
      unpromotedPlanId ??= id
      throw error
    }
    syncWatchedModules(generation.resolvedModules)

    for (const line of describePlan(applied.plan)) say(line)

    if (applied.plan.destructive || renames.length > 0 || completedFailedPromote) restartApp(say)

    reply.finish(
      true,
      applied.plan.operations.length === 0 && !completedFailedPromote
        ? 'Nothing to apply: the database already matches the config.'
        : 'Applied, promoted.',
    )
  }

  const otherLoop = liveDevLoopPid(cwd)
  if (otherLoop !== undefined) {
    console.error(
      chalk.red(
        `Another \`opensaas dev\` (pid ${otherLoop}) is already running in this project. ` +
          'Stop that process before starting a new one.',
      ),
    )
    process.exitCode = 1
    return
  }

  try {
    if (findDatabaseConnection({ cwd })?.provenance === 'env') {
      if (
        connectionVariable !== undefined &&
        connectionFile !== undefined &&
        connectionFile !== '.env'
      ) {
        console.log(
          chalk.yellow(
            `⚠️  ${connectionVariable} from ${connectionFile}: using it — no dev database. Schema changes reach that database only with --yes; otherwise they are parked.\n`,
          ),
        )
      } else {
        console.log(
          chalk.gray(
            'DATABASE_URL is set: using it, and starting no dev database. Schema changes reach it only with --yes; otherwise they are parked.\n',
          ),
        )
      }
    } else {
      const { config, aliasWarnings } = await loadOpenSaasConfig(cwd, configPath)
      for (const warning of aliasWarnings) console.log(chalk.yellow(`⚠️  ${warning}`))

      const dataDir = path.join(cwd, DEV_DATABASE_DIR)
      fs.mkdirSync(path.dirname(dataDir), { recursive: true })

      loadedExtensions = declaredDevDatabaseExtensions(config)
      try {
        database = await startDevDatabase({
          cwd,
          dataDir,
          extensions: loadedExtensions,
        })
      } catch (error) {
        if (!(error instanceof DevDatabaseInUseError)) throw error
        console.error(
          chalk.red(
            `Another \`opensaas dev\` already holds the dev database (${DEV_DATABASE_DIR}). ` +
              'Stop that process before starting a new one.',
          ),
        )
        process.exitCode = 1
        return
      }
      process.env.OPENSAAS_DEV_DATABASE_STATE_FILE = database.stateFile
      console.log(chalk.green(`Dev database listening on ${database.url}\n`))
    }

    fs.rmSync(stagingDir, { recursive: true, force: true })
    clearHeldChange(cwd)

    reconciledSource = fs.readFileSync(configPath, 'utf-8')

    let parkedAtBoot = false
    if (!process.stdin.isTTY) {
      const say = (message: string): void => console.log(chalk.gray(message))
      const refs = snapshotMigrationRefs(cwd)
      const bootModules = snapshotModules(watchedModules)
      const withheldWarnings: string[] = []
      const staged = await stage(say, 'failures', (warning) => withheldWarnings.push(warning))
      if (interrupted) {
        process.exitCode = 1
        return
      }
      if (staged === undefined) {
        restoreMigrationRefs(cwd, refs)
        process.exitCode = 1
        return
      }
      const planned = await planDatabaseUpdate(cwd, staged.prismaConfig, { dryRun: true })
      restoreMigrationRefs(cwd, refs)
      if (planned.ok && planned.plan.destructive) {
        for (const warning of withheldWarnings) console.warn(warning)
        const hasPromotedBundle =
          fs.existsSync(staged.livePaths.contractJson) &&
          fs.existsSync(path.join(staged.livePaths.opensaasDir, 'context.ts'))
        if (!hasPromotedBundle) {
          console.log(chalk.yellow(`\n${WHY_DATA_LOSS}:\n`))
          for (const line of describePlan(planned.plan)) console.log(chalk.yellow(line))
          fs.rmSync(stagingDir, { recursive: true, force: true })
          console.error(
            chalk.red(
              '\nThere is no previously generated bundle to serve, so the app was not started. ' +
                'Revert the config change, or delete `.opensaas/dev-db` to start from an empty database.\n',
            ),
          )
          process.exitCode = 1
          return
        }
        parkedAtBoot = true
        announceParked(planned.plan, park(planned.plan, staged, WHY_DATA_LOSS), WHY_DATA_LOSS)
        watchedModules = staged.resolvedModules
        reconciledModules = modulesGeneratedFrom(staged, bootModules)
        fs.rmSync(stagingDir, { recursive: true, force: true })
        console.log(chalk.yellow('`--yes` does not consent to data loss.\n'))
      } else {
        fs.rmSync(stagingDir, { recursive: true, force: true })
      }
    }

    if (!parkedAtBoot) {
      let bootGeneration: GenerationResult
      try {
        bootGeneration = await generateCommand({ showNextSteps: false, ownedByLoop: true })
      } catch (error) {
        if (!(error instanceof GenerationFailedError)) throw error
        process.exitCode = 1
        return
      }

      watchedModules = bootGeneration.resolvedModules
      reconciledModules = snapshotModules(watchedModules)

      if (
        database === undefined &&
        !sessionConsent &&
        !(await consentToStartupPlan(cwd, bootGeneration))
      ) {
        process.exitCode = 1
        return
      }
      if (interrupted) {
        process.exitCode = 1
        return
      }

      if (!(await reconcile(cwd)) || interrupted) {
        process.exitCode = 1
        return
      }
    }

    watcher = chokidar.watch([configPath, ...watchedModules], {
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: CONFIG_WRITE_SETTLE_MS, pollInterval: 50 },
    })
    watcher.on('change', () => {
      queue = queue.then(onConfigChange).catch((error: unknown) => {
        reconciledSource = undefined
        reconciledModules = new Map()
        console.error(chalk.red('\nStaged reconcile failed:'), error)
      })
    })
    watcher.on('error', (error) => {
      console.error(chalk.red('\nWatcher error:'), error)
    })

    control = await startControlChannel(cwd, async (request, reply) => {
      await new Promise<void>((resolve) => {
        queue = queue
          .then(() => onDatabaseUpdateRequest(request.plan, request.renames ?? [], reply))
          .catch((error: unknown) => {
            reply.finish(false, error instanceof Error ? error.message : String(error))
          })
          .finally(resolve)
      })
    })

    console.log(chalk.gray(`Starting the app: ${appCommand.join(' ')}\n`))
    console.log(
      chalk.gray(
        watchedModules.length === 0
          ? 'Watching opensaas.config.ts. Press Ctrl+C to stop.\n'
          : `Watching opensaas.config.ts and ${watchedModules.length} imported module(s). ` +
              'Press Ctrl+C to stop.\n',
      ),
    )

    app = createAppRunner({ cwd, command: appCommand, devDatabase: database !== undefined })
    process.exitCode = await app.run()
  } finally {
    process.off('SIGINT', onSigint)
    process.off('SIGTERM', onSigterm)
    process.off('exit', onExit)
    if (app !== undefined) console.log(chalk.yellow('\nStopping dev mode...'))
    try {
      await stop()
    } finally {
      if (database !== undefined) {
        if (previousStateFile === undefined) delete process.env.OPENSAAS_DEV_DATABASE_STATE_FILE
        else process.env.OPENSAAS_DEV_DATABASE_STATE_FILE = previousStateFile
      }
    }
  }
}
