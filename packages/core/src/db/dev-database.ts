import type { Extension } from '@electric-sql/pglite'
import { randomBytes } from 'node:crypto'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { startPasswordFront } from './password-front.js'
import {
  describeSelf,
  identifiesLiveProcess,
  processClaimSchema,
  type ProcessClaim,
} from './process-identity.js'
import {
  clearDevDatabaseState,
  devDatabaseStatePath,
  writeDevDatabaseState,
  type DevDatabaseStateLocation,
} from './state-file.js'

/** Extensions this primitive can make available on the started instance. */
export type DevDatabaseExtension = 'vector'

/** Options for {@link startDevDatabase}. */
export interface StartDevDatabaseOptions {
  /**
   * The PGlite data directory. Omitted, the database is in-memory and nothing
   * survives the process — which is what the test harness wants and the dev
   * loop does not.
   *
   * Resolved against `cwd` (or `process.cwd()`, absent that) when relative —
   * the same root the state file resolves against — so a relative `dataDir`
   * and an explicit `cwd` never disagree about where the data directory is.
   */
  dataDir?: string
  /** Extensions loaded into the instance, ready for `CREATE EXTENSION`. */
  extensions?: readonly DevDatabaseExtension[]
  /**
   * The socket server's connection ceiling. Defaults to
   * {@link DEFAULT_MAX_CONNECTIONS} — headroom for the several
   * single-connection clients that share one sidecar (the app, the CLI, a
   * seed, a `psql`), not licence for any one of them to open a pool.
   */
  maxConnections?: number
  /** The loopback address to bind. Defaults to `127.0.0.1`. */
  host?: string
  /** The project root whose Generated bundle receives the state file. */
  cwd?: string
  /** An explicit state file path, bypassing `cwd` and the bundle directory. */
  stateFile?: string
}

/** A running Dev database. */
export interface DevDatabase {
  /** The connection string written to the state file. */
  readonly url: string
  readonly host: string
  readonly port: number
  /** The absolute data directory, or `undefined` when the instance is in-memory. */
  readonly dataDir: string | undefined
  /** Absolute path to the state file this instance wrote. */
  readonly stateFile: string
  /**
   * Stops the socket server, closes PGlite, then drops this instance's state
   * file. Idempotent: a second call resolves without touching anything.
   */
  stop(): Promise<void>
}

/**
 * Headroom for the several single-connection clients that share one sidecar
 * (ADR-0063).
 */
export const DEFAULT_MAX_CONNECTIONS = 20

const DATABASE_NAME = 'postgres'

const EXTENSION_LOADERS: Record<DevDatabaseExtension, () => Promise<Extension>> = {
  vector: async () => (await import('@electric-sql/pglite-pgvector')).vector,
}

async function loadExtensions(
  names: readonly DevDatabaseExtension[],
): Promise<Record<string, Extension>> {
  const loaded: Record<string, Extension> = {}
  for (const name of names) {
    loaded[name] = await EXTENSION_LOADERS[name]()
  }
  return loaded
}

async function release(steps: readonly (() => Promise<void>)[]): Promise<void> {
  const failures: unknown[] = []
  for (const step of steps) {
    try {
      await step()
    } catch (failure) {
      failures.push(failure)
    }
  }
  if (failures.length === 1) throw failures[0]
  if (failures.length > 1) {
    throw new AggregateError(failures, 'The dev database did not shut down cleanly.')
  }
}

async function settleSocketCleanup(pglite: {
  runExclusive<T>(fn: () => Promise<T>): Promise<T>
}): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve))
  await pglite.runExclusive(async () => {})
  await new Promise<void>((resolve) => setImmediate(resolve))
}

function authorityOf(host: string): string {
  return host.includes(':') ? `[${host}]` : host
}

/** Thrown by {@link startDevDatabase} when the data directory cannot be opened. */
export class DevDatabaseCorruptError extends Error {
  constructor(dataDir: string, cause: unknown) {
    super(
      `The dev database data directory "${dataDir}" could not be opened` +
        `${cause instanceof Error ? ` (${cause.message})` : ''}. If it is corrupted, ` +
        `delete it to start from an empty database.`,
      { cause },
    )
    this.name = 'DevDatabaseCorruptError'
  }
}

/** Thrown by {@link startDevDatabase} when another sidecar already holds `dataDir`. */
export class DevDatabaseInUseError extends Error {
  constructor(dataDir: string, pid: number) {
    super(
      `The dev database data directory "${dataDir}" is already open in another process ` +
        `(pid ${pid}). PGlite serves one process at a time, so a second sidecar racing the ` +
        `first over the same files would corrupt it — stop that process or start this one ` +
        `against a different \`dataDir\`.`,
    )
    this.name = 'DevDatabaseInUseError'
  }
}

const DATA_DIR_LOCK_FILE_NAME = '.opensaas-dev-database.lock'

