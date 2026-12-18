import * as fs from 'fs'
import * as path from 'path'
import { createRequire } from 'module'
import { pathToFileURL } from 'url'
import type { PostgresControlClientOptions } from '@prisma/orm-postgres/control'
import { materialiseExtensionMigrationPackageIfMissing } from '@prisma/orm-toolchain/migration-tools/io'
import {
  APP_SPACE_ID,
  emitContractSpaceArtifacts,
  spaceMigrationDirectory,
} from '@prisma/orm-toolchain/migration-tools/spaces'
import type { ContractData } from '@opensaas/stack-core'

type SeedPhaseExtensionInput = NonNullable<PostgresControlClientOptions['extensions']>[number]

const REQUIRED_SUBPATHS = ['pack', 'control', 'runtime'] as const

/**
 * Thrown when a declared extension pack does not publish one of the three
 * subpaths the emissions need. Names the pack and the exact missing subpath —
 * Supabase's pack has no `/control` and is precisely this error.
 */
export class ExtensionSubpathError extends Error {
  constructor(
    /** The pack's binding name, as `db.extensions` spells it. */
    readonly pack: string,
    /** The subpath that did not resolve, e.g. `@prisma/orm-extension-x/control`. */
    readonly subpath: string,
  ) {
    super(
      `Extension pack "${pack}" does not publish "${subpath}". A declared pack must export ` +
        `/pack (the Contract module), /control (prisma.config.ts and the migration seed) and ` +
        `/runtime (the generated client) — ADR-0065. Check the package is installed and that ` +
        `its "exports" map carries that subpath.`,
    )
    this.name = 'ExtensionSubpathError'
  }
}

/**
 * Thrown when a declared pack's `/control` subpath resolves and loads but does
 * not default-export a control descriptor. Names the pack and the subpath, so
 * a pack built against a different toolchain generation is reported as such
 * rather than as a `TypeError` from inside the seed phase.
 */
export class ExtensionDescriptorError extends Error {
  constructor(
    /** The pack's binding name, as `db.extensions` spells it. */
    readonly pack: string,
    /** The subpath that loaded without a usable descriptor. */
    readonly subpath: string,
  ) {
    super(
      `Extension pack "${pack}" exports no control descriptor from "${subpath}". The /control ` +
        `subpath must default-export the pack's control descriptor — an object carrying a string ` +
        `"id" (ADR-0065). Check the installed pack version matches the toolchain this project ` +
        `generates against.`,
    )
    this.name = 'ExtensionDescriptorError'
  }
}

/**
 * Thrown when `migrations/` carries a contract-space directory that no
 * longer corresponds to any pack in `db.extensions` — the pack was
 * dropped from the config, or its space id changed, and the seeded
 * directory was left behind. Each entry's message is the toolchain's own
 * `orphanSpaceDir` remediation, byte-identical to what a later `db init`/
 * `db update` would otherwise refuse with (ADR-0065).
 */
export class OrphanExtensionSpaceError extends Error {
  constructor(
    readonly spaceIds: readonly string[],
    remediations: readonly string[],
  ) {
    super(
      `${remediations.join('\n')}\n` +
        'If the database already applied this pack, its marker row outlives the directory: ' +
        'stop `opensaas dev` and delete `.opensaas/dev-db/` to reset a local Dev database (it does nothing for a database named by `DATABASE_URL`), or see "Removing an extension pack" ' +
        'in the migration guide (https://stack.opensaas.au/docs/how-to/migrate) for a production database.',
    )
    this.name = 'OrphanExtensionSpaceError'
  }
}

/** One pack's seeded contract space, as the toolchain reported it. */
export interface SeededExtensionSpace {
  /** The pack's binding name from `db.extensions`. */
  pack: string
  /** The toolchain's space id — the directory under `migrations/`. */
  spaceId: string
  /** `updated` when the head ref moved or a package was materialised. */
  action: 'updated' | 'unchanged'
  /** Migration packages written by this call; empty when nothing was missing. */
  migrationDirs: readonly string[]
}

/** What {@link seedExtensionContractSpaces} did, for the generator to report. */
export interface SeededExtensionSpaces {
  /** One record per declared pack, ordered by the toolchain's own space sort. */
  seeded: SeededExtensionSpace[]
}

const IMPORT_CONDITIONS = new Set(['node', 'import', 'default'])

