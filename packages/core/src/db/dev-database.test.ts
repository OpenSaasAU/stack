import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import pg from 'pg'
import type { QueryResult } from 'pg'
import {
  DevDatabaseCorruptError,
  DevDatabaseInUseError,
  startDevDatabase,
  type DevDatabase,
} from './dev-database.js'
import { processStartTime } from './process-identity.js'
import { readDevDatabaseState, writeDevDatabaseState, type DevDatabaseState } from './state-file.js'
import { resolveDatabaseUrl } from './url.js'
import { readDatabaseEscape } from '../testing/escape.js'

function ownClaim(): { pid: number; startedAt?: number } {
  return processStartTime(process.pid) === undefined
    ? { pid: process.pid }
    : { pid: process.pid, startedAt: expect.any(Number) as unknown as number }
}

const stateFileHook = vi.hoisted(() => {
  const hook: { onWrite?: (state: DevDatabaseState) => void } = {}
  return hook
})

vi.mock('./state-file.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./state-file.js')>()
  return {
    ...actual,
    writeDevDatabaseState: (filePath: string, state: DevDatabaseState): void => {
      stateFileHook.onWrite?.(state)
      actual.writeDevDatabaseState(filePath, state)
    },
  }
})

const BOOT_TIMEOUT = 60_000

const hasIpv6Loopback = Object.values(networkInterfaces()).some((addresses) =>
  addresses?.some(({ address }) => address === '::1'),
)

async function isPortFree(port: number, host: string): Promise<boolean> {
  return await new Promise((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, host, () => probe.close(() => resolve(true)))
  })
}

async function ask(url: string, sql: string): Promise<QueryResult> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    return await client.query(sql)
  } finally {
    await client.end()
  }
}

const CONNECTION_VARIABLES = ['DATABASE_URL', 'DIRECT_DATABASE_URL'] as const

describe.skipIf(process.platform === 'win32')('Dev database file permissions', () => {
  let projectRoot: string

  beforeEach(() => {
    projectRoot = mkdtempSync(path.join(tmpdir(), 'opensaas-dev-db-mode-'))
  })

  afterEach(() => {
    rmSync(projectRoot, { recursive: true, force: true })
  })

  const modeOf = (file: string) => statSync(file).mode & 0o777

  test(
    'a fresh data directory is 0700 and the state and lock files are 0600',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      const database = await startDevDatabase({ cwd: projectRoot, dataDir })
      try {
        expect(modeOf(dataDir)).toBe(0o700)
        expect(modeOf(database.stateFile)).toBe(0o600)
        expect(modeOf(path.join(dataDir, '.opensaas-dev-database.lock'))).toBe(0o600)
      } finally {
        await database.stop()
      }
    },
    BOOT_TIMEOUT,
  )

  test(
    'a pre-existing 0755 data directory is tightened to 0700',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      mkdirSync(dataDir)
      chmodSync(dataDir, 0o755)
      const database = await startDevDatabase({ cwd: projectRoot, dataDir })
      try {
        expect(modeOf(dataDir)).toBe(0o700)
      } finally {
        await database.stop()
      }
    },
    BOOT_TIMEOUT,
  )

  test('writeDevDatabaseState leaves the state file at 0600', () => {
    const file = path.join(projectRoot, 'state.json')
    writeDevDatabaseState(file, {
      url: 'postgres://postgres@127.0.0.1:1/postgres',
      pid: process.pid,
    })
    expect(modeOf(file)).toBe(0o600)
  })
})

