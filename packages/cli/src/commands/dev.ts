import * as fs from 'fs'
import * as path from 'path'
import chalk from 'chalk'
import chokidar, { type FSWatcher } from 'chokidar'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { connectionStringFault, findDatabaseConnection } from '@opensaas/stack-core/internal'
import {
  DevDatabaseInUseError,
  startDevDatabase,
  type DevDatabase,
  type DevDatabaseExtension,
} from '@opensaas/stack-core/dev-database'
import { generateCommand, GenerationFailedError, type GenerationResult } from './generate.js'
import { loadOpenSaasConfig, loadProjectEnvFile, runPrismaCli } from '../generator/index.js'
import { createAppRunner, type AppRunner } from '../dev/app-runner.js'
import {
  liveDevLoopPid,
  startControlChannel,
  type ControlChannel,
  type ControlReply,
} from '../dev/control.js'
import {
  changedSince,
  describePlan,
  filesystemNow,
  planId,
  planDatabaseUpdate,
  promoteStagedGeneration,
  restoreMigrationRefs,
  restoreRefsAfterReconcile,
  snapshotMigrationRefs,
  STAGING_DIR,
} from '../dev/staged-reconcile.js'

const CONFIG_WRITE_SETTLE_MS = 200

const DEFAULT_APP_COMMAND = ['next', 'dev'] as const

const NOTHING_TO_RECONCILE_ROUTE =
  'To regenerate and reconcile anyway — after a failed reconcile — run `pnpm db:update` ' +
  '(`opensaas db update`) in another terminal.\n'

const parkedRoute = (id: string): string =>
  `To apply it, run \`pnpm db:update --plan ${id}\` in another terminal.\n`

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
  const run = await runPrismaCli(cwd, ['db', 'update'], 'interactive')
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

  let parkedPlanId: string | undefined
  let unpromotedPlanId: string | undefined
  let queue = Promise.resolve()
  let reconciledSource: string | undefined

  let watchedModules: string[] = []

  let reconciledModules: Map<string, string | null> = new Map()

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

  const stage = async (say: (message: string) => void): Promise<GenerationResult | undefined> => {
    parkedPlanId = undefined
    fs.rmSync(stagingDir, { recursive: true, force: true })
    try {
      return await generateCommand({
        stagingDir,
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
    parkedPlanId = undefined
    const completedFailedPromote = unpromotedPlanId !== undefined
    unpromotedPlanId = undefined
    return completedFailedPromote
  }

  const restartApp = (say: (message: string) => void): void => {
    say('Restarting the app: a client cached across a reload would query the dropped column.')
    app?.restart()
  }

  const reportFailure = (say: (message: string) => void, output: string): void => {
    say('prisma db update did not apply. Nothing was promoted.')
    const trimmed = output.trim()
    if (trimmed.length > 0) say(trimmed)
  }

  const sessionConsent = options.yes === true || process.env.OPENSAAS_DEV_YES === '1'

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
          parkedPlanId === undefined
            ? NOTHING_TO_RECONCILE_ROUTE
            : `The change staged earlier is still parked. ${parkedRoute(parkedPlanId)}`,
        ),
      )
      return
    }

    console.log(chalk.yellow('\nConfig changed: staging the new contract...\n'))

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

    const unconsentedEnvChange =
      database === undefined && !sessionConsent && planned.plan.operations.length > 0
    if (planned.plan.destructive || unconsentedEnvChange) {
      restoreMigrationRefs(cwd, refs)
      const id = planId(planned.plan)
      parkedPlanId = id
      syncWatchedModules(generation.resolvedModules)
      reconciledModules = generatedModules
      console.log(
        chalk.yellow(
          planned.plan.destructive
            ? '\nThis change would destroy data, so it was not applied:\n'
            : '\nThe database came from the environment and would change, so nothing was applied:\n',
        ),
      )
      for (const line of describePlan(planned.plan)) console.log(chalk.yellow(line))
      console.log(chalk.yellow(`\nPlan id: ${id}`))
      console.log(chalk.yellow(`\nThe app keeps serving the previous schema. ${parkedRoute(id)}`))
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
    console.log(chalk.green('\nDatabase updated and the new contract promoted.\n'))
    if (completedFailedPromote) restartApp(say)
  }

  const onDatabaseUpdateRequest = async (
    requestedPlanId: string | undefined,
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

    const refuse = (message: string): void => {
      restoreMigrationRefs(cwd, refs)
      fs.rmSync(stagingDir, { recursive: true, force: true })
      syncWatchedModules(generation.resolvedModules)
      reply.finish(false, message)
    }

    if (planned.plan.destructive && requestedPlanId !== id) {
      say('This change would destroy data, so it was not applied:')
      for (const line of describePlan(planned.plan)) say(line)
      say(`Plan id: ${id}`)
      refuse(
        requestedPlanId === undefined
          ? `Destructive changes need the plan's id. ${parkedRoute(id).trim()}`
          : `Plan ${requestedPlanId} is not the current plan. ${parkedRoute(id).trim()}`,
      )
      return
    }

    const retryingPromote =
      planned.plan.operations.length === 0 && requestedPlanId === unpromotedPlanId

    if (requestedPlanId !== undefined && requestedPlanId !== id && !retryingPromote) {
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
      consent: planned.plan,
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

    if (applied.plan.destructive || completedFailedPromote) restartApp(say)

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

    reconciledSource = fs.readFileSync(configPath, 'utf-8')

    let parkedAtBoot = false
    if (!process.stdin.isTTY) {
      const say = (message: string): void => console.log(chalk.gray(message))
      const refs = snapshotMigrationRefs(cwd)
      const bootModules = snapshotModules(watchedModules)
      const staged = await stage(say)
      if (interrupted) {
        process.exitCode = 1
        return
      }
      if (staged !== undefined) {
        const planned = await planDatabaseUpdate(cwd, staged.prismaConfig, { dryRun: true })
        restoreMigrationRefs(cwd, refs)
        if (planned.ok && planned.plan.destructive) {
          const id = planId(planned.plan)
          console.log(chalk.yellow('\nThis change would destroy data, so it was not applied:\n'))
          for (const line of describePlan(planned.plan)) console.log(chalk.yellow(line))
          console.log(chalk.yellow(`\nPlan id: ${id}`))
          const hasPromotedBundle =
            fs.existsSync(staged.livePaths.contractJson) &&
            fs.existsSync(path.join(staged.livePaths.opensaasDir, 'context.ts'))
          if (!hasPromotedBundle) {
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
          parkedPlanId = id
          watchedModules = staged.resolvedModules
          reconciledModules = modulesGeneratedFrom(staged, bootModules)
          fs.rmSync(stagingDir, { recursive: true, force: true })
          console.log(
            chalk.yellow(
              `\nThe app starts on the previous schema. ${parkedRoute(id)}` +
                '`--yes` does not consent to data loss.\n',
            ),
          )
        } else {
          fs.rmSync(stagingDir, { recursive: true, force: true })
        }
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
          .then(() => onDatabaseUpdateRequest(request.plan, reply))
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
