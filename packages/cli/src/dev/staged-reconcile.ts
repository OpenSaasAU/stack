import { createHash } from 'crypto'
import * as fs from 'fs'
import * as path from 'path'
import { z } from 'zod'
import { OPENSAAS_FILES, runPrismaCli, STAGED_ROOT_PRISMA_CONFIG } from '../generator/index.js'
import type { ResolvedWritePaths } from '../generator/index.js'

/** Where a staged generation lives, inside the Generated bundle. */
export const STAGING_DIR = path.join('.opensaas', 'staged')

/** One operation `prisma db update` planned. */
export interface PlannedOperation {
  readonly label: string
  readonly operationClass: string
}

/** What one `db update` run planned. */
export interface ReconcilePlan {
  readonly operations: readonly PlannedOperation[]
  /** SQL the CLI previewed, present on a `--dry-run`. */
  readonly statements: readonly string[]
  /** The subjects whose data the plan would lose, as `--delete` names them. */
  readonly dataLoss: readonly string[]
  /** The models whose access the plan would change, as `--allow` names them. */
  readonly accessChanges: readonly string[]
  readonly destructive: boolean
}

/** A `db update` run that failed, carrying the CLI's own words. */
export interface ReconcileFailure {
  readonly exitCode: number | null
  readonly output: string
}

export type ReconcileOutcome =
  | { readonly ok: true; readonly plan: ReconcilePlan }
  | { readonly ok: false; readonly failure: ReconcileFailure }

const operationSchema = z.object({
  label: z.string(),
  operationClass: z.string(),
})

const askedSubjectSchema = z.object({ argument: z.string() })

const resultEnvelopeSchema = z.object({
  ok: z.literal(true),
  result: z
    .object({
      mode: z.string().optional(),
      operations: z.array(operationSchema).optional(),
      preview: z
        .object({ statements: z.array(z.object({ body: z.string() })).optional() })
        .optional(),
      dataLoss: z.array(askedSubjectSchema).optional(),
      accessChanges: z.array(askedSubjectSchema).optional(),
    })
    .refine((result) => result.mode !== 'plan' || result.accessChanges !== undefined, {
      message: 'a planned result must report accessChanges',
    }),
})

/**
 * The plan out of a `--json` run. The CLI prints exactly one envelope on
 * stdout, so the whole of stdout is the answer; anything the CLI wrote to
 * stderr is not searched, which is why only stdout is read here.
 */
export function readPlan(stdout: string): ReconcilePlan | undefined {
  const trimmed = stdout.trim()
  if (!trimmed.startsWith('{')) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return undefined
  }
  const envelope = resultEnvelopeSchema.safeParse(parsed)
  if (!envelope.success) return undefined
  const { result } = envelope.data
  const operations = result.operations ?? []
  const dataLoss = (result.dataLoss ?? []).map((subject) => subject.argument)
  const accessChanges = (result.accessChanges ?? []).map((subject) => subject.argument)
  return {
    operations,
    statements: (result.preview?.statements ?? []).map((statement) => statement.body),
    dataLoss,
    accessChanges,
    destructive:
      dataLoss.length > 0 ||
      accessChanges.length > 0 ||
      operations.some((operation) => operation.operationClass === 'destructive'),
  }
}

/**
 * Prisma's `db update`, naming the ref it advances. Without the name Prisma
 * stores no snapshot of the applied contract when `CI` is set, and a later
 * `--rename` is refused because the contract it starts from is unknown.
 */
export const DATABASE_UPDATE = ['db', 'update', '--advance-ref', 'db'] as const

/**
 * Run `prisma db update` against a staged generation and report what it
 * planned.
 *
 * @param configPath - The staged Prisma config, which names the staged
 *   Contract module and the project's own migrations directory.
 * @param options.dryRun - Plan without applying, which is how a destructive
 *   change is discovered before anything is promoted.
 * @param options.consent - A dry run's plan whose data loss and access
 *   widening this run may carry out, passed to Prisma as `--delete` and
 *   `--allow`. A question the plan did not list stays unanswered, so a plan
 *   that changed since the dry run fails rather than applying unasked.
 * @param options.renames - Fields or models to rename instead of dropping, each
 *   `Model.old:Model.new`.
 */