function findPackageRoot(cwd: string, from: string): string | undefined {
  const require = createRequire(path.join(cwd, 'noop.js'))
  for (const dir of require.resolve.paths(from) ?? []) {
    const root = path.join(dir, from)
    if (fs.existsSync(path.join(root, 'package.json'))) return root
  }
  return undefined
}

function readExportsField(root: string): unknown {
  let manifest: unknown
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'))
  } catch {
    return undefined
  }
  if (typeof manifest !== 'object' || manifest === null || !('exports' in manifest))
    return undefined
  return manifest.exports
}

function selectTarget(target: unknown, star: string | undefined): string | undefined {
  if (typeof target === 'string') {
    return star === undefined ? target : target.replaceAll('*', star)
  }
  if (Array.isArray(target)) {
    for (const entry of target) {
      const picked = selectTarget(entry, star)
      if (picked !== undefined) return picked
    }
    return undefined
  }
  if (typeof target === 'object' && target !== null) {
    for (const [condition, value] of Object.entries(target)) {
      if (!IMPORT_CONDITIONS.has(condition)) continue
      const picked = selectTarget(value, star)
      if (picked !== undefined) return picked
    }
  }
  return undefined
}

function isBetterPatternKey(candidate: string, incumbent: string): boolean {
  const candidateBase = candidate.indexOf('*')
  const incumbentBase = incumbent.indexOf('*')
  if (candidateBase !== incumbentBase) return candidateBase > incumbentBase
  return candidate.length > incumbent.length
}

function matchSubpath(
  exportsField: unknown,
  key: string,
): { target: unknown; star: string | undefined } | undefined {
  if (typeof exportsField !== 'object' || exportsField === null || Array.isArray(exportsField)) {
    return undefined
  }
  const entries = Object.entries(exportsField)
  if (!entries.some(([name]) => name.startsWith('.'))) return undefined

  for (const [name, target] of entries) {
    if (name === key) return { target, star: undefined }
  }

  let best: { name: string; target: unknown; star: string } | undefined
  for (const [name, target] of entries) {
    const starAt = name.indexOf('*')
    if (starAt === -1) continue
    const prefix = name.slice(0, starAt)
    const suffix = name.slice(starAt + 1)
    if (suffix.includes('*')) continue
    if (!key.startsWith(prefix) || !key.endsWith(suffix)) continue
    if (key.length < name.length) continue
    if (best !== undefined && !isBetterPatternKey(name, best.name)) continue
    best = { name, target, star: key.slice(prefix.length, key.length - suffix.length) }
  }
  return best === undefined ? undefined : { target: best.target, star: best.star }
}

function resolveImportSubpath(cwd: string, from: string, subpath: string): string | undefined {
  const root = findPackageRoot(cwd, from)
  if (root === undefined) return undefined

  const exportsField = readExportsField(root)
  let file: string
  if (exportsField === undefined) {
    file = path.join(root, subpath)
  } else {
    const matched = matchSubpath(exportsField, `./${subpath}`)
    if (matched === undefined) return undefined
    const target = selectTarget(matched.target, matched.star)
    if (target === undefined || !target.startsWith('./')) return undefined
    file = path.join(root, target)
  }
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true
    ? pathToFileURL(file).href
    : undefined
}

function resolveSubpaths(cwd: string, pack: string, from: string): { control: string } {
  const resolved: Record<string, string> = {}

  for (const subpath of REQUIRED_SUBPATHS) {
    const url = resolveImportSubpath(cwd, from, subpath)
    if (url === undefined) throw new ExtensionSubpathError(pack, `${from}/${subpath}`)
    resolved[subpath] = url
  }

  return { control: resolved.control }
}

function isControlDescriptor(value: unknown): value is SeedPhaseExtensionInput {
  return (
    typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string'
  )
}

function readControlDescriptor(
  namespace: unknown,
  pack: string,
  subpath: string,
): SeedPhaseExtensionInput {
  if (typeof namespace !== 'object' || namespace === null || !('default' in namespace)) {
    throw new ExtensionDescriptorError(pack, subpath)
  }
  if (!isControlDescriptor(namespace.default)) {
    throw new ExtensionDescriptorError(pack, subpath)
  }
  return namespace.default
}

/**
 * Refuse a declared pack that does not publish every required subpath.
 *
 * Runs before the generator writes `prisma.config.ts` and the Contract module,
 * both of which import `<from>/control` and `<from>/pack`: refusing after the
 * writes would leave the project carrying an unresolvable import.
 *
 * @throws {ExtensionSubpathError} when a declared pack lacks a required subpath.
 */
