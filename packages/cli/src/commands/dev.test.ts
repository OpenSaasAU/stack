import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DevDatabaseInUseError, startDevDatabase } from '@opensaas/stack-core/dev-database'
import { assertNoHeldChange, findDatabaseConnection } from '@opensaas/stack-core/internal'
import { CONTROL_FILE, requestDatabaseUpdate } from '../dev/control.js'
import {
  ConfigLoadError,
  loadOpenSaasConfig as loadConfigFromDisk,
} from '../generator/config-load.js'
import { runPrismaCli } from '../generator/index.js'
import { resolveOutputPaths, stageWritePaths } from '../generator/output-paths.js'
import { devCommand } from './dev.js'
import { GenerationFailedError, generateCommand } from './generate.js'

const spawned = vi.hoisted(() => {
  const calls: { file: string; args: string[]; env: typeof process.env }[] = []
  return calls
})

const child = vi.hoisted(() => {
  const handlers = new Map<string, ((...args: unknown[]) => void)[]>()
  return {
    exitCode: null,
    signalCode: null,
    hold: false,
    kill: () => true,
    once(event: string, handler: (...args: unknown[]) => void) {
      handlers.set(event, [...(handlers.get(event) ?? []), handler])
      return this
    },
    emit(event: string, ...args: unknown[]) {
      for (const handler of handlers.get(event) ?? []) handler(...args)
    },
  }
})

vi.mock('child_process', () => ({
  spawn: (file: string, args: string[], options: { env: typeof process.env }) => {
    spawned.push({ file, args, env: options.env })
    if (!child.hold) setTimeout(() => child.emit('exit', 0, null), 0)
    return child
  },
}))

const stop = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))

vi.mock('@opensaas/stack-core/dev-database', () => ({
  DevDatabaseInUseError: class DevDatabaseInUseError extends Error {
    constructor(dataDir: string, pid: number) {
      super(`${dataDir} is already open in another process (pid ${pid})`)
    }
  },
  startDevDatabase: vi.fn().mockResolvedValue({
    url: 'postgres://postgres@127.0.0.1:54321/postgres',
    host: '127.0.0.1',
    port: 54321,
    dataDir: undefined,
    stateFile: 'dev-db.json',
    stop,
  }),
}))

vi.mock('@opensaas/stack-core/internal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@opensaas/stack-core/internal')>()
  return {
    ...actual,
    findDatabaseConnection: vi.fn(() => undefined),
  }
})

vi.mock('./generate.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./generate.js')>()
  return {
    ...actual,
    generateCommand: vi.fn().mockResolvedValue({
      paths: {},
      livePaths: {},
      prismaConfig: '',
      resolvedModules: [],
    }),
  }
})

vi.mock('../generator/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../generator/index.js')>()
  return {
    ...actual,
    loadOpenSaasConfig: vi.fn().mockResolvedValue({
      config: { db: { provider: 'postgresql' }, lists: {} },
      aliasWarnings: [],
      resolvedModules: [],
    }),
    runPrismaCli: vi.fn().mockResolvedValue({ exitCode: 0, signal: null, output: '', stdout: '' }),
  }
})

const watcherHandlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => void>())
const watcherApi = vi.hoisted(() => ({ add: vi.fn(), unwatch: vi.fn() }))
const watchCalls = vi.hoisted(() => [] as unknown[][])

vi.mock('chokidar', () => ({
  default: {
    watch: vi.fn((...args: unknown[]) => {
      watchCalls.push(args)
      return {
        on: (event: string, handler: (...args: unknown[]) => void) => {
          watcherHandlers.set(event, handler)
        },
        add: watcherApi.add,
        unwatch: watcherApi.unwatch,
        close: vi.fn().mockResolvedValue(undefined),
      }
    }),
  },
}))

const pastClockTick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30))