export async function planDatabaseUpdate(
  cwd: string,
  configPath: string,
  options: { dryRun?: boolean; consent?: ReconcilePlan; renames?: readonly string[] } = {},
): Promise<ReconcileOutcome> {
  const args = [...DATABASE_UPDATE, '--config', configPath, '--json', '--no-interactive']
  if (options.dryRun === true) args.push('--dry-run')
  for (const subject of options.renames ?? []) args.push('--rename', subject)
  for (const subject of options.consent?.dataLoss ?? []) args.push('--delete', subject)
  for (const subject of options.consent?.accessChanges ?? []) args.push('--allow', subject)

  const run = await runPrismaCli(cwd, args)
  if (run.exitCode !== 0)
    return {
      ok: false,
      failure: { exitCode: run.exitCode, output: formatReconcileFailure(run.output) },
    }

  const plan = readPlan(run.stdout)
  if (plan === undefined) {
    return {
      ok: false,
      failure: { exitCode: run.exitCode, output: formatReconcileFailure(run.output) },
    }
  }
  return { ok: true, plan }
}

interface RefSnapshot {
  readonly file: string
  readonly contents: string
}

/**
 * The migrations graph's named refs, as they stand.
 *
 * The loop owns these: `db update` advances the `db` ref to the contract it
 * just reached, so a plan the loop discards has to leave the refs where it
 * found them — otherwise the discarded schema's ref shadows the source
 * contract on the next plan (ADR-0063).
 */
export function snapshotMigrationRefs(cwd: string): readonly RefSnapshot[] {
  const migrationsDir = path.join(cwd, 'migrations')
  if (!fs.existsSync(migrationsDir)) return []

  const snapshots: RefSnapshot[] = []
  for (const space of fs.readdirSync(migrationsDir, { withFileTypes: true })) {
    if (!space.isDirectory()) continue
    const refsDir = path.join(migrationsDir, space.name, 'refs')
    if (!fs.existsSync(refsDir)) continue
    for (const entry of fs.readdirSync(refsDir)) {
      const file = path.join(refsDir, entry)
      snapshots.push({ file, contents: fs.readFileSync(file, 'utf-8') })
    }
  }
  return snapshots
}

function spaceOf(file: string): string {
  return path.basename(path.dirname(path.dirname(file)))
}

/**
 * Puts every snapshotted ref back, and removes any extra ref the run
 * introduced into a space the snapshot already knew about.
 *
 * A space with no snapshotted ref at all was seeded by this run's own
 * `generate` — a newly declared pack reaching `migrations/` for the first
 * time — and is left untouched. That ref is not a discarded run's leftover;
 * it is the new space's only record of itself, and deleting it strands the
 * migration package `seedExtensionContractSpaces` just wrote refless (#1226).
 *
 * "No snapshotted ref" is a proxy for "space didn't exist yet," not a
 * directly-checked fact: a space that existed before this run but already had
 * no ref (already broken, by some other cause) reads the same way, and this
 * run's own ref for it survives the prune too. That is no worse than the
 * space already being broken.
 */
export function restoreMigrationRefs(cwd: string, snapshots: readonly RefSnapshot[]): void {
  const known = new Set(snapshots.map((snapshot) => snapshot.file))
  const knownSpaces = new Set(snapshots.map((snapshot) => spaceOf(snapshot.file)))
  for (const snapshot of snapshotMigrationRefs(cwd)) {
    if (known.has(snapshot.file)) continue
    if (!knownSpaces.has(spaceOf(snapshot.file))) continue
    fs.rmSync(snapshot.file, { force: true })
  }
  for (const snapshot of snapshots) {
    fs.mkdirSync(path.dirname(snapshot.file), { recursive: true })
    fs.writeFileSync(snapshot.file, snapshot.contents, 'utf-8')
  }
}

function hasAppMigrationPackage(cwd: string): boolean {
  const appDir = path.join(cwd, 'migrations', 'app')
  if (!fs.existsSync(appDir)) return false
  return fs
    .readdirSync(appDir, { withFileTypes: true })
    .some(
      (entry) =>
        entry.isDirectory() && fs.existsSync(path.join(appDir, entry.name, 'migration.json')),
    )
}

/**
 * Restores the refs after an applied reconcile, unless the app space has no
 * migration package yet: then Prisma's `db` ref write stays, because
 * `migration plan --name init` derives its baseline from it (ADR-0065).
 */
