import * as path from 'path'
import * as fs from 'fs'
import chalk from 'chalk'
import ora from 'ora'
import {
  executeAfterGenerateHooks,
  executeBeforeGenerateHooks,
} from '@opensaas/stack-core/config/plugin-engine'
import {
  emitContract,
  seedExtensionContractSpaces,
  verifyExtensionSubpaths,
  writeContractModule,
  writePrismaConfig,
  writeTypes,
  writeLists,
  writeContext,
  projectDependsOnNext,
  writePluginTypes,
  writeProcedures,
  writeTables,
  resolveOutputPaths,
  stageWritePaths,
  STAGED_ROOT_PRISMA_CONFIG,
  ConfigLoadError,
  loadOpenSaasConfig,
  loadProjectEnvFile,
} from '../generator/index.js'
import { hasLiveDevLoop } from '../dev/control.js'
import type { ResolvedWritePaths } from '../generator/index.js'
import {
  OpenSaasConfig,
  assertRelationGraphAgrees,
  deriveContract,
  deriveGeneratedTables,
  findChainedNeeds,
  validateConfigFields,
  validateNeedsDeclarations,
  validateDatabaseConfig,
  validateRelations,
  validateAccessRules,
} from '@opensaas/stack-core'
import type {
  ChainedNeedsWarning,
  AccessRuleRefusal,
  ConfigRefusal,
  ContractData,
  EmittedContract,
  FieldConfigValidationError,
  NeedsClosureError,
} from '@opensaas/stack-core'

export function formatFieldValidationErrors(errors: FieldConfigValidationError[]): string {
  const lines = errors.map((error) => {
    const spelling =
      error.missingMember === 'outputType' ? error.missingMember : `${error.missingMember}()`
    return `  • ${error.listKey}.${error.fieldKey} (type "${error.fieldType}") is missing ${spelling}`
  })

  return [
    `${errors.length} field(s) do not satisfy the self-containment contract:`,
    ...lines,
    '',
    'Each field builder must declare getContractField and getZodSchema (a relationship',
    'only the former), plus outputType when it has no single column to be typed from —',
    'a virtual field, or one spanning several columns — and assembleColumns on a field',
    'spanning several columns, so the generator can produce the contract and types',
    'without inspecting field internals.',
  ].join('\n')
}

/**
 * Format `needs` declaration errors (ADR-0025) into a friendly, multi-line
 * message — an entry naming nothing on the list or naming a computed field,
 * or a declaration on a field with no hook to consume it — each naming the
 * offending field.
 */
export function formatNeedsClosureErrors(errors: NeedsClosureError[]): string {
  const lines = errors.map((error) => `  • ${error.message}`)

  return [`${errors.length} field(s) declare an unsatisfiable \`needs\`:`, ...lines].join('\n')
}

/** Format array-form `needs` chains that stop at one hop (ADR-0085), each with its replacement. */
export function formatChainedNeedsWarnings(warnings: ChainedNeedsWarning[]): string {
  const lines = warnings.map((warning) => `  • ${warning.message}`)

  return [`${warnings.length} array-form \`needs\` may chain past one hop:`, ...lines].join('\n')
}

/**
 * Format config-surface refusals (ADR-0040, ADR-0048, ADR-0049, ADR-0064)
 * into a friendly, multi-line message, each naming the list, the entry and
 * the fix.
 */
export function formatConfigRefusals(refusals: ConfigRefusal[]): string {
  const lines = refusals.map((refusal) => `  • ${refusal.message}`)

  return [`${refusals.length} config declaration(s) the contract cannot carry:`, ...lines].join(
    '\n',
  )
}

/** Format the access rules a config leaves undecided (ADR-0105), each with the list, the field and the fix. */
export function formatAccessRuleRefusals(refusals: AccessRuleRefusal[]): string {
  const lines = refusals.map((refusal) => `  • ${refusal.message}`)

  return [`${refusals.length} field(s) need an access rule:`, ...lines].join('\n')
}

/**
 * A refusal generation has already reported in full. Always thrown, never
 * exited past: `opensaas generate` catches it at the CLI entry point and
 * exits, and the dev loop catches it and keeps serving.
 */
