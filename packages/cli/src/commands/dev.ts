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

/**
 * How long the config file must sit unwritten before a save counts as one
 * save. `fs.writeFileSync` truncates then writes, which Linux inotify can
 * deliver as two change events; macOS FSEvents coalesces them. The loop pays
 * this much latency on every save before it reacts.
 */
const CONFIG_WRITE_SETTLE_MS = 200

const DEFAULT_APP_COMMAND = ['next', 'dev'] as const

/**
 * What to do with a save the loop skipped. The guard compares bytes — the
 * config's own, and every module it resolved as of the last generation
 * (#1414) — so the only save this route is for is a deliberate retry of the
 * exact bytes the loop already has: after a reconcile that failed.
 */
const NOTHING_TO_RECONCILE_ROUTE =
  'To regenerate and reconcile anyway — after a failed reconcile — run `pnpm db:update` ' +
  '(`opensaas db update`) in another terminal.\n'

/** How a parked destructive change is applied, named wherever one is waiting. */
const parkedRoute = (id: string): string =>
  `To apply it, run \`pnpm db:update --plan ${id}\` in another terminal.\n`

/** The Dev database's data directory, inside the Generated bundle (ADR-0063). */
const DEV_DATABASE_DIR = path.join('.opensaas', 'dev-db')

/**
 * What a declared extension pack needs loaded into the Dev database's PGlite,
 * keyed by both the binding name a config gives it and the package it comes
 * from. A pack with nothing to load has no entry.
 */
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

  // Interactive, so a destructive plan reaches the user as Prisma's own
  // consent prompt rather than failing or applying unasked — the loop goes no
  // further until that is answered (ADR-0063).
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

  /** The id of the plan the watcher printed and parked, for the no-change message to repeat. */
  let parkedPlanId: string | undefined
  /** The plan a `db update` applied but could not promote: the database is ahead of the bundle. */
  let unpromotedPlanId: string | undefined
  /** One reconcile at a time: a burst of writes must not race itself. */
  let queue = Promise.resolve()
  /**
   * The config source the loop has already generated from, held only while a
   * reconcile that ran to a promote or a deliberate park stands behind it.
   * Everything the loop emits is derived from these bytes, so a save that
   * reproduces them has nothing to reconcile — and promoting a fresh
   * generation over the live bundle on the strength of one would rewrite files
   * the user did not change.
   *
   * Compared as bytes, not as meaning: a reformat or a comment tweak reconciles
   * and promotes in full. That is the safe direction — this must never skip a
   * save that changed something — and comparing generated output instead would
   * make the guard depend on every generator and plugin `afterGenerate` being
   * byte-deterministic, which nothing enforces.
   *
   * A module the config imports is covered the same way, through
   * {@link reconciledModules} below (#1414).
   */
  let reconciledSource: string | undefined

  /**
   * The project-local modules the config imported as of the last generation
   * the loop ran from — the paths the watcher adds beside `opensaas.config.ts`
   * itself, so an edit inside a split config lands the same way an edit to
   * the config file does.
   */
  let watchedModules: string[] = []

  /**
   * The bytes of every module in {@link watchedModules} as the watcher last read
   * them around a generation — `null` for one that could not be read (deleted
   * mid-session). Paired with `reconciledSource` to decide whether a watcher
   * event has anything new to reconcile: a save that reproduces both is the race
   * #1260 closed, still closed here because the two are compared as bytes, never
   * as generated output. Only that skip reads it: it is not a record of what a
   * generation read, and `db update` never consults it.
   */
  let reconciledModules: Map<string, string | null> = new Map()

  /** Reads each path's current bytes, `null` for one that cannot be read. */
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

  /**
   * The bytes the watcher's skip compares a later save with: `before`, read ahead
   * of a generation, for every module already in the graph, so an edit landing
   * while it generates or plans still reads as unreconciled. A module the
   * generation newly reached had no earlier read, so its bytes are read here,
   * which may be after generation read it.
   */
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

  /** Reconciles the watcher's set with a fresh `resolvedModules` list. */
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

  // `process.exit` skips `finally`, so this listener is the only shutdown left
  // on that path, and it is confined to what can be done synchronously:
  // orphan neither the app child nor the files pointing other processes at a
  // loop and a database that are about to disappear.
  const onExit = (): void => {
    app?.kill('SIGTERM')
    control?.clearFile()
    if (database !== undefined) fs.rmSync(database.stateFile, { force: true })
  }

  // Registered before the database starts: Ctrl-C at Prisma's consent prompt
  // is the natural way to decline a destructive plan, and default SIGINT
  // handling would kill this process with PGlite still open.
  process.once('SIGINT', onSigint)
  process.once('SIGTERM', onSigterm)
  process.once('exit', onExit)

  /** How the loop reports that it could not get as far as a staged generation. */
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

  /**
   * Generates into staging. The app keeps running on the contract it has if
   * this refuses — a half-saved config must not take the loop down with it.
   */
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

  /** Returns whether this finished a promote that failed after its apply landed. */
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

    // Inside the refusal this file already has: a config removed or renamed
    // between the watcher event and this read is a config the loop cannot
    // stage from, which is what that refusal says.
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

    // Before staging, not after: generation seeds each declared pack's
    // extension contract space into the project's own `migrations/`, so a
    // snapshot taken afterwards restores the post-seed refs rather than the
    // ones the loop found.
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
      // Only now, not right after staging: a rejected generation must never
      // have already moved the live watch onto its module graph — the bundle
      // and the database are still the previous generation's until this one
      // is at least parked.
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

    // Always from disk, so a plan id is only ever compared with what the config
    // wants now. What the watcher last saw says nothing about this generation,
    // so its next event reconciles rather than skips.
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

    // The apply already landed, so the plan is empty and its id can no longer
    // match; what is left to do is the promote that failed.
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

    // Only ever refuses: the id check above is what makes a plan valid. This
    // catches a save between the start of the request and here, whatever
    // generation happened to read. `resolvedModules` comes from this request's
    // own load, so it includes a module only this request reached.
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

      // PGlite's own `mkdir` of the data directory is not recursive, so the
      // Generated bundle directory has to exist before it runs.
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

    // Read before generating, so an edit landing during startup leaves bytes
    // the watcher will not recognise as already reconciled.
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

      // Read as soon as generation names them, same reasoning as reconciledSource
      // above: `reconcile()` below is interactive and can sit at a destructive
      // plan's consent prompt indefinitely, and an edit to a watched module made
      // while it waits must not be mistaken for one already reconciled.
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

    // Armed only now: `queue` serialises reconciles against each other, not
    // against this startup generate and reconcile, so a save landing earlier
    // would run a second `db update` against the same database concurrently.
    watcher = chokidar.watch([configPath, ...watchedModules], {
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: CONFIG_WRITE_SETTLE_MS, pollInterval: 50 },
    })
    watcher.on('change', () => {
      queue = queue.then(onConfigChange).catch((error: unknown) => {
        // Whatever threw, it was not a promote and not a park, so the bytes it
        // was working from have not reached the database or the live bundle.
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