describe('startDevDatabase', () => {
  let projectRoot: string
  let started: DevDatabase[]
  let saved: Record<string, string | undefined>

  beforeEach(() => {
    projectRoot = mkdtempSync(path.join(tmpdir(), 'opensaas-dev-db-'))
    started = []
    saved = Object.fromEntries(CONNECTION_VARIABLES.map((name) => [name, process.env[name]]))
    for (const name of CONNECTION_VARIABLES) delete process.env[name]
  })

  afterEach(async () => {
    stateFileHook.onWrite = undefined
    for (const database of started) await database.stop()
    for (const name of CONNECTION_VARIABLES) {
      const value = saved[name]
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    rmSync(projectRoot, { recursive: true, force: true })
  })

  async function start(options: { cwd?: string } = {}): Promise<DevDatabase> {
    const database = await startDevDatabase({ cwd: options.cwd ?? projectRoot })
    started.push(database)
    return database
  }

  test('a corrupted data directory is refused with the reset instruction', async () => {
    const dataDir = path.join(projectRoot, '.opensaas', 'dev-db')
    const first = await startDevDatabase({ cwd: projectRoot, dataDir })
    await first.stop()
    writeFileSync(path.join(dataDir, 'global', 'pg_control'), '')

    const failure = await startDevDatabase({ cwd: projectRoot, dataDir }).catch(
      (error: unknown) => error,
    )
    expect(failure).toBeInstanceOf(DevDatabaseCorruptError)
    expect((failure as Error).message).toContain('delete it')
  }, 60_000)

  test(
    'two instances in one process take distinct ports and each answers select 1',
    async () => {
      const first = await start()
      const second = await start({ cwd: mkdtempSync(path.join(tmpdir(), 'opensaas-dev-db-')) })

      expect([first.host, second.host]).toEqual(['127.0.0.1', '127.0.0.1'])
      expect(first.port).not.toBe(second.port)
      expect((await ask(first.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
      expect((await ask(second.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )

  test(
    'a wrong password is refused and the published password is accepted',
    async () => {
      const database = await start()
      const wrong = new URL(database.url)
      wrong.password = 'f'.repeat(32)
      const anonymous = new URL(database.url)
      anonymous.password = ''

      await expect(ask(wrong.toString(), 'select 1')).rejects.toThrow(
        /password authentication failed/,
      )
      await expect(ask(anonymous.toString(), 'select 1')).rejects.toThrow()
      expect(new URL(database.url).password).toMatch(/^[0-9a-f]{32}$/)
      expect((await ask(database.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )

  test(
    'the state file carrying the password is readable by its owner alone',
    async () => {
      const database = await start()
      if (process.platform !== 'win32') {
        expect(statSync(database.stateFile).mode & 0o777).toBe(0o600)
      }
    },
    BOOT_TIMEOUT,
  )

  test(
    'the state file is written under the Generated bundle and rewritten on every boot',
    async () => {
      const first = await start()
      expect(first.stateFile).toBe(path.join(projectRoot, '.opensaas', 'dev-db.json'))
      expect(readDevDatabaseState({ cwd: projectRoot })).toEqual({ url: first.url, ...ownClaim() })

      const second = await start()
      expect(readDevDatabaseState({ cwd: projectRoot })).toEqual({
        url: second.url,
        ...ownClaim(),
      })
      expect(resolveDatabaseUrl({ cwd: projectRoot })).toEqual({
        url: second.url,
        provenance: 'dev-database',
      })
    },
    BOOT_TIMEOUT,
  )

  test('a state file left behind by a dead process is ignored', () => {
    writeDevDatabaseState(path.join(projectRoot, '.opensaas', 'dev-db.json'), {
      url: 'postgres://postgres@127.0.0.1:54999/postgres',
      pid: 2 ** 30,
    })

    expect(readDevDatabaseState({ cwd: projectRoot })).toBeUndefined()
  })

  test('a state file recorded by a live pid with a stale start time is ignored (simulated reboot/pid wrap)', () => {
    const observed = processStartTime(process.pid)
    if (observed === undefined) return

    const stateDir = path.join(projectRoot, '.opensaas')
    mkdirSync(stateDir, { recursive: true })
    writeFileSync(
      path.join(stateDir, 'dev-db.json'),
      JSON.stringify({
        url: 'postgres://postgres@127.0.0.1:54999/postgres',
        pid: process.pid,
        startedAt: observed - 60 * 60 * 1000,
      }),
      'utf8',
    )

    expect(readDevDatabaseState({ cwd: projectRoot })).toBeUndefined()
  })

  test(
    'stopping drops this instance state file but not a newer one',
    async () => {
      const first = await start()
      await first.stop()
      expect(existsSync(first.stateFile)).toBe(false)

      const second = await start()
      writeDevDatabaseState(second.stateFile, { url: 'postgres://other', pid: process.pid })
      await second.stop()
      expect(readDevDatabaseState({ cwd: projectRoot })?.url).toBe('postgres://other')
    },
    BOOT_TIMEOUT,
  )

  test(
    'stopping releases the port, and stopping again is a quiet no-op',
    async () => {
      const database = await start()
      expect(await isPortFree(database.port, database.host)).toBe(false)

      await database.stop()
      expect(await isPortFree(database.port, database.host)).toBe(true)

      await expect(database.stop()).resolves.toBeUndefined()
      await expect(database.stop()).resolves.toBeUndefined()
      expect(await isPortFree(database.port, database.host)).toBe(true)
    },
    BOOT_TIMEOUT,
  )

  test(
    'a failure after the socket server has started leaves no port bound',
    async () => {
      let reported: string | undefined
      stateFileHook.onWrite = (state) => {
        reported = state.url
        throw new Error('the state file could not be written')
      }

      await expect(startDevDatabase({ cwd: projectRoot })).rejects.toThrow(
        'the state file could not be written',
      )

      if (reported === undefined) throw new Error('the socket server never reported a URL')
      const { port, hostname } = new URL(reported)
      expect(await isPortFree(Number(port), hostname)).toBe(true)
      expect(existsSync(path.join(projectRoot, '.opensaas', 'dev-db.json'))).toBe(false)
    },
    BOOT_TIMEOUT,
  )

  test(
    'an explicit host and connection ceiling are honoured',
    async () => {
      const database = await startDevDatabase({
        cwd: projectRoot,
        host: '127.0.0.1',
        maxConnections: 1,
      })
      started.push(database)

      expect(database.host).toBe('127.0.0.1')
      expect(database.url).toMatch(
        new RegExp(`^postgres://postgres:[0-9a-f]{32}@127\\.0\\.0\\.1:${database.port}/postgres$`),
      )
      expect((await ask(database.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )

  test.skipIf(!hasIpv6Loopback)(
    'an IPv6 host is bracketed into a parseable URL and listens on that address',
    async () => {
      const database = await startDevDatabase({ cwd: projectRoot, host: '::1' })
      started.push(database)

      const parsed = new URL(database.url)
      expect(parsed.hostname).toBe('[::1]')
      expect(parsed.port).toBe(String(database.port))
      expect(parsed.password).toMatch(/^[0-9a-f]{32}$/)

      const client = new pg.Client({
        host: '::1',
        port: database.port,
        user: 'postgres',
        password: parsed.password,
        database: 'postgres',
      })
      await client.connect()
      try {
        expect((await client.query('select 1 as one')).rows).toEqual([{ one: 1 }])
      } finally {
        await client.end()
      }
    },
    BOOT_TIMEOUT,
  )

  test(
    'a relative dataDir resolves against cwd, the same root the state file uses',
    async () => {
      const database = await startDevDatabase({
        cwd: projectRoot,
        dataDir: path.join('nested', 'dev-db'),
      })
      started.push(database)

      const expectedDataDir = path.join(projectRoot, 'nested', 'dev-db')
      expect(database.dataDir).toBe(expectedDataDir)
      expect(existsSync(expectedDataDir)).toBe(true)
      expect((await ask(database.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )

  test(
    'a second startDevDatabase against a dataDir already in use fails, leaving the first unharmed',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      const first = await startDevDatabase({ cwd: projectRoot, dataDir })
      started.push(first)

      const otherCwd = mkdtempSync(path.join(tmpdir(), 'opensaas-dev-db-'))
      await expect(startDevDatabase({ cwd: otherCwd, dataDir })).rejects.toThrow(
        DevDatabaseInUseError,
      )
      await expect(startDevDatabase({ cwd: otherCwd, dataDir })).rejects.toThrow(
        new RegExp(`pid ${process.pid}\\b`),
      )

      expect((await ask(first.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )

  test(
    'stopping releases the dataDir lock, so a fresh start against it succeeds',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      const first = await startDevDatabase({ cwd: projectRoot, dataDir })
      await first.stop()

      const second = await startDevDatabase({ cwd: projectRoot, dataDir })
      started.push(second)
      expect((await ask(second.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )

  test(
    'stopping leaves a dataDir lock another process has since claimed',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      const lockFile = path.join(dataDir, '.opensaas-dev-database.lock')
      const database = await startDevDatabase({ cwd: projectRoot, dataDir })
      const successor = JSON.stringify({ pid: process.ppid })
      writeFileSync(lockFile, successor, 'utf8')

      await database.stop()

      expect(readFileSync(lockFile, 'utf8')).toBe(successor)
    },
    BOOT_TIMEOUT,
  )

  test(
    'a data directory that fails to open is closed and its lock given up',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      const first = await startDevDatabase({ cwd: projectRoot, dataDir })
      await first.stop()
      writeFileSync(path.join(dataDir, 'global', 'pg_control'), '')
      const { PGlite } = await import('@electric-sql/pglite')
      const close = vi.spyOn(PGlite.prototype, 'close')

      try {
        await expect(startDevDatabase({ cwd: projectRoot, dataDir })).rejects.toThrow(
          DevDatabaseCorruptError,
        )
        expect(close).toHaveBeenCalledOnce()
        expect(existsSync(path.join(dataDir, '.opensaas-dev-database.lock'))).toBe(false)
      } finally {
        close.mockRestore()
      }
    },
    BOOT_TIMEOUT,
  )

  test(
    'a dataDir lock left by a pid nothing runs is replaced rather than honoured',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      mkdirSync(dataDir, { recursive: true })
      writeFileSync(
        path.join(dataDir, '.opensaas-dev-database.lock'),
        JSON.stringify({ pid: 2 ** 30 }),
        'utf8',
      )

      const database = await startDevDatabase({ cwd: projectRoot, dataDir })
      started.push(database)
      expect((await ask(database.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )

  test(
    'a start waiting its turn at a stale dataDir lock leaves the lock of the start ahead of it',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      const lockFile = path.join(dataDir, '.opensaas-dev-database.lock')
      const turn = `${lockFile}.claiming`
      mkdirSync(turn, { recursive: true })
      writeFileSync(lockFile, JSON.stringify({ pid: 2 ** 30 }), 'utf8')
      await Promise.all([import('@electric-sql/pglite'), import('@electric-sql/pglite-socket')])

      const waiting = startDevDatabase({ cwd: projectRoot, dataDir }).then(
        async (database) => {
          await database.stop()
          return undefined
        },
        (error: unknown) => error,
      )
      await new Promise((resolve) => setTimeout(resolve, 100))
      const winner = JSON.stringify({ pid: process.ppid })
      writeFileSync(lockFile, winner, 'utf8')
      rmSync(turn, { recursive: true })

      expect(await waiting).toBeInstanceOf(DevDatabaseInUseError)
      expect(readFileSync(lockFile, 'utf8')).toBe(winner)
      expect(existsSync(turn)).toBe(false)
    },
    BOOT_TIMEOUT,
  )

  test(
    'a turn left behind by a start that was killed is named in the refusal',
    async () => {
      const dataDir = path.join(projectRoot, 'dev-db')
      const turn = path.join(dataDir, '.opensaas-dev-database.lock.claiming')
      mkdirSync(turn, { recursive: true })

      await expect(startDevDatabase({ cwd: projectRoot, dataDir })).rejects.toThrow(turn)
      expect(existsSync(turn)).toBe(true)
    },
    BOOT_TIMEOUT,
  )

  test(
    'a dataDir lock recorded by a live pid with a stale start time is replaced (simulated reboot/pid wrap)',
    async () => {
      const observed = processStartTime(process.pid)
      if (observed === undefined) return

      const dataDir = path.join(projectRoot, 'dev-db')
      mkdirSync(dataDir, { recursive: true })
      writeFileSync(
        path.join(dataDir, '.opensaas-dev-database.lock'),
        JSON.stringify({ pid: process.pid, startedAt: observed - 60 * 60 * 1000 }),
        'utf8',
      )

      const database = await startDevDatabase({ cwd: projectRoot, dataDir })
      started.push(database)
      expect((await ask(database.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )

  test(
    'CREATE EXTENSION vector succeeds on an instance that requested it',
    async () => {
      const database = await startDevDatabase({ cwd: projectRoot, extensions: ['vector'] })
      started.push(database)

      await ask(database.url, 'create extension vector')
      const { rows } = await ask(
        database.url,
        "select extname from pg_extension where extname = 'vector'",
      )
      expect(rows).toEqual([{ extname: 'vector' }])
    },
    BOOT_TIMEOUT,
  )
})

describe('the resolved database', () => {
  const escape = readDatabaseEscape()
  let projectRoot: string
  let database: DevDatabase | undefined

  beforeEach(async () => {
    projectRoot = mkdtempSync(path.join(tmpdir(), 'opensaas-dev-db-'))
    if (escape.kind === 'unusable')
      throw new Error(
        `${escape.variable} is set to \`${escape.url}\`, which ${escape.fault}. This suite dials ` +
          `the URL the lookup reports, so leave the variable unset to exercise the dev database or ` +
          `point it at a Postgres server.`,
      )
    database = escape.kind === 'absent' ? await startDevDatabase({ cwd: projectRoot }) : undefined
  }, BOOT_TIMEOUT)

  afterEach(async () => {
    await database?.stop()
    database = undefined
    rmSync(projectRoot, { recursive: true, force: true })
  })

  test(
    'answers select 1 over the URL the lookup reports',
    async () => {
      const resolved = resolveDatabaseUrl({ cwd: projectRoot })
      expect(resolved.provenance).toBe(escape.kind === 'absent' ? 'dev-database' : 'env')
      expect((await ask(resolved.url, 'select 1 as one')).rows).toEqual([{ one: 1 }])
    },
    BOOT_TIMEOUT,
  )
})
