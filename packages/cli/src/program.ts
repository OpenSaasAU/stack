import { readFileSync } from 'node:fs'
import { Command } from 'commander'
import { generateCommand, GenerationFailedError } from './commands/generate.js'
import { initCommand } from './commands/init.js'
import { devCommand } from './commands/dev.js'
import { createDbCommand } from './commands/db.js'
import { createMCPCommand } from './commands/mcp.js'
import { createMigrateCommand } from './commands/migrate.js'
import { createGraphCommand } from './commands/graph.js'
import { createRulesCommand } from './commands/rules.js'
import { createScenariosCommand } from './commands/scenarios.js'

const manifest: { version: string } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf-8'),
)

const program = new Command()

program.name('opensaas').description('OpenSaas Stack CLI').version(manifest.version)

program
  .command('generate')
  .description('Generate the database contract and TypeScript types from opensaas.config.ts')
  .action(async () => {
    try {
      await generateCommand()
    } catch (error) {
      if (!(error instanceof GenerationFailedError)) throw error
      process.exit(1)
    }
  })

program
  .command('init [project-name]')
  .description('Create a new OpenSaas project (delegates to create-opensaas-app)')
  .option('--with-auth', 'Include authentication (Better-auth)')
  .allowUnknownOption()
  .action(async (projectName, options) => {
    const args = []
    if (projectName) args.push(projectName)
    if (options.withAuth) args.push('--with-auth')
    await initCommand(args)
  })

program
  .command('dev')
  .description('Start the dev database, generate, reconcile the schema and run the app')
  .argument('[command...]', 'App command to run instead of `next dev`, after `--`')
  .option(
    '--yes',
    'Apply schema changes, at startup and on every config save, to a database named by DATABASE_URL without stopping',
  )
  .option('--verbose', 'Print every generation step and statement on each config save')
  .action(async (command: string[], options: { yes?: boolean; verbose?: boolean }) => {
    await devCommand({ appCommand: command, yes: options.yes, verbose: options.verbose })
  })

program.addCommand(createDbCommand())

program.addCommand(createMCPCommand())

program.addCommand(createMigrateCommand())

program.addCommand(createGraphCommand())

program.addCommand(createRulesCommand())

program.addCommand(createScenariosCommand())

program.parse()