function restrictDataDir(dataDir: string): void {
  if (process.platform === 'win32') return
  try {
    chmodSync(dataDir, 0o700)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Could not restrict the Dev database data directory ${dataDir} to 0700: ${reason}`,
      {
        cause: error,
      },
    )
  }
}

function readDataDirLock(lockFile: string) {
  let contents: string
  try {
    contents = readFileSync(lockFile, 'utf8')
  } catch {
    return undefined
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(contents)
  } catch {
    return undefined
  }
  const claim = processClaimSchema.safeParse(parsed)
  return claim.success ? claim.data : undefined
}

function writeDataDirLock(lockFile: string, claim: ProcessClaim): void {
  writeFileSync(lockFile, `${JSON.stringify(claim, null, 2)}\n`, {
    encoding: 'utf8',
    flag: 'wx',
    mode: 0o600,
  })
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code
}

const CLAIM_TURN_TIMEOUT_MS = 5_000

const CLAIM_TURN_POLL_MS = 20

function tryTakeTurn(turn: string): boolean {
  try {
    mkdirSync(turn, { mode: 0o700 })
    return true
  } catch (error) {
    if (hasCode(error, 'EEXIST')) return false
    throw error
  }
}

async function withClaimTurn<T>(lockFile: string, claimSynchronously: () => T): Promise<T> {
  const turn = `${lockFile}.claiming`
  const deadline = performance.now() + CLAIM_TURN_TIMEOUT_MS
  while (!tryTakeTurn(turn)) {
    if (performance.now() >= deadline) {
      throw new Error(
        `Could not claim the dev database: "${turn}" was still there after ` +
          `${CLAIM_TURN_TIMEOUT_MS / 1000} seconds. A process that was killed while starting ` +
          `leaves it behind. If no other \`opensaas dev\` is starting, delete it and try again.`,
      )
    }
    await new Promise((resolve) => setTimeout(resolve, CLAIM_TURN_POLL_MS))
  }
  try {
    return claimSynchronously()
  } finally {
    rmdirSync(turn)
  }
}

function releaseDataDirLock(lockFile: string, claim: ProcessClaim): void {
  const existing = readDataDirLock(lockFile)
  if (
    existing !== undefined &&
    (existing.pid !== claim.pid || existing.startedAt !== claim.startedAt)
  ) {
    return
  }
  rmSync(lockFile, { force: true })
}

async function acquireDataDirLock(dataDir: string): Promise<() => void> {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  restrictDataDir(dataDir)
  const lockFile = path.join(dataDir, DATA_DIR_LOCK_FILE_NAME)
  const claim = describeSelf()

  return await withClaimTurn(lockFile, () => {
    const existing = readDataDirLock(lockFile)
    if (existing !== undefined && identifiesLiveProcess(existing)) {
      throw new DevDatabaseInUseError(dataDir, existing.pid)
    }
    rmSync(lockFile, { force: true })
    writeDataDirLock(lockFile, claim)
    return () => releaseDataDirLock(lockFile, claim)
  })
}

/**
 * Starts an in-process PGlite behind a socket server on a free loopback TCP
 * port and publishes it in the Generated bundle's state file, so that every
 * other process — the app, `db update` in a second terminal, a seed script —
 * finds it through `resolveDatabaseUrl()` rather than an injected variable
 * (ADR-0063).
 *
 * The state file is rewritten on every boot; a record left behind by a crashed
 * sidecar is ignored on its pid.
 *
 * PGlite and its socket and pgvector packages are optional peers of core,
 * imported only here, only when called — a production install carries no WASM
 * Postgres.
 *
 * @example
 * ```typescript
 * import { startDevDatabase } from '@opensaas/stack-core/dev-database'
 *
 * const database = await startDevDatabase({
 *   dataDir: '.opensaas/dev-db',
 *   extensions: ['vector'],
 * })
 * try {
 *   // `resolveDatabaseUrl()` now reports provenance 'dev-database' here
 *   // and in every child process.
 * } finally {
 *   await database.stop()
 * }
 * ```
 */
export async function startDevDatabase(
  options: StartDevDatabaseOptions = {},
): Promise<DevDatabase> {
  const { PGlite } = await import('@electric-sql/pglite')
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket')

  const host = options.host ?? '127.0.0.1'
  const cwd = options.cwd ?? process.cwd()
  const dataDir = options.dataDir !== undefined ? path.resolve(cwd, options.dataDir) : undefined
  const extensions = await loadExtensions(options.extensions ?? [])

  const teardown: (() => Promise<void>)[] = []
  if (dataDir !== undefined) {
    const releaseLock = await acquireDataDirLock(dataDir)
    teardown.push(async () => releaseLock())
  }

  try {
    const pglite = new PGlite({ ...(dataDir !== undefined && { dataDir }), extensions })
    teardown.unshift(() => pglite.close())
    try {
      await pglite.waitReady
    } catch (error) {
      if (dataDir === undefined) throw error
      throw new DevDatabaseCorruptError(dataDir, error)
    }

    const socketDir = mkdtempSync(path.join(tmpdir(), 'opensaas-dev-db-'))
    teardown.unshift(async () => rmSync(socketDir, { recursive: true, force: true }))
    const socketPath = path.join(socketDir, 'pg.sock')
    const server = new PGLiteSocketServer({
      db: pglite,
      path: socketPath,
      maxConnections: options.maxConnections ?? DEFAULT_MAX_CONNECTIONS,
    })
    await server.start()
    teardown.unshift(() => settleSocketCleanup(pglite))
    teardown.unshift(() => server.stop())

    const password = randomBytes(16).toString('hex')
    const front = await startPasswordFront({ host, innerPath: socketPath, password })
    teardown.unshift(() => front.stop())

    const port = front.port
    const url = `postgres://${DATABASE_NAME}:${password}@${authorityOf(host)}:${port}/${DATABASE_NAME}`
    const location: DevDatabaseStateLocation = {
      cwd,
      ...(options.stateFile !== undefined && { stateFile: options.stateFile }),
    }
    const stateFile = devDatabaseStatePath(location)
    writeDevDatabaseState(stateFile, { url, pid: process.pid })

    let stopped = false
    return {
      url,
      host,
      port,
      dataDir,
      stateFile,
      stop: async () => {
        if (stopped) return
        stopped = true
        await release(teardown)
        clearDevDatabaseState(stateFile, url)
      },
    }
  } catch (error) {
    await release(teardown).catch(() => {})
    throw error
  }
}