export class GenerationFailedError extends Error {
  constructor(
    message: string,
    readonly resolvedModules: string[] = [],
  ) {
    super(message)
    this.name = 'GenerationFailedError'
  }
}

/** How much a successful generation prints. A refusal or a failure is always printed in full. */
export type GenerationOutput = 'steps' | 'warnings' | 'failures'

interface GenerationStep {
  text: string
  succeed(message: string): void
  fail(message: string): void
}

interface GenerationReporter {
  start(text: string): GenerationStep
  say(message: string): void
  warn(...message: string[]): void
}

function reporterFor(
  output: GenerationOutput,
  onWithheldWarning: ((warning: string) => void) | undefined,
): GenerationReporter {
  const showsSteps = output === 'steps'
  return {
    start: (text) =>
      showsSteps
        ? ora(text).start()
        : { text, succeed: () => {}, fail: (message) => void ora().fail(message) },
    say: (message) => {
      if (showsSteps) console.log(message)
    },
    warn: (...message) => {
      if (output === 'failures') onWithheldWarning?.(message.join(' '))
      else console.warn(...message)
    },
  }
}

/** Options for {@link generateCommand}. */
export interface GenerateCommandOptions {
  /**
   * What a successful generation prints: every step, only its warnings, or
   * nothing. Defaults to `'steps'`.
   */
  output?: GenerationOutput
  /** Receives each warning that `output: 'failures'` keeps from being printed. */
  onWithheldWarning?: (warning: string) => void
  /**
   * Write the Contract module, its emitted artifacts and the bundle under this
   * directory instead of their resolved homes, so a generation can be planned
   * against the database before the app is allowed to load it (ADR-0063). The
   * project-root `prisma.config.ts` is held back with them, and promoted with
   * them.
   */
  stagingDir?: string
  /** Print the standalone "Next steps" hint. Defaults to true; the dev loop turns it off. */
  showNextSteps?: boolean
  /**
   * Runs on the resolved config before anything is written. Throwing refuses
   * the generation by that message, so the dev loop can turn away a config the
   * running Dev database cannot carry without touching the live tree.
   */
  checkConfig?: (config: OpenSaasConfig) => void
  /** Set by the dev loop's own boot generation, which is exempt from the live-loop refusal. */
  ownedByLoop?: boolean
}

/** Where one generation put its files, and how to point Prisma at them. */
export interface GenerationResult {
  /** Absolute path of every file this generation wrote. */
  paths: ResolvedWritePaths
  /**
   * Where those files belong — the same set as `paths` unless the generation
   * was staged, in which case this is what promoting it writes over.
   */
  livePaths: ResolvedWritePaths
  /** The Prisma config a CLI command must read to see this generation. */
  prismaConfig: string
  /** Absolute paths of every project-local module the config imported (#1414). */
  resolvedModules: string[]
}

/**
 * Signals failure by throwing {@link GenerationFailedError} — never by
 * exiting the process — so a caller with something to keep alive (the dev
 * loop, holding an open database and app child) can clean up before
 * deciding how to fail. `opensaas generate`, the CLI entry point, is the one
 * caller that owns the whole process and translates the throw into an exit.
 */