async function until(condition: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('Timed out waiting for the dev loop.')
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

describe('devCommand', () => {
  let tempDir: string
  let originalCwd: string
  let exitCode: number | undefined
  let originalExit: typeof process.exit
  let originalDatabaseUrl: string | undefined
  let revision = 0
  let pendingLoop: Promise<void> | undefined
  let loopSettled = false

  const startLoop = (options?: Parameters<typeof devCommand>[0]): Promise<void> => {
    pendingLoop = devCommand(options)
    pendingLoop.then(
      () => (loopSettled = true),
      () => (loopSettled = true),
    )
    return pendingLoop
  }

  const editConfig = (): void => {
    revision += 1
    fs.writeFileSync(
      path.join(tempDir, 'opensaas.config.ts'),
      `export default { revision: ${revision} }\n`,
    )
  }

  const originalIsTTY = process.stdin.isTTY

  beforeEach(() => {
    process.stdin.isTTY = true
    vi.clearAllMocks()
    spawned.length = 0
    watcherHandlers.clear()
    watchCalls.length = 0
    child.hold = false
    pendingLoop = undefined
    loopSettled = false

    originalDatabaseUrl = process.env.DATABASE_URL
    delete process.env.DATABASE_URL

    tempDir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'dev-test-'))
    originalCwd = process.cwd()
    process.chdir(tempDir)

    originalExit = process.exit
    exitCode = undefined
    process.exit = vi.fn((code?: number) => {
      exitCode = code
      throw new Error(`process.exit(${code})`)
    }) as never

    fs.writeFileSync(path.join(tempDir, 'opensaas.config.ts'), 'export default {}\n')
  })

  afterEach(async () => {
    if (pendingLoop !== undefined) {
      if (!loopSettled) child.emit('exit', 0, null)
      await pendingLoop.catch(() => {})
    }
    process.stdin.isTTY = originalIsTTY
    process.chdir(originalCwd)
    process.exit = originalExit
    process.exitCode = 0
    vi.unstubAllEnvs()
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = originalDatabaseUrl
    fs.rmSync(tempDir, { recursive: true, force: true })
  })

  it('refuses a directory with no opensaas.config.ts', async () => {
    fs.unlinkSync(path.join(tempDir, 'opensaas.config.ts'))

    await expect(startLoop()).rejects.toThrow('process.exit(1)')
    expect(exitCode).toBe(1)
  })

  it('runs `next dev` when the invocation names no command', async () => {
    await startLoop()

    expect(spawned).toHaveLength(1)
    expect(spawned[0]?.file).toBe('next')
    expect(spawned[0]?.args).toEqual(['dev'])
  })

  it('runs the command given after `--`, and hands the child a blank database URL', async () => {
    process.env.DATABASE_URL = 'postgres://someone@example.test:5432/inherited'
    await startLoop({ appCommand: ['node', 'server.mjs'] })

    expect(spawned[0]?.file).toBe('node')
    expect(spawned[0]?.args).toEqual(['server.mjs'])
    expect(spawned[0]?.env.DATABASE_URL).toBe('')
    expect(stop).toHaveBeenCalled()
  })

  it('starts no dev database and passes the environment through when a URL is already resolved', async () => {
    vi.mocked(findDatabaseConnection).mockReturnValueOnce({
      url: 'postgres://someone@example.test:5432/inherited',
      provenance: 'env',
    })
    process.env.DATABASE_URL = 'postgres://someone@example.test:5432/inherited'

    await startLoop({ appCommand: ['node', 'server.mjs'], yes: true })

    expect(startDevDatabase).not.toHaveBeenCalled()
    expect(spawned[0]?.env.DATABASE_URL).toBe('postgres://someone@example.test:5432/inherited')
  })

  it('refuses a second loop under the escape, naming the first', async () => {
    fs.mkdirSync(path.dirname(path.join(tempDir, CONTROL_FILE)), { recursive: true })
    fs.writeFileSync(
      path.join(tempDir, CONTROL_FILE),
      JSON.stringify({ pid: process.pid, port: 1, token: 'x' }),
    )
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    await startLoop({ yes: true })

    expect(spawned).toHaveLength(0)
    expect(process.exitCode).toBe(1)
    expect(error.mock.calls.flat().join('\n')).toContain(`pid ${process.pid}`)
    expect(fs.existsSync(path.join(tempDir, CONTROL_FILE))).toBe(true)
  })

  it('boots normally when the control file names a dead process', async () => {
    vi.mocked(findDatabaseConnection).mockReturnValueOnce({
      url: 'postgres://someone@example.test:5432/inherited',
      provenance: 'env',
    })
    fs.mkdirSync(path.dirname(path.join(tempDir, CONTROL_FILE)), { recursive: true })
    fs.writeFileSync(
      path.join(tempDir, CONTROL_FILE),
      JSON.stringify({ pid: 2 ** 22 + 12345, port: 1, token: 'x' }),
    )

    await startLoop({ yes: true })

    expect(spawned).toHaveLength(1)
  })

  it('takes the escape from a DATABASE_URL in the project .env, with nothing in the shell', async () => {
    fs.writeFileSync(
      path.join(tempDir, '.env'),
      'DATABASE_URL=postgres://someone@example.test:5432/from-dotenv\n',
    )
    vi.mocked(findDatabaseConnection).mockImplementationOnce(() => {
      const url = process.env.DATABASE_URL
      return url === undefined || url.length === 0 ? undefined : { url, provenance: 'env' as const }
    })

    await startLoop({ appCommand: ['node', 'server.mjs'], yes: true })

    expect(startDevDatabase).not.toHaveBeenCalled()
    expect(stop).not.toHaveBeenCalled()
    expect(spawned[0]?.env.DATABASE_URL).toBe('postgres://someone@example.test:5432/from-dotenv')
  })

  it('takes the escape from a DATABASE_URL in .env.local and names the file', async () => {
    fs.writeFileSync(
      path.join(tempDir, '.env.local'),
      'DATABASE_URL=postgres://someone@example.test:5432/from-local\n',
    )
    vi.mocked(findDatabaseConnection).mockImplementationOnce(() => {
      const url = process.env.DATABASE_URL
      return url === undefined || url.length === 0 ? undefined : { url, provenance: 'env' as const }
    })
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    await startLoop({ appCommand: ['node', 'server.mjs'] })

    expect(startDevDatabase).not.toHaveBeenCalled()
    expect(log.mock.calls.flat().join('\n')).toContain('DATABASE_URL from .env.local')
    log.mockRestore()
  })

  it('names DIRECT_DATABASE_URL when it outranks a DATABASE_URL from .env.local', async () => {
    fs.writeFileSync(
      path.join(tempDir, '.env.local'),
      'DATABASE_URL=postgres://someone@example.test:5432/a\nDIRECT_DATABASE_URL=postgres://someone@example.test:5432/b\n',
    )
    vi.mocked(findDatabaseConnection).mockImplementationOnce(() => {
      const url = process.env.DIRECT_DATABASE_URL
      return url === undefined ? undefined : { url, provenance: 'env' as const }
    })
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    await startLoop({ appCommand: ['node', 'server.mjs'] })

    expect(log.mock.calls.flat().join('\n')).toContain('DIRECT_DATABASE_URL from .env.local')
    log.mockRestore()
    delete process.env.DIRECT_DATABASE_URL
  })

  it('keeps the plain message for a DATABASE_URL from .env', async () => {
    fs.writeFileSync(
      path.join(tempDir, '.env'),
      'DATABASE_URL=postgres://someone@example.test:5432/from-dotenv\n',
    )
    vi.mocked(findDatabaseConnection).mockImplementationOnce(() => {
      const url = process.env.DATABASE_URL
      return url === undefined || url.length === 0 ? undefined : { url, provenance: 'env' as const }
    })
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    await startLoop({ appCommand: ['node', 'server.mjs'] })

    const output = log.mock.calls.flat().join('\n')
    expect(output).toContain('DATABASE_URL is set: using it')
    expect(output).not.toContain('DATABASE_URL from')
    log.mockRestore()
  })

  it('refuses a non-Postgres connection variable before starting anything', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('DATABASE_URL', 'file:./dev.db')

    await expect(startLoop()).rejects.toThrow('process.exit(1)')

    const printed = error.mock.calls.flat().join('\n')
    error.mockRestore()
    expect(printed).toContain('DATABASE_URL')
    expect(printed).toContain('file:')
    expect(startDevDatabase).not.toHaveBeenCalled()
    expect(spawned).toHaveLength(0)
  })

  it('stops the dev database when the boot sequence fails before the app starts', async () => {
    vi.mocked(runPrismaCli).mockRejectedValueOnce(new Error('The `prisma` CLI is not installed'))

    await expect(startLoop()).rejects.toThrow('The `prisma` CLI is not installed')
    expect(spawned).toHaveLength(0)
    expect(stop).toHaveBeenCalled()
  })

  it('prints a second loop refusal as a plain message, not the error object', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(startDevDatabase).mockRejectedValueOnce(new DevDatabaseInUseError('/data', 4242))

    await startLoop()

    const printed = error.mock.calls.flat()
    error.mockRestore()
    expect(printed).toHaveLength(1)
    expect(typeof printed[0]).toBe('string')
    expect(printed[0]).toContain('Another `opensaas dev` already holds the dev database')
    expect(process.exitCode).toBe(1)
    expect(spawned).toHaveLength(0)
  })

  it('runs the loop async stop() when boot generation fails, rather than exiting the process (#1223)', async () => {
    vi.mocked(generateCommand).mockRejectedValueOnce(
      new GenerationFailedError('config surface invalid'),
    )

    await startLoop()

    expect(exitCode).toBeUndefined()
    expect(process.exit).not.toHaveBeenCalled()
    expect(process.exitCode).toBe(1)
    expect(spawned).toHaveLength(0)
    expect(stop).toHaveBeenCalled()
  })

  it('has signal handlers installed before the dev database starts, and removes them after', async () => {
    const baseline = process.listenerCount('SIGINT')
    let installedWhenStarting = 0
    vi.mocked(startDevDatabase).mockImplementationOnce(async () => {
      installedWhenStarting = process.listenerCount('SIGINT')
      return {
        url: 'postgres://postgres@127.0.0.1:54321/postgres',
        host: '127.0.0.1',
        port: 54321,
        dataDir: undefined,
        stateFile: path.join(tempDir, '.opensaas', 'dev-db.json'),
        stop,
      }
    })

    await startLoop({ appCommand: ['node', 'server.mjs'] })

    expect(installedWhenStarting).toBe(baseline + 1)
    expect(process.listenerCount('SIGINT')).toBe(baseline)
  })

  it('refuses `db update` when a refused generation replaced the parked one', async () => {
    child.hold = true

    const { paths: live } = resolveOutputPaths(tempDir)
    const stagingDir = path.join(tempDir, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    let stagedGenerations = 0
    vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
      if (options.stagingDir === undefined) {
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      }
      stagedGenerations += 1
      if (stagedGenerations > 1) throw new Error('config surface invalid')
      fs.mkdirSync(path.dirname(staged.contractModule), { recursive: true })
      fs.writeFileSync(staged.contractModule, 'the parked generation', 'utf-8')
      return {
        paths: staged,
        livePaths: live,
        prismaConfig: staged.prismaConfig,
        resolvedModules: [],
      }
    })

    const destructivePlan = JSON.stringify({
      ok: true,
      result: {
        accessChanges: [],
        operations: [{ label: 'drop Post.title', operationClass: 'destructive' }],
      },
    })
    vi.mocked(runPrismaCli).mockImplementation(async () => ({
      exitCode: 0,
      signal: null,
      output: destructivePlan,
      stdout: destructivePlan,
    }))

    startLoop({ appCommand: ['node', 'server.mjs'] })

    await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

    const change = watcherHandlers.get('change')
    expect(change).toBeDefined()

    editConfig()
    change?.()
    await until(() => stagedGenerations === 1)
    expect(fs.existsSync(staged.contractModule)).toBe(true)

    editConfig()
    change?.()
    await until(() => stagedGenerations === 2)

    const said: string[] = []
    const ok = await requestDatabaseUpdate(tempDir, 'abc', (message) => said.push(message))

    expect(ok).toBe(false)
    expect(said.join('\n')).toContain('Nothing was staged')
    expect(fs.existsSync(live.contractModule)).toBe(false)

    child.emit('exit', 0, null)
    await pendingLoop
  })

  describe('a boot whose staged config warns', () => {
    const boot = async (operationClass: 'destructive' | 'additive'): Promise<string[]> => {
      process.stdin.isTTY = false
      const { paths: live } = resolveOutputPaths(tempDir)
      const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))
      for (const file of [live.contractJson, path.join(live.opensaasDir, 'context.ts')]) {
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, '{}')
      }
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        options.onWithheldWarning?.('Comment.label needs its object form')
        const paths = options.stagingDir === undefined ? live : staged
        return { paths, livePaths: live, prismaConfig: paths.prismaConfig, resolvedModules: [] }
      })
      const stdout = JSON.stringify({
        ok: true,
        result: { accessChanges: [], operations: [{ label: 'alter Post', operationClass }] },
      })
      vi.mocked(runPrismaCli).mockResolvedValue({
        exitCode: 0,
        signal: null,
        output: stdout,
        stdout,
      })
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      try {
        await startLoop({ appCommand: ['node', 'server.mjs'] })
        return warn.mock.calls.map((parts) => parts.join(' '))
      } finally {
        warn.mockRestore()
      }
    }

    it('prints the warnings when the change is held back', async () => {
      expect(await boot('destructive')).toEqual(['Comment.label needs its object form'])
    })

    it('leaves them to the generation that follows when nothing is held back', async () => {
      expect(await boot('additive')).toEqual([])
    })
  })

  it('refuses a pack the running Dev database did not load, before planning', async () => {
    child.hold = true
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    startLoop({ appCommand: ['node', 'server.mjs'] })
    await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

    const withPack = {
      db: {
        provider: 'postgresql',
        extensions: [{ name: 'pgvector', from: '@prisma/orm-extension-pgvector' }],
      },
      lists: {},
    } as never
    vi.mocked(generateCommand).mockImplementationOnce(async (options) => {
      options?.checkConfig?.(withPack)
      throw new Error('generation should have been refused')
    })
    vi.mocked(runPrismaCli).mockClear()

    editConfig()
    watcherHandlers.get('change')?.()
    await until(() => log.mock.calls.some((call) => String(call[0]).includes('Restart')))

    expect(runPrismaCli).not.toHaveBeenCalled()

    child.emit('exit', 0, null)
    await pendingLoop
  })

  it('applies a parked destructive plan only when `db update` names its id', async () => {
    child.hold = true
    const said: string[] = []
    vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => {
      said.push(parts.map((part) => String(part)).join(' '))
    })

    const { paths: live } = resolveOutputPaths(tempDir)
    const stagingDir = path.join(tempDir, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)
    vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
      if (options.stagingDir === undefined) {
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      }
      fs.mkdirSync(path.dirname(staged.contractModule), { recursive: true })
      fs.writeFileSync(staged.contractModule, 'the parked generation', 'utf-8')
      return {
        paths: staged,
        livePaths: live,
        prismaConfig: staged.prismaConfig,
        resolvedModules: [],
      }
    })

    const destructivePlan = JSON.stringify({
      ok: true,
      result: {
        accessChanges: [],
        dataLoss: [{ argument: 'Post.title' }],
        operations: [{ label: 'drop Post.title', operationClass: 'destructive' }],
      },
    })
    vi.mocked(runPrismaCli).mockImplementation(async () => ({
      exitCode: 0,
      signal: null,
      output: destructivePlan,
      stdout: destructivePlan,
    }))

    startLoop({ appCommand: ['node', 'server.mjs'] })
    await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

    editConfig()
    watcherHandlers.get('change')?.()
    await until(() => said.join('\n').includes('db:update --plan'))
    const id = /db:update --plan ([0-9a-f]+)/.exec(said.join('\n'))?.[1]
    expect(id).toBeDefined()
    expect(said.join('\n')).not.toContain('--delete')

    const applyCalls = (): string[][] =>
      vi
        .mocked(runPrismaCli)
        .mock.calls.map(([, args]) => [...args])
        .filter((args) => !args.includes('--dry-run') && args.includes('--no-interactive'))

    const refusedWithoutId: string[] = []
    expect(await requestDatabaseUpdate(tempDir, undefined, (m) => refusedWithoutId.push(m))).toBe(
      false,
    )
    expect(refusedWithoutId.join('\n')).toContain(`--plan ${id}`)

    const refusedWrongId: string[] = []
    expect(await requestDatabaseUpdate(tempDir, 'deadbeef', (m) => refusedWrongId.push(m))).toBe(
      false,
    )
    expect(applyCalls()).toHaveLength(0)
    expect(fs.existsSync(live.contractModule)).toBe(false)

    await pastClockTick()
    expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(true)
    const applied = applyCalls()
    expect(applied).toHaveLength(1)
    expect(applied[0]).toEqual(expect.arrayContaining(['--delete', 'Post.title']))

    child.emit('exit', 0, null)
    await new Promise((resolve) => setTimeout(resolve, 50))
    child.emit('exit', 0, null)
    await pendingLoop
  })

  it('asks again when a rename would lose data the parked plan did not list', async () => {
    child.hold = true
    const { paths: live } = resolveOutputPaths(tempDir)
    const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))
    vi.mocked(generateCommand).mockImplementation(async (options = {}) => ({
      paths: options.stagingDir === undefined ? live : staged,
      livePaths: live,
      prismaConfig: 'prisma.config.ts',
      resolvedModules: [],
    }))

    const planLosing = (field: string): string =>
      JSON.stringify({
        ok: true,
        result: {
          accessChanges: [],
          dataLoss: [{ argument: field }],
          operations: [{ label: `drop ${field}`, operationClass: 'destructive' }],
        },
      })
    vi.mocked(runPrismaCli).mockImplementation(async (_cwd, args) => {
      const stdout = planLosing(args.includes('--rename') ? 'Post.body' : 'Post.title')
      return { exitCode: 0, signal: null, output: stdout, stdout }
    })

    startLoop({ appCommand: ['node', 'server.mjs'] })
    await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

    const applied = (): string[][] =>
      vi
        .mocked(runPrismaCli)
        .mock.calls.map(([, args]) => [...args])
        .filter((args) => !args.includes('--dry-run') && args.includes('--no-interactive'))
    const request = async (plan: string | undefined): Promise<{ ok: boolean; said: string }> => {
      await pastClockTick()
      const said: string[] = []
      const ok = await requestDatabaseUpdate(tempDir, plan, (line) => said.push(line), [
        'Post.title:Post.heading',
      ])
      return { ok, said: said.join('\n') }
    }

    const plain: string[] = []
    await requestDatabaseUpdate(tempDir, undefined, (line) => plain.push(line))
    const parkedId = /Plan id: ([0-9a-f]+)/.exec(plain.join('\n'))?.[1]

    const refused = await request(parkedId)
    expect(refused.ok).toBe(false)
    expect(refused.said).toContain('drop Post.body')
    expect(applied()).toHaveLength(0)

    const renamedId = /Plan id: ([0-9a-f]+)/.exec(refused.said)?.[1]
    expect(renamedId).not.toBe(parkedId)
    expect((await request(renamedId)).ok).toBe(true)
    expect(applied()[0]).toEqual(
      expect.arrayContaining(['--rename', 'Post.title:Post.heading', '--delete', 'Post.body']),
    )

    child.emit('exit', 0, null)
    await new Promise((resolve) => setTimeout(resolve, 50))
    child.emit('exit', 0, null)
    await pendingLoop
  })

  describe('generating from what is on disk', () => {
    const planFor = (operations: { label: string; operationClass: string }[]): string =>
      JSON.stringify({
        ok: true,
        result: {
          accessChanges: [],
          dataLoss: operations
            .filter((operation) => operation.operationClass === 'destructive')
            .map((operation) => ({ argument: operation.label })),
          operations,
        },
      })

    let said: string[]
    let live: ReturnType<typeof resolveOutputPaths>['paths']
    let staged: ReturnType<typeof stageWritePaths>
    let stagedGenerations: number
    let dropped: boolean
    let beforeLoad: (() => void) | undefined
    let duringGeneration: (() => void) | undefined
    let duringDryRun: (() => void) | undefined
    let duringApply: (() => void) | undefined

    const configFile = (): string => path.join(tempDir, 'opensaas.config.ts')

    const saveFields = (fields: readonly string[]): void => {
      fs.writeFileSync(configFile(), `export default { fields: ${JSON.stringify(fields)} }\n`)
    }

    const listsFile = (): string => path.join(tempDir, 'lists.ts')

    const saveLists = (fields: readonly string[]): void => {
      fs.writeFileSync(listsFile(), `export const fields = ${JSON.stringify(fields)}\n`)
    }

    const splitConfigSource = "import { fields } from './lists.js'\nexport default { fields }\n"

    const splitTheConfig = async (): Promise<void> => {
      saveLists(['title'])
      await save(() => fs.writeFileSync(configFile(), splitConfigSource))
    }

    const save = async (write: () => void): Promise<void> => {
      const before = said.length
      write()
      watcherHandlers.get('change')?.()
      await until(() =>
        said.slice(before).some((line) => /applied:|Plan id:|last good contract/.test(line)),
      )
      await new Promise((resolve) => setTimeout(resolve, 50))
    }

    const destructiveApplies = (): string[][] =>
      vi
        .mocked(runPrismaCli)
        .mock.calls.map(([, args]) => [...args])
        .filter((args) => args.includes('--delete'))

    const parkedId = (): string | undefined => /Plan id: ([0-9a-f]+)/.exec(said.join('\n'))?.[1]

    beforeEach(async () => {
      child.hold = true
      said = []
      stagedGenerations = 0
      dropped = false
      beforeLoad = undefined
      duringGeneration = undefined
      duringDryRun = undefined
      duringApply = undefined
      vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => {
        said.push(parts.map((part) => String(part)).join(' '))
      })

      live = resolveOutputPaths(tempDir).paths
      staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))

      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [],
          }
        }
        const load = beforeLoad
        beforeLoad = undefined
        load?.()
        const { config, resolvedModules } = await loadConfigFromDisk(tempDir, configFile()).catch(
          (error: unknown) => {
            throw new GenerationFailedError(
              error instanceof Error ? error.message : String(error),
              error instanceof ConfigLoadError ? error.resolvedModules : [],
            )
          },
        )
        stagedGenerations += 1
        const hook = duringGeneration
        duringGeneration = undefined
        hook?.()
        fs.mkdirSync(path.dirname(staged.contractModule), { recursive: true })
        fs.writeFileSync(staged.contractModule, JSON.stringify(config), 'utf-8')
        fs.mkdirSync(path.dirname(staged.contractJson), { recursive: true })
        fs.writeFileSync(staged.contractJson, JSON.stringify(config), 'utf-8')
        return {
          paths: staged,
          livePaths: live,
          prismaConfig: staged.prismaConfig,
          resolvedModules,
        }
      })

      vi.mocked(runPrismaCli).mockImplementation(async (_cwd, args) => {
        const contract = fs.existsSync(staged.contractModule)
          ? fs.readFileSync(staged.contractModule, 'utf-8')
          : 'title'
        const stdout = planFor(
          contract.includes('title') || dropped
            ? []
            : [
                { label: 'drop Post.title', operationClass: 'destructive' },
                ...(contract.includes('wider')
                  ? [{ label: 'drop Post.wider', operationClass: 'destructive' }]
                  : []),
              ],
        )
        if (args.includes('--dry-run')) {
          const hook = duringDryRun
          duringDryRun = undefined
          hook?.()
        } else if (args.includes('--no-interactive')) {
          const hook = duringApply
          duringApply = undefined
          hook?.()
          if (args.includes('--delete')) dropped = true
        }
        return { exitCode: 0, signal: null, output: stdout, stdout }
      })

      saveFields(['title'])
      startLoop({ appCommand: ['node', 'server.mjs'] })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))
    })

    it('keeps following the config after a save that failed to load', async () => {
      const contract = (): string => fs.readFileSync(live.contractModule, 'utf-8')

      await save(() => fs.writeFileSync(configFile(), 'export default {{{\n'))
      expect(said.join('\n')).toContain('Generation failed')

      await save(() => saveFields(['title', 'c']))
      expect(contract()).toContain('"c"')

      await save(() => saveFields(['title', 'c', 'd']))
      expect(contract()).toContain('"d"')

      await save(() => saveFields(['title', 'c', 'd', 'e']))
      expect(contract()).toContain('"e"')
    })

    it('says a save that needed no schema change was applied, and stages it with warnings only', async () => {
      const before = said.length

      await save(() => saveFields(['title', 'c']))

      expect(said.slice(before)).toEqual([
        expect.stringContaining('Config changed'),
        expect.stringContaining('Config applied: the database needed no change.'),
      ])
      expect(vi.mocked(generateCommand).mock.lastCall?.[0]).toMatchObject({ output: 'warnings' })
    })

    it('watches a newly imported module whose load failed, so fixing it reloads the config', async () => {
      fs.writeFileSync(listsFile(), 'export const fields = [\n')
      await save(() => fs.writeFileSync(configFile(), splitConfigSource))
      expect(said.join('\n')).toContain('Generation failed')
      expect(watcherApi.add).toHaveBeenCalledWith(expect.arrayContaining([listsFile()]))

      await save(() => saveLists(['title', 'fixed']))
      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('"fixed"')
    })

    it('cancels a parked drop when the config is reverted', async () => {
      const original = fs.readFileSync(configFile(), 'utf-8')

      await save(() => fs.writeFileSync(configFile(), "throw new Error('boom')\n"))
      await save(() => saveFields(['body']))
      const id = parkedId()
      expect(id).toBeDefined()

      said.length = 0
      await save(() => fs.writeFileSync(configFile(), original))
      expect(said.join('\n')).not.toContain('Plan id:')
      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('title')

      const replied: string[] = []
      expect(await requestDatabaseUpdate(tempDir, id, (message) => replied.push(message))).toBe(
        false,
      )
      expect(replied.join('\n')).toContain('no longer current')
      expect(destructiveApplies()).toHaveLength(0)
      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('title')
    })

    describe('when a save after a held-back drop does not go through', () => {
      const appIsStopped = (): boolean => {
        try {
          assertNoHeldChange(tempDir)
          return false
        } catch {
          return true
        }
      }

      const holdADrop = async (): Promise<string> => {
        await save(() => saveFields(['body']))
        const id = parkedId()
        if (id === undefined) throw new Error('No plan was held back')
        expect(() => assertNoHeldChange(tempDir)).toThrow(id)
        return id
      }

      const failNextPlan = async (): Promise<void> => {
        vi.mocked(runPrismaCli).mockResolvedValueOnce({
          exitCode: 1,
          signal: null,
          output: 'database is not reachable',
          stdout: '',
        })
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const planned = vi.mocked(runPrismaCli).mock.calls.length
        saveFields(['body', 'extra'])
        watcherHandlers.get('change')?.()
        await until(() => vi.mocked(runPrismaCli).mock.calls.length > planned)
        await new Promise((resolve) => setTimeout(resolve, 50))
      }

      it('still stops the app when the config does not generate, without the old plan id', async () => {
        const id = await holdADrop()

        await save(() => fs.writeFileSync(configFile(), 'export default {{{\n'))

        expect(() => assertNoHeldChange(tempDir)).toThrow('config on disk is not applied')
        expect(() => assertNoHeldChange(tempDir)).not.toThrow(id)
      })

      it('still stops the app when the change cannot be planned, without the old plan id', async () => {
        const id = await holdADrop()

        await failNextPlan()

        expect(() => assertNoHeldChange(tempDir)).toThrow('config on disk is not applied')
        expect(() => assertNoHeldChange(tempDir)).not.toThrow(id)
      })

      it('still stops the app when `db update` cannot generate', async () => {
        const id = await holdADrop()
        fs.writeFileSync(configFile(), 'export default {{{\n')

        expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)

        expect(() => assertNoHeldChange(tempDir)).toThrow('config on disk is not applied')
      })

      it('offers the plan again when the edit that failed is undone', async () => {
        const id = await holdADrop()
        await save(() => fs.writeFileSync(configFile(), 'export default {{{\n'))

        await save(() => saveFields(['body']))

        expect(() => assertNoHeldChange(tempDir)).toThrow(id)
      })

      it('lets the app run again once a later save is applied', async () => {
        await holdADrop()
        await failNextPlan()
        expect(appIsStopped()).toBe(true)

        await save(() => saveFields(['title']))

        expect(appIsStopped()).toBe(false)
      })
    })

    it('refuses a parked plan whose revert the watcher has not reported yet', async () => {
      const original = fs.readFileSync(configFile(), 'utf-8')

      await save(() => saveFields(['body']))
      const id = parkedId()
      expect(id).toBeDefined()

      fs.writeFileSync(configFile(), original)

      const generationsBefore = stagedGenerations
      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
      expect(stagedGenerations).toBe(generationsBefore + 1)
      expect(destructiveApplies()).toHaveLength(0)
      expect(fs.existsSync(live.contractModule)).toBe(false)
    })

    it('refuses a parked plan whose revert inside a split config the watcher has not reported yet', async () => {
      await splitTheConfig()
      await save(() => saveLists(['body']))
      const id = parkedId()
      expect(id).toBeDefined()

      saveLists(['title'])

      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
      expect(destructiveApplies()).toHaveLength(0)
    })

    it('does not take a module revert during the dry run for reconciled, when the watcher parks', async () => {
      await splitTheConfig()
      said.length = 0
      duringDryRun = () => saveLists(['title'])
      await save(() => saveLists(['body']))
      const id = parkedId()
      expect(id).toBeDefined()

      said.length = 0
      await save(() => {})
      expect(said.join('\n')).toContain('Config applied')

      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
      expect(destructiveApplies()).toHaveLength(0)
    })

    it('does not take a module revert during generation for reconciled', async () => {
      await splitTheConfig()
      said.length = 0
      duringGeneration = () => saveLists(['title'])
      await save(() => saveLists(['body']))
      const id = parkedId()
      expect(id).toBeDefined()

      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
      expect(destructiveApplies()).toHaveLength(0)
    })

    it('does not take a module revert during the dry run for reconciled, when a request parks', async () => {
      await splitTheConfig()
      saveLists(['body'])
      duringDryRun = () => saveLists(['title'])

      const parking: string[] = []
      expect(await requestDatabaseUpdate(tempDir, undefined, (m) => parking.push(m))).toBe(false)
      const id = /Plan id: ([0-9a-f]+)/.exec(parking.join('\n'))?.[1]
      expect(id).toBeDefined()

      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
      expect(destructiveApplies()).toHaveLength(0)
    })

    it.each([
      ['the watcher', true],
      ['a request', false],
    ])(
      'refuses a drop parked by %s from a new module reverted once it was read',
      async (_, watched) => {
        const v2 = path.join(tempDir, 'lists-v2.ts')
        const writeV2 = (fields: readonly string[]): void => {
          fs.writeFileSync(v2, `export const fields = ${JSON.stringify(fields)}\n`)
        }
        const importV2 = (): void => {
          fs.writeFileSync(
            configFile(),
            "import { fields } from './lists-v2.js'\nexport default { fields }\n",
          )
        }
        writeV2(['body'])
        duringGeneration = () => writeV2(['title'])

        let id: string | undefined
        if (watched) {
          await save(importV2)
          id = parkedId()
        } else {
          importV2()
          const parking: string[] = []
          expect(await requestDatabaseUpdate(tempDir, undefined, (m) => parking.push(m))).toBe(
            false,
          )
          id = /Plan id: ([0-9a-f]+)/.exec(parking.join('\n'))?.[1]
        }
        expect(id).toBeDefined()

        expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
        expect(destructiveApplies()).toHaveLength(0)
      },
    )

    it.each([
      ['the config', async (): Promise<(fields: readonly string[]) => void> => saveFields],
      [
        'a module',
        async (): Promise<(fields: readonly string[]) => void> => {
          await splitTheConfig()
          return saveLists
        },
      ],
    ])(
      'refuses a drop generation read from %s between two saves of one staging',
      async (_, prepare) => {
        const write = await prepare()
        write(['title', 'x'])
        beforeLoad = () => write(['body'])
        duringGeneration = () => write(['title', 'x'])

        said.length = 0
        watcherHandlers.get('change')?.()
        await until(() => said.join('\n').includes('Plan id:'))
        const id = parkedId()

        expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
        expect(destructiveApplies()).toHaveLength(0)
      },
    )

    it('refuses to apply when a module is reverted during the dry run', async () => {
      await splitTheConfig()
      await save(() => saveLists(['body']))
      const id = parkedId()
      duringDryRun = () => saveLists(['title'])

      const replied: string[] = []
      expect(await requestDatabaseUpdate(tempDir, id, (m) => replied.push(m))).toBe(false)

      expect(replied.join('\n')).toContain('config changed')
      expect(destructiveApplies()).toHaveLength(0)
    })

    it('refuses to apply when the config is reverted during the dry run', async () => {
      const original = fs.readFileSync(configFile(), 'utf-8')
      await save(() => saveFields(['body']))
      const id = parkedId()
      duringDryRun = () => fs.writeFileSync(configFile(), original)

      const replied: string[] = []
      expect(await requestDatabaseUpdate(tempDir, id, (m) => replied.push(m))).toBe(false)

      expect(replied.join('\n')).toContain('config changed')
      expect(destructiveApplies()).toHaveLength(0)
    })

    it('refuses to apply when a module this request first reached is reverted during the dry run', async () => {
      await save(() => saveFields(['body']))
      const id = parkedId()

      saveLists(['body'])
      fs.writeFileSync(configFile(), splitConfigSource)
      duringDryRun = () => saveLists(['title'])

      const replied: string[] = []
      expect(await requestDatabaseUpdate(tempDir, id, (m) => replied.push(m))).toBe(false)

      expect(replied.join('\n')).toContain('config changed')
      expect(destructiveApplies()).toHaveLength(0)
    })

    it('refuses when a module only this request reached is restored after the load read it', async () => {
      await save(() => saveFields(['body']))
      const id = parkedId()

      saveLists(['body'])
      fs.writeFileSync(configFile(), splitConfigSource)
      duringGeneration = () => saveLists(['title'])

      const replied: string[] = []
      expect(await requestDatabaseUpdate(tempDir, id, (m) => replied.push(m))).toBe(false)

      expect(replied.join('\n')).toContain('config changed')
      expect(destructiveApplies()).toHaveLength(0)
    })

    it.each([
      ['the config', async (): Promise<(fields: readonly string[]) => void> => saveFields],
      [
        'a module',
        async (): Promise<(fields: readonly string[]) => void> => {
          await splitTheConfig()
          return saveLists
        },
      ],
    ])(
      'refuses two saves of %s that leave its bytes where the request found them',
      async (_, prepare) => {
        const write = await prepare()
        await save(() => write(['body']))
        const id = parkedId()
        await save(() => write(['title']))

        beforeLoad = () => write(['body'])
        duringGeneration = () => write(['title'])

        const replied: string[] = []
        expect(await requestDatabaseUpdate(tempDir, id, (m) => replied.push(m))).toBe(false)

        expect(replied.join('\n')).toContain('config changed')
        expect(destructiveApplies()).toHaveLength(0)
      },
    )

    it('refuses when a module the load reported is gone by the apply', async () => {
      await splitTheConfig()
      await save(() => saveLists(['body']))
      duringDryRun = () => fs.rmSync(listsFile())

      const replied: string[] = []
      expect(await requestDatabaseUpdate(tempDir, parkedId(), (m) => replied.push(m))).toBe(false)

      expect(replied.join('\n')).toContain('config changed')
      expect(destructiveApplies()).toHaveLength(0)
    })

    it('puts the migration refs back when it refuses', async () => {
      const ref = path.join(tempDir, 'migrations', 'app', 'refs', 'db.json')
      fs.mkdirSync(path.dirname(ref), { recursive: true })
      fs.writeFileSync(ref, 'the loop found this')
      duringDryRun = () => fs.writeFileSync(ref, 'the dry run moved this')

      expect(await requestDatabaseUpdate(tempDir, 'deadbeef', () => {})).toBe(false)

      expect(fs.readFileSync(ref, 'utf-8')).toBe('the loop found this')
    })

    it('does not refuse a request whose inputs did not move', async () => {
      await splitTheConfig()
      await save(() => saveLists(['body']))

      const replied: string[] = []
      expect(await requestDatabaseUpdate(tempDir, parkedId(), (m) => replied.push(m))).toBe(true)
      expect(replied.join('\n')).not.toContain('config changed')

      child.emit('exit', 0, null)
      await new Promise((resolve) => setTimeout(resolve, 50))
      child.emit('exit', 0, null)
      await pendingLoop
    })

    it('watches a module first reached by a generation a request parked', async () => {
      saveLists(['body'])
      fs.writeFileSync(configFile(), splitConfigSource)
      const parking: string[] = []
      expect(await requestDatabaseUpdate(tempDir, undefined, (m) => parking.push(m))).toBe(false)
      const id = /Plan id: ([0-9a-f]+)/.exec(parking.join('\n'))?.[1]
      expect(watcherApi.add).toHaveBeenCalledWith([listsFile()])

      saveLists(['title'])

      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
      expect(destructiveApplies()).toHaveLength(0)
    })

    it.each([
      ['the config', () => saveFields(['title', 'late'])],
      ['a module', () => saveLists(['title', 'late'])],
    ])('reconciles a save to %s that lands during a request apply', async (_, write) => {
      await splitTheConfig()
      saveLists(['title', 'first'])
      duringApply = write

      await pastClockTick()
      expect(await requestDatabaseUpdate(tempDir, undefined, () => {})).toBe(true)

      said.length = 0
      await save(() => {})
      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('late')
    })

    it('follows a config put back to its boot text after a request applied another', async () => {
      const booted = fs.readFileSync(configFile(), 'utf-8')
      saveFields(['title', 'body'])
      await pastClockTick()
      expect(await requestDatabaseUpdate(tempDir, undefined, () => {})).toBe(true)
      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('body')

      await save(() => fs.writeFileSync(configFile(), booted))

      expect(fs.readFileSync(live.contractModule, 'utf-8')).not.toContain('body')
    })

    it('retries an identical re-save after the loop itself threw', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.mocked(runPrismaCli).mockRejectedValueOnce(new Error('could not spawn prisma'))
      saveFields(['title', 'body'])
      watcherHandlers.get('change')?.()
      await until(() => error.mock.calls.flat().join('\n').includes('Staged reconcile failed'))
      error.mockRestore()

      await save(() => {})

      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('body')
    })

    it('watches a module first reached by a save the watcher parked', async () => {
      saveLists(['body'])
      await save(() => fs.writeFileSync(configFile(), splitConfigSource))

      expect(parkedId()).toBeDefined()
      expect(watcherApi.add).toHaveBeenCalledWith([listsFile()])
    })

    it('plans a request only once the save before it has finished', async () => {
      const order: string[] = []
      let release: () => void = () => {}
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      vi.mocked(runPrismaCli).mockImplementationOnce(async () => {
        order.push('save planning')
        await gate
        order.push('save planned')
        const stdout = planFor([])
        return { exitCode: 0, signal: null, output: stdout, stdout }
      })
      duringApply = () => order.push('save applied')
      saveFields(['title', 'body'])
      watcherHandlers.get('change')?.()
      await until(() => order.length === 1)

      beforeLoad = () => order.push('request generating')
      const request = requestDatabaseUpdate(tempDir, undefined, () => {})
      await new Promise((resolve) => setTimeout(resolve, 100))
      release()

      expect(await request).toBe(true)
      expect(order).toEqual(['save planning', 'save planned', 'save applied', 'request generating'])
    })

    it('reconciles a module save that lands during a watched generation', async () => {
      await splitTheConfig()
      duringGeneration = () => saveLists(['title', 'late'])
      await save(() => saveLists(['title', 'first']))

      said.length = 0
      await save(() => {})
      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('late')
    })

    it('reconciles a module save that lands during a watched apply', async () => {
      await splitTheConfig()
      duringApply = () => saveLists(['title', 'late'])
      await save(() => saveLists(['title', 'first']))

      said.length = 0
      await save(() => {})
      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('late')
    })

    describe('after an apply that could not promote', () => {
      const blockPromotion = (): void => {
        fs.mkdirSync(live.contractJson, { recursive: true })
      }
      const unblockPromotion = (): void => {
        fs.rmSync(live.contractJson, { recursive: true, force: true })
      }

      const failedApply = async (): Promise<{ id: string | undefined; replied: string }> => {
        await save(() => saveFields(['body']))
        const id = parkedId()
        blockPromotion()
        const replied: string[] = []
        expect(await requestDatabaseUpdate(tempDir, id, (m) => replied.push(m))).toBe(false)
        expect(destructiveApplies()).toHaveLength(1)
        expect(dropped).toBe(true)
        return { id, replied: replied.join('\n') }
      }

      const expectRecovered = async (): Promise<void> => {
        expect(fs.readFileSync(live.contractJson, 'utf-8')).toContain('body')
        expect(fs.existsSync(path.join(tempDir, '.opensaas', 'staged'))).toBe(false)

        const spawnedBefore = spawned.length
        child.emit('exit', 0, null)
        await until(() => spawned.length === spawnedBefore + 1)
        child.emit('exit', 0, null)
        await pendingLoop
      }

      it('names the route that recovers, and that route works', async () => {
        const { replied } = await failedApply()
        expect(replied).toContain('pnpm db:update')
        expect(replied).not.toContain('opensaas generate')

        unblockPromotion()
        expect(await requestDatabaseUpdate(tempDir, undefined, () => {})).toBe(true)
        await expectRecovered()
      })

      it('recovers when the same --plan is retried', async () => {
        const { id } = await failedApply()

        unblockPromotion()
        const replied: string[] = []
        expect(await requestDatabaseUpdate(tempDir, id, (m) => replied.push(m))).toBe(true)
        expect(replied.join('\n')).toContain('Applied, promoted')
        expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)

        const afterwards: string[] = []
        expect(await requestDatabaseUpdate(tempDir, undefined, (m) => afterwards.push(m))).toBe(
          true,
        )
        expect(afterwards.join('\n')).not.toContain('Restarting the app')
        await expectRecovered()
      })

      it('still recovers through the same --plan after a second failure', async () => {
        const { id } = await failedApply()

        expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)

        unblockPromotion()
        expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(true)
        await expectRecovered()
      })

      it('restarts the app when a watched save finishes the promote', async () => {
        await failedApply()

        unblockPromotion()
        said.length = 0
        await save(() => saveFields(['body', 'next']))
        expect(said.join('\n')).toContain('Restarting the app')
        expect(fs.readFileSync(live.contractJson, 'utf-8')).toContain('next')

        const spawnedBefore = spawned.length
        child.emit('exit', 0, null)
        await until(() => spawned.length === spawnedBefore + 1)
        child.emit('exit', 0, null)
        await pendingLoop
      })

      it('refuses the old id once the config wants something else', async () => {
        const { id } = await failedApply()

        unblockPromotion()
        const additive = planFor([{ label: 'add Post.sku', operationClass: 'additive' }])
        vi.mocked(runPrismaCli).mockImplementation(async () => ({
          exitCode: 0,
          signal: null,
          output: additive,
          stdout: additive,
        }))
        vi.mocked(runPrismaCli).mockClear()

        expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)
        expect(
          vi.mocked(runPrismaCli).mock.calls.filter(([, args]) => !args.includes('--dry-run')),
        ).toHaveLength(0)
      })

      it('still refuses any other id, and says the promote is unfinished', async () => {
        await failedApply()

        unblockPromotion()
        const replied: string[] = []
        expect(await requestDatabaseUpdate(tempDir, 'deadbeef', (m) => replied.push(m))).toBe(false)
        expect(replied.join('\n')).toContain('finish promoting')
        expect(replied.join('\n')).not.toContain('already matches')
        expect(fs.statSync(live.contractModule).isFile()).toBe(true)
        expect(fs.existsSync(live.contractJson)).toBe(false)
      })
    })

    it('stops advertising a parked id once the plan has moved', async () => {
      await save(() => saveFields(['body']))
      const id = parkedId()
      dropped = true

      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(false)

      expect(fs.existsSync(path.join(tempDir, '.opensaas', 'staged'))).toBe(false)

      said.length = 0
      await save(() => {})
      expect(said.join('\n')).not.toContain('--plan')
    })

    it('refuses a parked id when the config now wants a different drop, and names the new one', async () => {
      await save(() => saveFields(['body']))
      const id = parkedId()

      saveFields(['body', 'wider'])

      const replied: string[] = []
      expect(await requestDatabaseUpdate(tempDir, id, (message) => replied.push(message))).toBe(
        false,
      )
      expect(destructiveApplies()).toHaveLength(0)
      const current = /--plan ([0-9a-f]+)/.exec(replied.join('\n'))?.[1]
      expect(current).toBeDefined()
      expect(current).not.toBe(id)
    })

    it('applies a parked plan when the config still wants it', async () => {
      await save(() => saveFields(['body']))
      const id = parkedId()

      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(true)
      expect(destructiveApplies()).toHaveLength(1)
      expect(fs.readFileSync(live.contractModule, 'utf-8')).toContain('body')

      child.emit('exit', 0, null)
      await new Promise((resolve) => setTimeout(resolve, 50))
      child.emit('exit', 0, null)
      await pendingLoop
    })

    it('refuses an id that is not the current plan even when the plan is additive', async () => {
      const additive = planFor([{ label: 'add Post.body', operationClass: 'additive' }])
      vi.mocked(runPrismaCli).mockImplementation(async () => ({
        exitCode: 0,
        signal: null,
        output: additive,
        stdout: additive,
      }))
      vi.mocked(runPrismaCli).mockClear()

      const replied: string[] = []
      expect(
        await requestDatabaseUpdate(tempDir, 'deadbeef', (message) => replied.push(message)),
      ).toBe(false)

      expect(replied.join('\n')).toContain('not the current plan')
      expect(
        vi.mocked(runPrismaCli).mock.calls.filter(([, args]) => !args.includes('--dry-run')),
      ).toHaveLength(0)
      expect(fs.existsSync(path.join(tempDir, '.opensaas', 'staged'))).toBe(false)
      await pastClockTick()
      expect(await requestDatabaseUpdate(tempDir, undefined, () => {})).toBe(true)
    })
  })

  describe('an additive mid-session change against an environment database', () => {
    const additivePlan = JSON.stringify({
      ok: true,
      result: { operations: [{ label: 'add Item.sku', operationClass: 'additive' }] },
    })
    const emptyPlan = JSON.stringify({
      ok: true,
      result: { operations: [] },
    })

    const runChange = async (yes: boolean): Promise<{ said: string; applies: number }> => {
      child.hold = true
      vi.stubEnv('OPENSAAS_DEV_YES', '')
      vi.mocked(findDatabaseConnection).mockReturnValueOnce({
        url: 'postgres://someone@example.test:5432/inherited',
        provenance: 'env',
      })
      process.env.DATABASE_URL = 'postgres://someone@example.test:5432/inherited'
      const said: string[] = []
      vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => {
        said.push(parts.map((part) => String(part)).join(' '))
      })
      const { paths: live } = resolveOutputPaths(tempDir)
      const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        const paths = options.stagingDir === undefined ? live : staged
        return { paths, livePaths: live, prismaConfig: paths.prismaConfig, resolvedModules: [] }
      })
      let startupPlanned = false
      let applies = 0
      vi.mocked(runPrismaCli).mockImplementation(async (_cwd, args) => {
        const dry = args.includes('--dry-run')
        if (!dry) applies += 1
        const output = dry && !startupPlanned && !yes ? emptyPlan : additivePlan
        if (dry) startupPlanned = true
        return { exitCode: 0, signal: null, output, stdout: output }
      })

      startLoop({ appCommand: ['node', 'server.mjs'], yes })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))
      const appliesAtBoot = applies
      editConfig()
      watcherHandlers.get('change')?.()
      await until(() => /Schema applied|db:update --plan/.test(said.join('\n')))
      const result = { said: said.join('\n'), applies: applies - appliesAtBoot }
      child.emit('exit', 0, null)
      await new Promise((resolve) => setTimeout(resolve, 50))
      child.emit('exit', 0, null)
      await pendingLoop
      return result
    }

    it('applies a parked plan through the route the loop printed', async () => {
      child.hold = true
      vi.stubEnv('OPENSAAS_DEV_YES', '')
      vi.mocked(findDatabaseConnection).mockReturnValueOnce({
        url: 'postgres://someone@example.test:5432/inherited',
        provenance: 'env',
      })
      process.env.DATABASE_URL = 'postgres://someone@example.test:5432/inherited'
      const said: string[] = []
      vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => {
        said.push(parts.map((part) => String(part)).join(' '))
      })
      const { paths: live } = resolveOutputPaths(tempDir)
      const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        const paths = options.stagingDir === undefined ? live : staged
        return { paths, livePaths: live, prismaConfig: paths.prismaConfig, resolvedModules: [] }
      })
      let startupPlanned = false
      let applies = 0
      vi.mocked(runPrismaCli).mockImplementation(async (_cwd, args) => {
        const dry = args.includes('--dry-run')
        if (args.includes('--no-interactive') && !dry) applies += 1
        const output = dry && !startupPlanned ? emptyPlan : additivePlan
        if (dry) startupPlanned = true
        return { exitCode: 0, signal: null, output, stdout: output }
      })

      startLoop({ appCommand: ['node', 'server.mjs'] })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))
      editConfig()
      watcherHandlers.get('change')?.()
      await until(() => said.join('\n').includes('db:update --plan'))
      const id = /db:update --plan ([0-9a-f]+)/.exec(said.join('\n'))?.[1]
      expect(applies).toBe(0)

      expect(await requestDatabaseUpdate(tempDir, 'deadbeef', () => {})).toBe(false)
      expect(applies).toBe(0)

      await pastClockTick()
      expect(await requestDatabaseUpdate(tempDir, id, () => {})).toBe(true)
      expect(applies).toBe(1)

      child.emit('exit', 0, null)
      await pendingLoop
    })

    it('parks the plan when the session was not started with --yes', async () => {
      const { said, applies } = await runChange(false)
      expect(said).toContain('db:update --plan')
      expect(said).not.toContain('Schema applied: add Item.sku.')
      expect(applies).toBe(0)
    })

    it('applies the plan when the session was started with --yes', async () => {
      const { said, applies } = await runChange(true)
      expect(said).toContain('Schema applied: add Item.sku.')
      expect(applies).toBe(1)
    })
  })

  it('stages nothing for a save that reproduces the config it already reconciled', async () => {
    child.hold = true
    const said: string[] = []
    const log = vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => {
      said.push(parts.map((part) => String(part)).join(' '))
    })

    const { paths: live } = resolveOutputPaths(tempDir)
    const stagingDir = path.join(tempDir, '.opensaas', 'staged')
    const staged = stageWritePaths(live, stagingDir)

    let stagedGenerations = 0
    vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
      if (options.stagingDir === undefined) {
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      }
      stagedGenerations += 1
      return {
        paths: staged,
        livePaths: live,
        prismaConfig: staged.prismaConfig,
        resolvedModules: [],
      }
    })

    const destructivePlan = JSON.stringify({
      ok: true,
      result: {
        accessChanges: [],
        operations: [{ label: 'drop Post.title', operationClass: 'destructive' }],
      },
    })
    vi.mocked(runPrismaCli).mockImplementation(async () => ({
      exitCode: 0,
      signal: null,
      output: destructivePlan,
      stdout: destructivePlan,
    }))

    startLoop({ appCommand: ['node', 'server.mjs'] })

    await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

    const change = watcherHandlers.get('change')
    editConfig()
    change?.()
    await until(() => said.join('\n').includes('This change would destroy data'))
    expect(stagedGenerations).toBe(1)

    change?.()
    await until(() => said.join('\n').includes('Config saved with no change'))
    expect(stagedGenerations).toBe(1)
    expect(said.join('\n'), 'the skip names the way out').toContain('still parked')
    expect(said.join('\n')).toContain('pnpm db:update')

    log.mockRestore()
    child.emit('exit', 0, null)
    await pendingLoop
  })

  it.each([
    ['plan', 2],
    ['apply', 3],
  ])('retries an identical re-save after the %s failed', async (_step, failingCall) => {
    child.hold = true

    const { paths: live } = resolveOutputPaths(tempDir)
    const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))

    let stagedGenerations = 0
    vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
      if (options.stagingDir === undefined) {
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      }
      stagedGenerations += 1
      return {
        paths: staged,
        livePaths: live,
        prismaConfig: staged.prismaConfig,
        resolvedModules: [],
      }
    })

    let prismaCalls = 0
    vi.mocked(runPrismaCli).mockImplementation(async () => {
      prismaCalls += 1
      if (prismaCalls === failingCall) {
        return { exitCode: 1, signal: null, output: 'database is not reachable', stdout: '' }
      }
      const plan = JSON.stringify({
        ok: true,
        result: { accessChanges: [], operations: [] },
      })
      return { exitCode: 0, signal: null, output: plan, stdout: plan }
    })

    startLoop({ appCommand: ['node', 'server.mjs'] })

    await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

    const change = watcherHandlers.get('change')
    editConfig()
    change?.()
    await until(() => prismaCalls === failingCall)
    expect(stagedGenerations).toBe(1)

    change?.()
    await until(() => stagedGenerations === 2)
    await until(() => prismaCalls > failingCall)

    child.emit('exit', 0, null)
    await pendingLoop
  })

  it('puts the migration refs back when the config change stages nothing', async () => {
    child.hold = true

    const refsDir = path.join(tempDir, 'migrations', 'app', 'refs')
    fs.mkdirSync(refsDir, { recursive: true })
    fs.writeFileSync(path.join(refsDir, 'db.json'), JSON.stringify({ hash: 'before' }), 'utf-8')

    const { paths: live } = resolveOutputPaths(tempDir)

    let refusals = 0
    vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
      if (options.stagingDir === undefined) {
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      }
      fs.writeFileSync(path.join(refsDir, 'db.json'), JSON.stringify({ hash: 'after' }), 'utf-8')
      fs.writeFileSync(path.join(refsDir, 'seeded.json'), JSON.stringify({ hash: 'new' }), 'utf-8')
      refusals += 1
      throw new Error('config surface invalid')
    })

    startLoop({ appCommand: ['node', 'server.mjs'] })

    await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

    editConfig()
    watcherHandlers.get('change')?.()
    await until(() => refusals === 1)
    await until(() => !fs.existsSync(path.join(refsDir, 'seeded.json')))

    const restored: unknown = JSON.parse(fs.readFileSync(path.join(refsDir, 'db.json'), 'utf-8'))
    expect(restored).toEqual({ hash: 'before' })

    child.emit('exit', 0, null)
    await pendingLoop
  })

  describe('a refused generation that touched the migration refs', () => {
    let refsDir: string

    beforeEach(() => {
      child.hold = true
      refsDir = path.join(tempDir, 'migrations', 'app', 'refs')
      fs.mkdirSync(refsDir, { recursive: true })
      fs.writeFileSync(path.join(refsDir, 'db.json'), JSON.stringify({ hash: 'before' }))

      const { paths: live } = resolveOutputPaths(tempDir)
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [],
          }
        }
        fs.writeFileSync(path.join(refsDir, 'db.json'), JSON.stringify({ hash: 'after' }))
        throw new GenerationFailedError('config surface invalid')
      })
    })

    const dbRef = (): unknown => JSON.parse(fs.readFileSync(path.join(refsDir, 'db.json'), 'utf-8'))

    it('leaves them as they were when `db update` asked for it', async () => {
      startLoop({ appCommand: ['node', 'server.mjs'] })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

      expect(await requestDatabaseUpdate(tempDir, undefined, () => {})).toBe(false)
      expect(dbRef()).toEqual({ hash: 'before' })
    })

    it('leaves them as they were at a boot with no terminal', async () => {
      process.stdin.isTTY = false

      await startLoop({ appCommand: ['node', 'server.mjs'] })

      expect(process.exitCode).toBe(1)
      expect(dbRef()).toEqual({ hash: 'before' })
    })
  })

  it('watches the config only after the boot reconcile, and lets a write settle first', async () => {
    child.hold = true
    let releaseReconcile: () => void = () => {}
    const reconcileGate = new Promise<void>((resolve) => {
      releaseReconcile = resolve
    })
    let reconciling = false
    vi.mocked(runPrismaCli).mockImplementationOnce(async () => {
      reconciling = true
      await reconcileGate
      return { exitCode: 0, signal: null, output: '', stdout: '' }
    })

    startLoop({ appCommand: ['node', 'server.mjs'] })
    await until(() => reconciling)
    expect(watchCalls).toHaveLength(0)

    releaseReconcile()
    await until(() => watchCalls.length > 0)
    expect(watchCalls[0]?.[1]).toMatchObject({ awaitWriteFinish: { stabilityThreshold: 200 } })
  })

  it('names the Dev database for its own children while it runs, and not after', async () => {
    vi.stubEnv('OPENSAAS_DEV_DATABASE_STATE_FILE', 'an-earlier-one.json')
    child.hold = true

    startLoop({ appCommand: ['node', 'server.mjs'] })
    await until(() => spawned.length > 0)
    expect(process.env.OPENSAAS_DEV_DATABASE_STATE_FILE).toBe('dev-db.json')
    expect(spawned[0]?.env.OPENSAAS_DEV_DATABASE_STATE_FILE).toBe('dev-db.json')

    child.emit('exit', 0, null)
    await pendingLoop
    expect(process.env.OPENSAAS_DEV_DATABASE_STATE_FILE).toBe('an-earlier-one.json')
  })

  it('stops the app and takes its files down when the process exits without unwinding', async () => {
    child.hold = true
    const kill = vi.spyOn(child, 'kill')
    const before = process.listeners('exit')
    const stateFile = path.join(tempDir, 'dev-db.json')
    fs.writeFileSync(stateFile, '{}')

    startLoop({ appCommand: ['node', 'server.mjs'] })
    await until(() => spawned.length > 0)
    expect(fs.existsSync(path.join(tempDir, CONTROL_FILE))).toBe(true)

    for (const listener of process.listeners('exit')) {
      if (!before.includes(listener)) listener(1)
    }

    expect(kill).toHaveBeenCalledWith('SIGTERM')
    expect(fs.existsSync(path.join(tempDir, CONTROL_FILE))).toBe(false)
    expect(fs.existsSync(stateFile)).toBe(false)
  })

  describe('stopped before the app has started', () => {
    const interrupt = (before: ReturnType<typeof process.listeners>): void => {
      for (const listener of process.listeners('SIGINT')) {
        if (!before.includes(listener)) listener('SIGINT')
      }
    }

    it.each([
      ['generating', true],
      ['generating with no terminal', false],
    ])('starts nothing after a stop while %s', async (_when, isTTY) => {
      process.stdin.isTTY = isTTY
      const before = process.listeners('SIGINT')
      const { paths: live } = resolveOutputPaths(tempDir)
      vi.mocked(generateCommand).mockImplementationOnce(async () => {
        interrupt(before)
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      })

      await startLoop({ appCommand: ['node', 'server.mjs'] })

      expect(runPrismaCli).not.toHaveBeenCalled()
      expect(spawned).toHaveLength(0)
      expect(process.exitCode).toBe(1)
      expect(stop).toHaveBeenCalled()
    })

    it('starts nothing after a stop while reconciling', async () => {
      const before = process.listeners('SIGINT')
      vi.mocked(runPrismaCli).mockImplementationOnce(async () => {
        interrupt(before)
        return { exitCode: 0, signal: null, output: '', stdout: '' }
      })

      await startLoop({ appCommand: ['node', 'server.mjs'] })

      expect(spawned).toHaveLength(0)
      expect(process.exitCode).toBe(1)
      expect(stop).toHaveBeenCalled()
    })
  })

  it('does not start the app when reconciliation does not apply', async () => {
    vi.mocked(runPrismaCli).mockResolvedValueOnce({
      exitCode: 2,
      signal: null,
      output: '',
      stdout: '',
    })

    await startLoop()

    expect(spawned).toHaveLength(0)
    expect(process.exitCode).toBe(1)
    expect(stop).toHaveBeenCalled()
  })

  describe('watching a split config (#1414)', () => {
    it('watches the modules the boot generation resolved, alongside the config file', async () => {
      const modulePath = path.join(tempDir, 'db-client.ts')
      fs.writeFileSync(modulePath, 'export const client = 1\n')

      const { paths: live } = resolveOutputPaths(tempDir)
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [modulePath],
          }
        }
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      })

      await startLoop()

      expect(watchCalls[0]?.[0]).toEqual([path.join(tempDir, 'opensaas.config.ts'), modulePath])
    })

    it('reconciles when a watched module changes even though the config bytes did not', async () => {
      child.hold = true
      const modulePath = path.join(tempDir, 'db-client.ts')
      fs.writeFileSync(modulePath, 'export const client = 1\n')

      const { paths: live } = resolveOutputPaths(tempDir)
      const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))

      let stagedGenerations = 0
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [modulePath],
          }
        }
        stagedGenerations += 1
        return {
          paths: staged,
          livePaths: live,
          prismaConfig: staged.prismaConfig,
          resolvedModules: [modulePath],
        }
      })
      vi.mocked(runPrismaCli).mockImplementation(async () => {
        const plan = JSON.stringify({
          ok: true,
          result: { accessChanges: [], operations: [] },
        })
        return { exitCode: 0, signal: null, output: plan, stdout: plan }
      })

      startLoop({ appCommand: ['node', 'server.mjs'] })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

      fs.writeFileSync(modulePath, 'export const client = 2\n')
      watcherHandlers.get('change')?.()
      await until(() => stagedGenerations === 1)

      child.emit('exit', 0, null)
      await pendingLoop
    })

    it('still skips a watcher event when neither the config nor its modules changed', async () => {
      child.hold = true
      const said: string[] = []
      const log = vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => {
        said.push(parts.map((part) => String(part)).join(' '))
      })

      const modulePath = path.join(tempDir, 'db-client.ts')
      fs.writeFileSync(modulePath, 'export const client = 1\n')

      const { paths: live } = resolveOutputPaths(tempDir)
      let stagedGenerations = 0
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [modulePath],
          }
        }
        stagedGenerations += 1
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      })

      startLoop({ appCommand: ['node', 'server.mjs'] })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

      watcherHandlers.get('change')?.()
      await until(() => said.join('\n').includes('Config saved with no change'))
      expect(stagedGenerations).toBe(0)

      log.mockRestore()
      child.emit('exit', 0, null)
      await pendingLoop
    })

    it('adds a newly resolved module and stops watching one no longer imported', async () => {
      child.hold = true
      const moduleA = path.join(tempDir, 'a.ts')
      const moduleB = path.join(tempDir, 'b.ts')
      fs.writeFileSync(moduleA, 'export const a = 1\n')

      const { paths: live } = resolveOutputPaths(tempDir)
      const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))

      let stagedGenerations = 0
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [moduleA],
          }
        }
        stagedGenerations += 1
        fs.writeFileSync(moduleB, 'export const b = 1\n')
        return {
          paths: staged,
          livePaths: live,
          prismaConfig: staged.prismaConfig,
          resolvedModules: [moduleB],
        }
      })
      vi.mocked(runPrismaCli).mockImplementation(async () => {
        const plan = JSON.stringify({
          ok: true,
          result: { accessChanges: [], operations: [] },
        })
        return { exitCode: 0, signal: null, output: plan, stdout: plan }
      })

      startLoop({ appCommand: ['node', 'server.mjs'] })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

      editConfig()
      watcherHandlers.get('change')?.()
      await until(() => stagedGenerations === 1)

      expect(watcherApi.add).toHaveBeenCalledWith([moduleB])
      expect(watcherApi.unwatch).toHaveBeenCalledWith([moduleA])

      child.emit('exit', 0, null)
      await pendingLoop
    })

    it('captures the boot module snapshot before the interactive reconcile can block on it', async () => {
      child.hold = true
      const modulePath = path.join(tempDir, 'db-client.ts')
      fs.writeFileSync(modulePath, 'export const client = 1\n')

      const { paths: live } = resolveOutputPaths(tempDir)
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [modulePath],
          }
        }
        return {
          paths: live,
          livePaths: live,
          prismaConfig: live.prismaConfig,
          resolvedModules: [],
        }
      })

      let releaseReconcile: () => void = () => {}
      const reconcileGate = new Promise<void>((resolve) => {
        releaseReconcile = resolve
      })
      vi.mocked(runPrismaCli).mockImplementation(async () => {
        await reconcileGate
        return { exitCode: 0, signal: null, output: '', stdout: '' }
      })

      startLoop({ appCommand: ['node', 'server.mjs'] })

      await new Promise((resolve) => setTimeout(resolve, 20))
      fs.writeFileSync(modulePath, 'export const client = 2\n')
      releaseReconcile()

      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

      const said: string[] = []
      const log = vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) => {
        said.push(parts.map((part) => String(part)).join(' '))
      })

      watcherHandlers.get('change')?.()
      await until(() => said.length > 0)

      expect(said.join('\n')).not.toContain('Config saved with no change')

      log.mockRestore()
      child.emit('exit', 0, null)
      await pendingLoop
    })

    it('does not move the watched module set onto a generation whose dry run failed', async () => {
      child.hold = true
      const moduleA = path.join(tempDir, 'a.ts')
      const moduleB = path.join(tempDir, 'b.ts')
      fs.writeFileSync(moduleA, 'export const a = 1\n')

      const { paths: live } = resolveOutputPaths(tempDir)
      const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))

      let stagedGenerations = 0
      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [moduleA],
          }
        }
        stagedGenerations += 1
        fs.writeFileSync(moduleB, 'export const b = 1\n')
        return {
          paths: staged,
          livePaths: live,
          prismaConfig: staged.prismaConfig,
          resolvedModules: [moduleB],
        }
      })
      let prismaCalls = 0
      vi.mocked(runPrismaCli).mockImplementation(async () => {
        prismaCalls += 1
        if (prismaCalls === 1) return { exitCode: 0, signal: null, output: '', stdout: '' }
        return { exitCode: 1, signal: null, output: 'database is not reachable', stdout: '' }
      })

      const said: string[] = []
      const error = vi.spyOn(console, 'error').mockImplementation((...parts: unknown[]) => {
        said.push(parts.map((part) => String(part)).join(' '))
      })

      startLoop({ appCommand: ['node', 'server.mjs'] })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

      editConfig()
      watcherHandlers.get('change')?.()
      await until(() => said.join('\n').includes('did not apply'))
      expect(stagedGenerations).toBe(1)

      expect(watcherApi.add).not.toHaveBeenCalled()
      expect(watcherApi.unwatch).not.toHaveBeenCalled()

      error.mockRestore()
      child.emit('exit', 0, null)
      await pendingLoop
    })

    it('syncs the watched module set when `db update` runs its own fresh generation', async () => {
      child.hold = true
      const moduleA = path.join(tempDir, 'a.ts')
      const moduleB = path.join(tempDir, 'b.ts')
      fs.writeFileSync(moduleA, 'export const a = 1\n')
      fs.writeFileSync(moduleB, 'export const b = 1\n')

      const { paths: live } = resolveOutputPaths(tempDir)
      const staged = stageWritePaths(live, path.join(tempDir, '.opensaas', 'staged'))

      vi.mocked(generateCommand).mockImplementation(async (options = {}) => {
        if (options.stagingDir === undefined) {
          return {
            paths: live,
            livePaths: live,
            prismaConfig: live.prismaConfig,
            resolvedModules: [moduleA],
          }
        }
        return {
          paths: staged,
          livePaths: live,
          prismaConfig: staged.prismaConfig,
          resolvedModules: [moduleB],
        }
      })
      vi.mocked(runPrismaCli).mockImplementation(async () => {
        const plan = JSON.stringify({
          ok: true,
          result: { accessChanges: [], operations: [] },
        })
        return { exitCode: 0, signal: null, output: plan, stdout: plan }
      })

      startLoop({ appCommand: ['node', 'server.mjs'] })
      await until(() => fs.existsSync(path.join(tempDir, CONTROL_FILE)))

      await pastClockTick()
      const ok = await requestDatabaseUpdate(tempDir, undefined, () => {})
      expect(ok).toBe(true)

      expect(watcherApi.add).toHaveBeenCalledWith([moduleB])
      expect(watcherApi.unwatch).toHaveBeenCalledWith([moduleA])

      child.emit('exit', 0, null)
      await pendingLoop
    })
  })
})
