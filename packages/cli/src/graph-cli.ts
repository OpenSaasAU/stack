import { readFileSync } from 'node:fs'
import { Command } from 'commander'
import { createGraphCommand } from './commands/graph.js'
import { createRulesCommand } from './commands/rules.js'
import { createScenariosCommand } from './commands/scenarios.js'

export async function runGraphCli(argv: string[]): Promise<void> {
  const manifest: { version: string } = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf-8'),
  )
  const program = new Command()
  program.name('opensaas').description('OpenSaas Stack CLI').version(manifest.version)
  program.addCommand(createGraphCommand())
  program.addCommand(createRulesCommand())
  program.addCommand(createScenariosCommand())
  await program.parseAsync(argv)
}
