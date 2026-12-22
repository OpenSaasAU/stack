import { runPrismaCli } from './prisma-cli.js'

/** Thrown when `prisma contract emit` exits non-zero. */
export class ContractEmitError extends Error {
  constructor(
    /** The CLI's combined stdout and stderr, verbatim. */
    readonly output: string,
    readonly exitCode: number | null,
  ) {
    super(
      `prisma contract emit failed (exit ${exitCode ?? 'signal'}).\n\n${output.trim()}`.trimEnd(),
    )
    this.name = 'ContractEmitError'
  }
}

/** Where a staged emit reads its config from and writes its artifacts to. */
export interface StagedEmit {
  configPath: string
  outputPath: string
}

/**
 * Shell to `prisma contract emit`, which reads `prisma.config.ts`, evaluates
 * the Contract module and writes `contract.json` + `contract.d.ts` where that
 * config says.
 *
 * @param staged - Emit a staged Contract module instead, touching neither the
 *   live artifacts nor `migrations/`. Prisma keeps its own files under
 *   `migrations/` current only on an emit that names no output path.
 *
 * @throws {ContractEmitError} on a non-zero exit, carrying the CLI's own
 *   output so a purity violation or a validation failure reaches the user as
 *   the toolchain worded it.
 */
export async function emitContract(cwd: string, staged?: StagedEmit): Promise<void> {
  const flags =
    staged === undefined ? [] : ['--config', staged.configPath, '--output-path', staged.outputPath]
  const run = await runPrismaCli(cwd, ['contract', 'emit', ...flags])
  if (run.exitCode !== 0) throw new ContractEmitError(run.output, run.exitCode)
}