export async function generateCommand(
  options: GenerateCommandOptions = {},
): Promise<GenerationResult> {
  const report = reporterFor(options.output ?? 'steps', options.onWithheldWarning)
  report.say(chalk.bold('\n🚀 OpenSaas Generator\n'))

  const cwd = process.cwd()
  const configPath = path.join(cwd, 'opensaas.config.ts')

  if (!fs.existsSync(configPath)) {
    console.error(chalk.red('❌ Error: opensaas.config.ts not found in current directory'))
    console.error(chalk.gray('   Please run this command from your project root'))
    throw new GenerationFailedError('opensaas.config.ts not found')
  }

  if (options.stagingDir === undefined && !options.ownedByLoop && hasLiveDevLoop(cwd)) {
    const message =
      '`opensaas dev` is running for this project and owns generation; save the config to let it regenerate, or run `opensaas db update` to apply a parked change. If no loop is running, delete .opensaas/dev-loop.json.'
    console.error(chalk.red('❌ Error:'), message)
    throw new GenerationFailedError(message)
  }

  loadProjectEnvFile(cwd)

  const spinner = report.start('Loading configuration...')

  try {
    const {
      config: loaded,
      aliasWarnings,
      resolvedModules,
    } = await loadOpenSaasConfig(cwd, configPath)
    let config: OpenSaasConfig = loaded

    if (config.plugins && config.plugins.length > 0) {
      spinner.text = `Loading configuration with ${config.plugins.length} plugin(s)...`
    }

    spinner.succeed(chalk.green('Configuration loaded'))
    for (const warning of aliasWarnings) {
      report.warn(chalk.yellow(`⚠️  ${warning}`))
    }

    if (config.plugins && config.plugins.length > 0) {
      const pluginSpinner = report.start('Running plugin beforeGenerate hooks...')

      try {
        config = await executeBeforeGenerateHooks(config)
        pluginSpinner.succeed(chalk.green('Plugin beforeGenerate hooks complete'))
      } catch (err) {
        pluginSpinner.fail(chalk.red('Plugin beforeGenerate hooks failed'))
        throw err
      }
    }

    const validationSpinner = report.start('Validating field configuration...')
    const fieldErrors = validateConfigFields(config)
    if (fieldErrors.length > 0) {
      validationSpinner.fail(chalk.red('Field configuration invalid'))
      console.error(chalk.red('\n❌ Error:'), formatFieldValidationErrors(fieldErrors))
      throw new GenerationFailedError('field configuration invalid')
    }
    validationSpinner.succeed(chalk.green('Field configuration valid'))

    const needsSpinner = report.start('Validating declared dependencies...')
    const needsErrors = validateNeedsDeclarations(config)
    if (needsErrors.length > 0) {
      needsSpinner.fail(chalk.red('Declared dependencies invalid'))
      console.error(chalk.red('\n❌ Error:'), formatNeedsClosureErrors(needsErrors))
      throw new GenerationFailedError('declared dependencies invalid')
    }
    needsSpinner.succeed(chalk.green('Declared dependencies valid'))

    const surfaceSpinner = report.start('Validating config surface...')
    const refusals = [...validateDatabaseConfig(config), ...validateRelations(config)]
    if (refusals.length > 0) {
      surfaceSpinner.fail(chalk.red('Config surface invalid'))
      console.error(chalk.red('\n❌ Error:'), formatConfigRefusals(refusals))
      throw new GenerationFailedError('config surface invalid')
    }
    surfaceSpinner.succeed(chalk.green('Config surface valid'))

    const accessSpinner = report.start('Checking access rules...')
    const accessRefusals = await validateAccessRules(config)
    if (accessRefusals.length > 0) {
      accessSpinner.fail(chalk.red('Access rules undecided'))
      console.error(chalk.red('\n❌ Error:'), formatAccessRuleRefusals(accessRefusals))
      throw new GenerationFailedError('access rules undecided')
    }
    accessSpinner.succeed(chalk.green('Access rules checked'))

    const chainedNeeds = findChainedNeeds(config)
    if (chainedNeeds.length > 0) {
      report.warn(chalk.yellow('\n⚠️  Warning:'), formatChainedNeedsWarnings(chainedNeeds))
    }

    const deriveSpinner = report.start('Deriving the contract...')
    let contractData: ContractData
    try {
      contractData = deriveContract(config)
      deriveSpinner.succeed(chalk.green('Contract derived'))
    } catch (err) {
      deriveSpinner.fail(chalk.red('Failed to derive the contract'))
      console.error(chalk.red('\n❌ Error:'), err instanceof Error ? err.message : String(err))
      throw new GenerationFailedError('contract derivation failed')
    }

    const packSpinner = report.start('Resolving declared extension packs...')
    try {
      verifyExtensionSubpaths(cwd, contractData)
      packSpinner.succeed(chalk.green('Declared extension packs resolved'))
    } catch (err) {
      packSpinner.fail(chalk.red('Declared extension pack unresolvable'))
      console.error(chalk.red('\n❌ Error:'), err instanceof Error ? err.message : String(err))
      throw new GenerationFailedError('declared extension pack unresolvable')
    }

    try {
      options.checkConfig?.(config)
    } catch (err) {
      throw new GenerationFailedError(err instanceof Error ? err.message : String(err))
    }

    const { paths: resolved, crossReferences } = resolveOutputPaths(
      cwd,
      config.output,
      config.opensaasPath,
    )
    const staging = options.stagingDir
    const paths = staging === undefined ? resolved : stageWritePaths(resolved, staging)

    const generatorSpinner = report.start('Writing the Contract module and prisma.config.ts...')
    try {
      writeContractModule(contractData, paths.contractModule)
      if (staging === undefined) {
        writePrismaConfig(contractData, resolved.prismaConfig, {
          contractModule: crossReferences.prismaConfigContract,
          outputDir: crossReferences.prismaConfigOutput,
        })
      } else {
        writePrismaConfig(contractData, path.join(staging, STAGED_ROOT_PRISMA_CONFIG), {
          contractModule: crossReferences.prismaConfigContract,
          outputDir: crossReferences.prismaConfigOutput,
        })

        writePrismaConfig(contractData, paths.prismaConfig, {
          contractModule: paths.contractModule,
          outputDir: paths.contractDir,
          migrationsDir: path.join(cwd, 'migrations'),
          envDir: cwd,
        })
      }

      generatorSpinner.succeed(chalk.green('Contract module written'))
      report.say(chalk.green('✅ Contract module generated'))
      report.say(chalk.green('✅ Prisma config generated'))
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      generatorSpinner.fail(chalk.red('Failed to write the Contract module'))
      console.error(chalk.red('\n❌ Error:'), err.message)
      if (err.stack) {
        console.error(chalk.gray('\n' + err.stack))
      }
      throw new GenerationFailedError('the Contract module was not written')
    }

    const generatedTables = deriveGeneratedTables(config, contractData)

    const bundleSpinner = report.start('Generating the bundle...')
    try {
      writeTypes(
        config,
        paths.types,
        generatedTables.dependencies,
        crossReferences.contractJsonImport,
      )
      writeLists(config, paths.lists, generatedTables.dependencies)
      writeTables(generatedTables, paths.tables)
      writeContext(
        config,
        contractData,
        paths.context,
        {
          configImport: crossReferences.configImport,
          contractJsonImport: crossReferences.contractJsonImport,
        },
        { next: projectDependsOnNext(cwd) },
      )
      writePluginTypes(config, paths.pluginTypes)
      writeProcedures(paths.procedures)

      bundleSpinner.succeed(chalk.green('Bundle generation complete'))
      report.say(chalk.green('✅ TypeScript types generated'))
      report.say(chalk.green('✅ Lists namespace generated'))
      report.say(chalk.green('✅ Dependency-set table and constraint map generated'))
      report.say(chalk.green('✅ Context factory generated'))
      report.say(chalk.green('✅ Plugin types generated'))
      report.say(chalk.green('✅ Procedure builder generated'))

      if (config.plugins && config.plugins.length > 0) {
        const afterGenSpinner = report.start('Running plugin afterGenerate hooks...')

        try {
          const generatedFiles = {
            contractModule: fs.readFileSync(paths.contractModule, 'utf-8'),
            types: fs.readFileSync(paths.types, 'utf-8'),
            context: fs.readFileSync(paths.context, 'utf-8'),
          }

          const modifiedFiles = await executeAfterGenerateHooks(config, generatedFiles)

          if (modifiedFiles.contractModule !== generatedFiles.contractModule) {
            fs.writeFileSync(paths.contractModule, modifiedFiles.contractModule)
          }
          if (modifiedFiles.types !== generatedFiles.types) {
            fs.writeFileSync(paths.types, modifiedFiles.types)
          }
          if (modifiedFiles.context !== generatedFiles.context) {
            fs.writeFileSync(paths.context, modifiedFiles.context)
          }

          for (const [filename, content] of Object.entries(modifiedFiles)) {
            if (!['contractModule', 'types', 'context'].includes(filename)) {
              const filePath = path.join(paths.opensaasDir, filename)
              fs.writeFileSync(filePath, content)
              report.say(chalk.green(`✅ Plugin generated: ${filename}`))
            }
          }

          afterGenSpinner.succeed(chalk.green('Plugin afterGenerate hooks complete'))
        } catch (err) {
          afterGenSpinner.fail(chalk.red('Plugin afterGenerate hooks failed'))
          throw err
        }
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      bundleSpinner.fail(chalk.red('Failed to generate the bundle'))
      console.error(chalk.red('\n❌ Error:'), err.message)
      if (err.stack) {
        console.error(chalk.gray('\n' + err.stack))
      }
      throw new GenerationFailedError('bundle generation failed')
    }

    const seedSpinner = report.start('Seeding extension contract spaces...')
    try {
      const { seeded } = await seedExtensionContractSpaces(cwd, contractData)
      seedSpinner.succeed(chalk.green('Extension contract spaces seeded'))
      for (const space of seeded) {
        report.say(chalk.green(`✅ ${space.pack}: migrations/${space.spaceId} ${space.action}`))
      }
    } catch (err) {
      seedSpinner.fail(chalk.red('Failed to seed extension contract spaces'))
      console.error(chalk.red('\n❌ Error:'), err instanceof Error ? err.message : String(err))
      throw new GenerationFailedError('extension contract spaces were not seeded')
    }

    const emitSpinner = report.start('Emitting contract artifacts...')
    try {
      await emitContract(
        cwd,
        staging === undefined
          ? undefined
          : { configPath: paths.prismaConfig, outputPath: paths.contractDir },
      )
      emitSpinner.succeed(chalk.green('Contract artifacts emitted'))
      report.say(chalk.green(`✅ ${path.relative(cwd, paths.contractJson)} emitted`))
      report.say(chalk.green(`✅ ${path.relative(cwd, paths.contractTypes)} emitted`))
    } catch (err) {
      emitSpinner.fail(chalk.red('Failed to emit contract artifacts'))
      console.error(chalk.red('\n❌ Error:'), err instanceof Error ? err.message : String(err))
      throw new GenerationFailedError('contract emission failed')
    }

    let emitted: EmittedContract
    try {
      emitted = JSON.parse(fs.readFileSync(paths.contractJson, 'utf-8'))
    } catch (err) {
      console.error(
        chalk.red('\n❌ Error:'),
        `Could not read the emitted contract at ${path.relative(cwd, paths.contractJson)}. ` +
          '`prisma contract emit` reported success, so it wrote its artifacts elsewhere or ' +
          'wrote them unparseably.',
      )
      console.error(chalk.gray(err instanceof Error ? err.message : String(err)))
      throw new GenerationFailedError('the emitted contract could not be read')
    }

    const agreementSpinner = report.start('Checking the emitted relation graph...')
    try {
      assertRelationGraphAgrees(contractData, emitted)
      agreementSpinner.succeed(chalk.green('Emitted relation graph agrees with the config'))
    } catch (err) {
      agreementSpinner.fail(chalk.red('Emitted relation graph disagrees with the config'))
      console.error(chalk.red('\n❌ Error:'), err instanceof Error ? err.message : String(err))
      throw new GenerationFailedError('the emitted relation graph disagrees with the config')
    }

    report.say(chalk.bold('\n✨ Generation complete!\n'))
    if (staging === undefined && options.showNextSteps !== false) {
      report.say(chalk.gray('Next steps:'))
      report.say(chalk.gray('  1. Commit prisma/contract.json and prisma/contract.d.ts'))
      report.say(chalk.gray('  2. Run: pnpm dev (or pnpm db:update while dev is running)'))
      report.say(chalk.gray('  3. Start using your generated types!\n'))
    }

    return { paths, livePaths: resolved, prismaConfig: paths.prismaConfig, resolvedModules }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } catch (error: any) {
    if (error instanceof GenerationFailedError) throw error
    spinner.fail(chalk.red('Generation failed'))
    console.error(chalk.red('\n❌ Error:'), error.message)
    if (error.stack) {
      console.error(chalk.gray('\n' + error.stack))
    }
    throw new GenerationFailedError(
      error.message,
      error instanceof ConfigLoadError ? error.resolvedModules : [],
    )
  }
}