export function restoreRefsAfterReconcile(cwd: string, snapshots: readonly RefSnapshot[]): void {
  if (!hasAppMigrationPackage(cwd)) return
  restoreMigrationRefs(
    cwd,
    snapshots.filter((snapshot) => spaceOf(snapshot.file) === 'app'),
  )
}

/** Thrown when promotion stopped part-way, leaving the live bundle split. */
export class PartialPromotionError extends Error {
  /** The live files that already carry the staged generation. */
  readonly promoted: readonly string[]
  /** The live file the failure stopped on, still carrying the previous generation. */
  readonly failedOn: string

  constructor(promoted: readonly string[], failedOn: string, cause: unknown) {
    super(
      `The database was updated, but promoting the staged generation stopped at ${failedOn}. ` +
        `${promoted.length} file(s) already carry the new contract, so the project is split ` +
        'across two contracts. Run `pnpm db:update` (`opensaas db update`) to promote the ' +
        `whole bundle from the current config. Underlying failure: ${cause instanceof Error ? cause.message : String(cause)}`,
    )
    this.name = 'PartialPromotionError'
    this.promoted = promoted
    this.failedOn = failedOn
  }
}

function swapIntoPlace(from: string, to: string): void {
  fs.mkdirSync(path.dirname(to), { recursive: true })
  const staging = `${to}.promoting-${process.pid}`
  try {
    fs.copyFileSync(from, staging)
    fs.renameSync(staging, to)
  } catch (error) {
    fs.rmSync(staging, { force: true })
    throw error
  }
}

/**
 * Move a staged generation into the places the app reads: the Contract module
 * and its emitted artifacts, then the whole bundle directory — enumerating the
 * bundle would strand the extra files a plugin's `afterGenerate` writes there.
 * Called only once the database carries the schema they describe.
 *
 * Each file lands atomically. The set of them does not: the filesystem offers
 * no multi-file commit, and a mid-promotion reader from another process can
 * observe a mix of old and new artifacts (ADR-0072). This order is a stated,
 * not incidental, response to that:
 *
 * - `tables.ts` is derived from the same computation as the Contract module
 *   (ADR-0051), so it lands immediately after the contract artifacts rather
 *   than wherever the bundle directory's unordered `readdirSync` happens to
 *   place it — narrowing, not closing, the window in which the two could
 *   disagree.
 * - `prisma.config.ts` lands **last**, so its landing is the one signal that
 *   the whole set is in place — the ordering an outside observer's own
 *   end-of-promotion signal (a log line printed after this function returns,
 *   for instance) can rely on without inspecting anything else.
 *
 * A failure part-way through throws {@link PartialPromotionError} naming the
 * split rather than a bare copy error.
 *
 * @throws {PartialPromotionError} when promotion stops after the first file.
 */
export function promoteStagedGeneration(
  staged: ResolvedWritePaths,
  live: ResolvedWritePaths,
  stagingDir: string,
): void {
  const moves: [string, string][] = [
    [staged.contractModule, live.contractModule],
    [staged.contractJson, live.contractJson],
    [staged.contractTypes, live.contractTypes],
    [staged.tables, live.tables],
  ]

  if (fs.existsSync(staged.opensaasDir)) {
    for (const entry of fs.readdirSync(staged.opensaasDir, { withFileTypes: true })) {
      if (!entry.isFile() || entry.name === OPENSAAS_FILES.tables) continue
      moves.push([
        path.join(staged.opensaasDir, entry.name),
        path.join(live.opensaasDir, entry.name),
      ])
    }
  }

  const rootPrismaConfig = path.join(stagingDir, STAGED_ROOT_PRISMA_CONFIG)
  if (fs.existsSync(rootPrismaConfig)) moves.push([rootPrismaConfig, live.prismaConfig])

  const promoted: string[] = []
  for (const [from, to] of moves) {
    if (!fs.existsSync(from)) continue
    try {
      swapIntoPlace(from, to)
    } catch (error) {
      if (promoted.length === 0) throw error
      throw new PartialPromotionError(promoted, to, error)
    }
    promoted.push(to)
  }

  fs.rmSync(stagingDir, { recursive: true, force: true })
}

