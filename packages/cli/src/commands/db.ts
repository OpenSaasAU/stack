import { Command } from 'commander'
import chalk from 'chalk'
import { dbPlanCommand } from './db-plan.js'
import { DevLoopUnreachableError, NoDevLoopError, requestDatabaseUpdate } from '../dev/control.js'

/** Options for {@link dbUpdateCommand}. */
export interface DbUpdateCommandOptions {
  /** The id of the destructive plan the loop printed; it is the consent to apply it. */
  plan?: string
  /** Fields or lists to rename instead of dropping, each `List.old:List.new`. */
  rename?: string[]
}

/**
 * `opensaas db update` — what `pnpm db:update` points at.
 *
 * The reconcile itself runs inside the `opensaas dev` loop: it holds the Dev
 * database's data directory, the staged generation and the app child, so this
 * command opens no connection of its own. It hands the loop the plan id and
 * prints what the loop reports (ADR-0063).
 *
 * @example
 * ```bash
 * opensaas db update --plan <id>
 * opensaas db update --plan <id> --rename Product.stock:Product.quantity
 * ```
 */
export async function dbUpdateCommand(options: DbUpdateCommandOptions = {}): Promise<void> {
  try {
    const ok = await requestDatabaseUpdate(
      process.cwd(),
      options.plan,
      (message) => {
        console.log(message)
      },
      options.rename,
    )
    if (!ok) process.exitCode = 1
  } catch (error) {
    if (!(error instanceof NoDevLoopError) && !(error instanceof DevLoopUnreachableError))
      throw error
    console.error(chalk.red(error.message))
    process.exitCode = 1
  }
}

/** The `db` command group. */
export function createDbCommand(): Command {
  const db = new Command('db').description(
    "Plan a migration package, or apply the running dev loop's staged schema change",
  )

  db.command('update')
    .description('Apply the staged schema change through the running `opensaas dev` loop')
    .option('--plan <id>', 'The id of the destructive plan the loop printed, to apply it')
    .option(
      '--rename <subject...>',
      'Rename a field or list instead of dropping it, keeping its data: List.old:List.new',
    )
    .action(async (options: DbUpdateCommandOptions) => {
      await dbUpdateCommand(options)
    })

  db.command('plan')
    .description('Plan a migration package from the head of the migration graph')
    .allowUnknownOption()
    .allowExcessArguments()
    .helpOption(false)
    .action(async (_options: unknown, command: Command) => {
      await dbPlanCommand(command.args)
    })

  return db
}