export function verifyExtensionSubpaths(cwd: string, data: ContractData): void {
  for (const extension of data.extensions) {
    resolveSubpaths(cwd, extension.name, extension.from)
  }
}

/**
 * Materialise each declared extension pack's **Extension contract space**
 * under the project's `migrations/` directory, between writing the Contract
 * module and shelling to `prisma contract emit` (ADR-0065).
 *
 * For every entry in `data.extensions` this derives the `/pack`, `/control`
 * and `/runtime` subpaths from the package name, refuses when one is absent,
 * then hands the `/control` descriptors to the toolchain's public seed phase.
 * That writes five files per pack — the migration package's `migration.json`
 * and `ops.json`, `refs/head.json`, and the space's `contract.json` +
 * `contract.d.ts` in the content-addressed snapshot store.
 *
 * The space's content is a function of the installed pack version alone, so
 * the files are committed and regenerated on every `generate`: a pack upgrade
 * shipping a new package shows up as a generate diff, and `db update` never
 * meets a declared-but-unmigrated space.
 *
 * Seeding opens no database connection — it is a file copy out of the pack's
 * own descriptor.
 *
 * Once the currently declared packs are seeded, every contract-space
 * directory under `migrations/` is checked against them via the toolchain's
 * own `verifyContractSpaces` — the same structural check a later `db init`/
 * `db update` runs. A directory that is not the app space and does not
 * belong to a currently declared pack is an **orphan**: most often a pack
 * that was removed from `db.extensions` without removing its seeded space.
 * This refuses with {@link OrphanExtensionSpaceError} naming every such
 * directory, rather than leaving `generate` to exit 0 and the failure to
 * surface later, out of the toolchain, as `db init`/`db update`'s own
 * `orphanSpaceDir` refusal. Nothing under `migrations/` is ever deleted by
 * this check — including the orphan's own migration packages and the
 * content-addressed snapshot entries they reference — so a hand-authored
 * migration directory this check does not recognise as a pack space (it
 * carries its own `migration.json`, per the toolchain's own space/package
 * distinction) is never at risk (#1192).
 *
 * Known limits:
 * - The migrations directory is the toolchain's default, `<cwd>/migrations`.
 *   A project that overrides `migrations.dir` in a hand-edited
 *   `prisma.config.ts` would be seeded in the wrong place; the generated
 *   config never sets that key.
 * - Only the `/control` subpath is loaded. `/pack` and `/runtime` are checked
 *   for resolvability and are otherwise the Contract module's and the
 *   generated client's business.
 * - A pack whose `/control` descriptor ships no `contractSpace` is resolved
 *   and passed through; the toolchain reports nothing seeded for it.
 * - Orphan detection is refuse-and-report only. Removing the directory (or
 *   re-adding the extension) is left to the user; there is no `--prune` flag.
 * - Subpaths are resolved by reading the pack's `exports` under the `import`
 *   condition, which is how the generated artifacts reach them. Exotic maps
 *   (nested patterns, `imports`-style self-reference) are not covered.
 *
 * @param cwd - The project root, which is also the migrations directory's parent.
 * @param data - The derived contract, read only for its declared extensions.
 * @throws {ExtensionSubpathError} when a declared pack lacks a required subpath.
 * @throws {ExtensionDescriptorError} when `/control` has no default descriptor.
 * @throws {OrphanExtensionSpaceError} when a seeded space directory no longer
 *   matches any currently declared pack.
 *
 * @example
 * ```typescript
 * const { seeded } = await seedExtensionContractSpaces(cwd, deriveContract(config))
 * // → [{ pack: 'pgvector', spaceId: 'pgvector', action: 'unchanged', migrationDirs: [] }]
 * ```
 */
export async function seedExtensionContractSpaces(
  cwd: string,
  data: ContractData,
): Promise<SeededExtensionSpaces> {
  const migrationsDir = path.join(cwd, 'migrations')

  if (data.extensions.length === 0) {
    await refuseOrphanedExtensionSpaces(migrationsDir, new Set([APP_SPACE_ID]))
    return { seeded: [] }
  }

  const descriptors: SeedPhaseExtensionInput[] = []
  const packBySpaceId = new Map<string, string>()

  for (const extension of data.extensions) {
    const { control } = resolveSubpaths(cwd, extension.name, extension.from)
    const namespace: unknown = await import(control)
    const descriptor = readControlDescriptor(namespace, extension.name, `${extension.from}/control`)
    descriptors.push(descriptor)
    packBySpaceId.set(descriptor.id, extension.name)
  }

  const result = await seedContractSpaces(migrationsDir, descriptors)

  await refuseOrphanedExtensionSpaces(
    migrationsDir,
    new Set([APP_SPACE_ID, ...packBySpaceId.keys()]),
  )

  return {
    seeded: result.seeded.map((record) => ({
      pack: packBySpaceId.get(record.spaceId) ?? record.spaceId,
      spaceId: record.spaceId,
      action: record.action === 'unchanged' ? 'unchanged' : 'updated',
      migrationDirs: record.newMigrationDirs,
    })),
  }
}