/**
 * The current moment on the filesystem's own clock. A stamp taken this way has
 * the granularity of the files it is compared with, however coarse: a later
 * save cannot read as earlier, and one in the same tick compares equal.
 */
export function filesystemNow(cwd: string): number {
  const marker = path.join(cwd, '.opensaas', 'request-started')
  fs.writeFileSync(marker, '')
  const { mtimeMs } = fs.statSync(marker)
  fs.rmSync(marker)
  return mtimeMs
}

/**
 * Whether any file changed at or after `since`, or can no longer be read. Reads
 * the change time only: a file can carry any modification time, and one dated in
 * the future would read as changed on every request.
 */
export function changedSince(paths: readonly string[], since: number): boolean {
  return paths.some((file) => {
    try {
      return fs.statSync(file).ctimeMs >= since
    } catch {
      return true
    }
  })
}

/** Formats a plan the way the loop reports one that it is not applying. */
export function describePlan(plan: ReconcilePlan): string[] {
  const lines = plan.operations.map(
    (operation) => `  • ${operation.label} (${operation.operationClass})`,
  )
  for (const statement of plan.statements) lines.push(`    ${statement}`)
  return lines
}

const SUMMARISED_OPERATIONS = 3

/** The one line the loop prints for a plan it applied. */
export function summarisePlan(plan: ReconcilePlan): string {
  const labels = plan.operations.map((operation) => operation.label)
  if (labels.length === 0) return 'Config applied: the database needed no change.'
  const unnamed = labels.length - SUMMARISED_OPERATIONS
  const named = labels.slice(0, SUMMARISED_OPERATIONS).join(', ')
  return `Schema applied: ${named}${unnamed > 0 ? `, and ${unnamed} more` : ''}.`
}

/** A short, stable id for a plan, derived from its operations. */
export function planId(plan: ReconcilePlan): string {
  const content = [
    ...plan.operations.map((operation) => `${operation.operationClass}:${operation.label}`),
    ...plan.statements,
    ...plan.dataLoss.map((subject) => `delete:${subject}`),
    ...plan.accessChanges.map((subject) => `allow:${subject}`),
  ]
  return createHash('sha256').update(JSON.stringify(content)).digest('hex').slice(0, 12)
}

const PROGRESS_KINDS = new Set(['step-started', 'step-finished'])

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && Object.hasOwn(value, key)
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

function resultErrorText(parsed: unknown): string[] | null {
  if (field(parsed, 'kind') !== 'result') return null
  const error = field(field(parsed, 'envelope'), 'error')
  const summary = field(error, 'summary')
  if (typeof summary !== 'string') return null
  const why = field(error, 'why')
  const detail = field(field(error, 'meta'), 'detail')
  return [summary, why, detail].filter(
    (part): part is string => typeof part === 'string' && part.length > 0,
  )
}

function collectText(value: unknown, into: string[]): void {
  if (typeof value === 'string') return
  if (Array.isArray(value)) {
    for (const item of value) collectText(item, into)
    return
  }
  if (typeof value !== 'object' || value === null) return
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === 'string' && (key === 'text' || key === 'message')) into.push(child)
    else collectText(child, into)
  }
}

/**
 * The human-readable part of a failed `--json` run. Progress envelopes are
 * dropped, a failed result envelope is reduced to its error's summary, why and
 * detail (its next actions name the staged config, so they are dropped), an
 * envelope carrying text or messages is reduced to that text, and
 * a line that is not JSON, or an envelope with no text in it, passes through
 * untouched so nothing the CLI said is lost.
 */
export function formatReconcileFailure(output: string): string {
  const lines: string[] = []
  for (const line of output.split('\n')) {
    const trimmed = line.trim()
    if (trimmed.length === 0) continue
    if (!trimmed.startsWith('{')) {
      lines.push(line)
      continue
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      lines.push(line)
      continue
    }
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'kind' in parsed &&
      typeof parsed.kind === 'string' &&
      PROGRESS_KINDS.has(parsed.kind)
    ) {
      continue
    }
    const resultError = resultErrorText(parsed)
    if (resultError !== null) {
      lines.push(...resultError)
      continue
    }
    const text: string[] = []
    collectText(parsed, text)
    if (text.length === 0) lines.push(line)
    else lines.push(text.join(''))
  }
  return lines.join('\n')
}