interface SeededSpaceRecord {
  readonly spaceId: string
  readonly action: 'updated' | 'unchanged'
  readonly newMigrationDirs: readonly string[]
}

async function seedContractSpaces(
  migrationsDir: string,
  extensions: readonly SeedPhaseExtensionInput[],
): Promise<{ readonly seeded: readonly SeededSpaceRecord[] }> {
  const spaces = extensions
    .flatMap((extension) =>
      extension.contractSpace === undefined
        ? []
        : [{ spaceId: extension.id, contractSpace: extension.contractSpace }],
    )
    .sort((a, b) => (a.spaceId < b.spaceId ? -1 : a.spaceId > b.spaceId ? 1 : 0))

  const seeded: SeededSpaceRecord[] = []
  for (const { spaceId, contractSpace } of spaces) {
    const artifacts = await emitContractSpaceArtifacts(migrationsDir, spaceId, {
      contract: contractSpace.contractJson,
      contractDts: placeholderContractDts(spaceId),
      headRef: { hash: contractSpace.headRef.hash, invariants: contractSpace.headRef.invariants },
    })
    const spaceDir = spaceMigrationDirectory(migrationsDir, spaceId)
    const newMigrationDirs: string[] = []
    for (const migration of contractSpace.migrations) {
      const { written } = await materialiseExtensionMigrationPackageIfMissing(spaceDir, migration)
      if (written) newMigrationDirs.push(migration.dirName)
    }
    seeded.push({
      spaceId,
      action:
        artifacts.writtenPaths.length > 0 || newMigrationDirs.length > 0 ? 'updated' : 'unchanged',
      newMigrationDirs,
    })
  }
  return { seeded }
}

function placeholderContractDts(spaceId: string): string {
  return [
    '/**',
    ` * Placeholder \`.d.ts\` for extension space "${spaceId}".`,
    ' *',
    ' * The framework re-emits this file on every `migration plan` run',
    ' * alongside `contract.json` and `refs/head.json`. A typed `.d.ts`',
    ' * rendering pass for extension contracts is tracked separately;',
    ' * until that ships, consumers should import `contract.json`',
    ' * and pass it through the target descriptor’s `contractSerializer`.',
    ' */',
    'export {};',
    '',
  ].join('\n')
}

const SPACE_DIRECTORIES_THAT_ARE_NOT_SPACES = new Set(['refs', 'snapshots'])
const MIGRATION_MANIFEST = 'migration.json'

async function listContractSpaceDirectories(migrationsDir: string): Promise<string[]> {
  let entries: fs.Dirent[]
  try {
    entries = await fs.promises.readdir(migrationsDir, { withFileTypes: true })
  } catch (error) {
    if (isMissing(error)) return []
    throw error
  }
  const candidates = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith('.') && !SPACE_DIRECTORIES_THAT_ARE_NOT_SPACES.has(name))
    .sort()
  const spaces: string[] = []
  for (const name of candidates) {
    try {
      await fs.promises.stat(path.join(migrationsDir, name, MIGRATION_MANIFEST))
    } catch (error) {
      if (isMissing(error)) {
        spaces.push(name)
        continue
      }
      throw error
    }
  }
  return spaces
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

async function refuseOrphanedExtensionSpaces(
  migrationsDir: string,
  loadedSpaces: ReadonlySet<string>,
): Promise<void> {
  const orphans = (await listContractSpaceDirectories(migrationsDir)).filter(
    (spaceId) => !loadedSpaces.has(spaceId),
  )
  if (orphans.length === 0) return

  throw new OrphanExtensionSpaceError(
    orphans,
    orphans.map(
      (spaceId) =>
        `Orphan contract-space directory \`${path.join('migrations', spaceId)}/\` for an extension not in extensions; remove the directory or re-add the extension.`,
    ),
  )
}
