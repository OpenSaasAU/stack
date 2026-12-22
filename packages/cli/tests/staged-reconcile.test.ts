import { spawn, type ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { fileURLToPath } from 'url'
import { afterAll, describe, expect, test } from 'vitest'
import { startDevDatabase, type DevDatabase } from '@opensaas/stack-core/dev-database'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const fixtureConfig = path.join(
  packageRoot,
  'tests',
  'fixtures',
  'dev-loop-project',
  'opensaas.config.ts',
)
const fixtureConfigNoPack = path.join(
  packageRoot,
  'tests',
  'fixtures',
  'dev-loop-new-pack-project',
  'opensaas.config.ts',
)
const cliEntry = path.join(packageRoot, 'bin', 'opensaas.js')
const scratchRoot = fs.mkdtempSync(path.join(packageRoot, 'tests', 'tmp-staged-'))

const CONNECTION_VARIABLES = ['DATABASE_URL', 'DIRECT_DATABASE_URL'] as const

const APP = `import { createServer } from 'node:http'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import pg from 'pg'
import { resolveDatabaseUrl } from '@opensaas/stack-core'

appendFileSync('starts.log', process.pid + '\\n')

const client = new pg.Client({ connectionString: resolveDatabaseUrl().url })
await client.connect()

const server = createServer((request, response) => {
  client
    .query(
      "select column_name from information_schema.columns where table_name = 'Note' order by column_name",
    )
    .then(async (columns) => {
      const extensions = await client.query(
        "select extname from pg_extension where extname = 'vector'",
      )
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(
        JSON.stringify({
          pid: process.pid,
          contract: readFileSync('prisma/contract.json', 'utf8'),
          columns: columns.rows.map((row) => row.column_name),
          extensions: extensions.rows.map((row) => row.extname),
        }),
      )
    })
    .catch((error) => {
      response.writeHead(500)
      response.end(String(error))
    })
})

server.listen(0, '127.0.0.1', () => {
  writeFileSync('app-port', String(server.address().port))
})
`

const CONTEXT_APP = `import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
import { getContext } from './.opensaas/context.ts'

const server = createServer(async (request, response) => {
  try {
    const notes = (await getContext()).sudo().db.Note
    if (request.method === 'POST') await notes.create({ data: { title: 'kept' } })
    response.end(JSON.stringify({ rows: await notes.all() }))
  } catch (error) {
    response.end(JSON.stringify({ error: error.message }))
  }
})

server.listen(0, '127.0.0.1', () => {
  writeFileSync('app-port', String(server.address().port))
})
`

interface ContextAnswer {
  rows?: Record<string, unknown>[]
  error?: string
}

interface AppState {
  pid: number
  contract: string
  columns: string[]
  extensions: string[]
}

function createProjectFrom(fixture: string, name: string): string {
  const projectDir = path.join(scratchRoot, name)
  fs.mkdirSync(projectDir, { recursive: true })
  fs.copyFileSync(fixture, path.join(projectDir, 'opensaas.config.ts'))
  fs.writeFileSync(path.join(projectDir, 'app.mjs'), APP, 'utf-8')
  return projectDir
}

function createProject(name: string): string {
  return createProjectFrom(fixtureConfig, name)
}

function cleanEnvironment(): typeof process.env {
  const env: typeof process.env = { ...process.env }
  for (const name of CONNECTION_VARIABLES) delete env[name]
  return env
}

interface Loop {
  output(): string
  stop(): Promise<void>
}

function startLoop(projectDir: string, env: typeof process.env = {}): Loop {
  const child = spawn(process.execPath, [cliEntry, 'dev', '--', 'node', 'app.mjs'], {
    cwd: projectDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...cleanEnvironment(), ...env },
  })

  let output = ''
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf-8')
    stream.on('data', (chunk: string) => {
      output += chunk
    })
  }

  return {
    output: () => output,
    stop: async () => {
      if (child.exitCode !== null) return
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => child.kill('SIGKILL'), 20_000)
        child.once('close', () => {
          clearTimeout(timer)
          resolve()
        })
        child.kill('SIGINT')
      })
    },
  }
}

async function runCli(projectDir: string, args: readonly string[]): Promise<ChildProcess> {
  return spawn(process.execPath, [cliEntry, ...args], {
    cwd: projectDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: cleanEnvironment(),
  })
}

async function captureCli(
  projectDir: string,
  args: readonly string[],
): Promise<{ exitCode: number | null; output: string }> {
  const child = await runCli(projectDir, args)
  let output = ''
  for (const stream of [child.stdout, child.stderr]) {
    stream?.setEncoding('utf-8')
    stream?.on('data', (chunk: string) => {
      output += chunk
    })
  }
  return await new Promise((resolve) => {
    child.once('close', (exitCode) => resolve({ exitCode, output }))
  })
}

const wait = async (ms: number): Promise<void> =>
  await new Promise((resolve) => setTimeout(resolve, ms))

async function readState(projectDir: string): Promise<AppState | undefined> {
  let port: string
  try {
    port = fs.readFileSync(path.join(projectDir, 'app-port'), 'utf-8').trim()
  } catch {
    return undefined
  }
  if (port.length === 0) return undefined
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`)
    if (!response.ok) return undefined
    return (await response.json()) as AppState
  } catch {
    return undefined
  }
}

async function waitForState(
  projectDir: string,
  loop: Loop,
  predicate: (state: AppState) => boolean,
  what: string,
  timeoutMs = 120_000,
): Promise<AppState> {
  const deadline = Date.now() + timeoutMs
  let last: AppState | undefined
  while (Date.now() < deadline) {
    const state = await readState(projectDir)
    if (state !== undefined) {
      last = state
      if (predicate(state)) return state
    }
    await wait(500)
  }
  throw new Error(
    `Timed out waiting for ${what}. Last state: ${JSON.stringify(last)}\n\n${loop.output()}`,
  )
}

async function waitForOutput(
  loop: Loop,
  needle: string,
  { from = 0, timeoutMs = 120_000 }: { from?: number; timeoutMs?: number } = {},
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (loop.output().indexOf(needle, from) !== -1) return
    await wait(500)
  }
  throw new Error(
    `Timed out waiting for "${needle}" at or after offset ${from} in the loop's output:\n\n${loop.output()}`,
  )
}

async function askContextApp(projectDir: string, method = 'GET'): Promise<ContextAnswer> {
  const port = fs.readFileSync(path.join(projectDir, 'app-port'), 'utf-8').trim()
  const response = await fetch(`http://127.0.0.1:${port}/`, { method })
  return (await response.json()) as ContextAnswer
}

async function until<T>(
  read: () => Promise<T>,
  accept: (value: T) => boolean,
  loop: Loop,
): Promise<T> {
  const deadline = Date.now() + 60_000
  let last: T | undefined
  while (Date.now() < deadline) {
    try {
      last = await read()
      if (accept(last)) return last
    } catch {
      last = undefined
    }
    await wait(250)
  }
  throw new Error(`Timed out. Last: ${JSON.stringify(last)}\n\n${loop.output()}`)
}

function parkedPlanId(loop: Loop): string {
  const ids = [...loop.output().matchAll(/pnpm db:update --plan ([0-9a-f]+)/g)]
  const id = ids.at(-1)?.[1]
  if (id === undefined) throw new Error(`No plan id in the loop's output:\n\n${loop.output()}`)
  return id
}

function offeredRename(loop: Loop): string {
  const offer = /pnpm db:update --plan [0-9a-f]+ --rename (\S+\.)title:\1heading/
  const command = offer.exec(loop.output())?.[0]
  if (command === undefined) throw new Error(`No rename offered:\n\n${loop.output()}`)
  return command
}

function writeConfig(projectDir: string, extraField: string): void {
  const configPath = path.join(projectDir, 'opensaas.config.ts')
  const source = fs.readFileSync(fixtureConfig, 'utf-8')
  fs.writeFileSync(
    configPath,
    source.replace(
      'title: text({ validation: { isRequired: true } }),',
      `title: text({ validation: { isRequired: true } }),${extraField}`,
    ),
    'utf-8',
  )
}

const ADD_PACK_AND_DROP_NOTE = `import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

export default config({
  db: {
    provider: 'postgresql',
    extensions: [{ name: 'pgvector', from: '@prisma/orm-extension-pgvector' }],
  },
  lists: {
    Note: list({
      fields: {
        title: text({ validation: { isRequired: true } }),
      },
    }),
  },
})
`

const loops: Loop[] = []
const escapes: DevDatabase[] = []

afterAll(async () => {
  for (const loop of loops) await loop.stop()
  for (const escape of escapes) await escape.stop()
  fs.rmSync(scratchRoot, { recursive: true, force: true })
})

describe('staged reconcile under opensaas dev', () => {
  test('an additive edit goes live without a restart; a destructive one waits for `db update`', async () => {
    const projectDir = createProject('staged')
    const loop = startLoop(projectDir)
    loops.push(loop)

    const booted = await waitForState(projectDir, loop, (state) => state.columns.length > 0, 'boot')
    expect(booted.columns).toContain('title')
    expect(booted.columns).not.toContain('note')

    expect(loop.output().split('OpenSaas Generator'), 'the generator runs once').toHaveLength(2)

    const beforeAdditiveEdit = loop.output().length
    writeConfig(projectDir, '\n        note: text(),')

    const promoted = await waitForState(
      projectDir,
      loop,
      (state) => state.columns.includes('note') && state.contract.includes('"note"'),
      'the additive edit to go live',
    )
    expect(promoted.pid, 'an additive promote must not restart the app').toBe(booted.pid)

    const applied = 'Schema applied: Add column "note" to "Note".'
    await waitForOutput(loop, applied, { from: beforeAdditiveEdit })
    const printed = loop.output().slice(beforeAdditiveEdit).trim().split('\n')
    expect(printed.length, printed.join('\n')).toBeLessThanOrEqual(3)

    const rootPrismaConfig = path.join(projectDir, 'prisma.config.ts')
    fs.appendFileSync(rootPrismaConfig, '\n// held back until promotion\n', 'utf-8')

    const beforeUnchangedSave = loop.output().length
    writeConfig(projectDir, '\n        note: text(),')
    await waitForOutput(loop, 'Config saved with no change', { from: beforeUnchangedSave })
    expect(
      fs.readFileSync(rootPrismaConfig, 'utf-8'),
      'a save that changes nothing must not rewrite the live root config',
    ).toContain('// held back until promotion')

    const beforeDestructiveEdit = loop.output().length
    writeConfig(projectDir, '')
    await waitForOutput(loop, 'pnpm db:update', { from: beforeDestructiveEdit })

    expect(
      fs.readFileSync(rootPrismaConfig, 'utf-8'),
      'a parked generation must not rewrite the live root config',
    ).toContain('// held back until promotion')

    const serving = await waitForState(projectDir, loop, () => true, 'the app to answer')
    expect(serving.columns, 'the old schema keeps serving').toContain('note')
    expect(serving.contract, 'the bundle is not promoted either').toContain('"note"')
    expect(serving.pid).toBe(booted.pid)

    const update = await captureCli(projectDir, ['db', 'update', '--plan', parkedPlanId(loop)])
    expect(update.exitCode, update.output).toBe(0)

    const dropped = await waitForState(
      projectDir,
      loop,
      (state) => !state.columns.includes('note') && !state.contract.includes('"note"'),
      'the destructive change to be applied and promoted',
    )
    expect(dropped.pid, 'a destructive promote restarts the app').not.toBe(booted.pid)
    expect(
      fs.readFileSync(rootPrismaConfig, 'utf-8'),
      'promotion moves the held-back root config into place',
    ).not.toContain('// held back until promotion')

    const starts = fs.readFileSync(path.join(projectDir, 'starts.log'), 'utf-8').trim().split('\n')
    expect(starts).toHaveLength(2)

    const noop = await captureCli(projectDir, ['db', 'update'])
    expect(noop.exitCode, noop.output).toBe(0)
    const stillServing = await waitForState(projectDir, loop, () => true, 'the app to answer')
    expect(stillServing.pid).toBe(dropped.pid)
    expect(stillServing.columns).toContain('title')
  }, 600_000)

  test('`db update` with no dev loop listening names `opensaas dev`', async () => {
    const projectDir = createProject('no-loop')

    const run = await captureCli(projectDir, ['db', 'update'])

    expect(run.exitCode, run.output).not.toBe(0)
    expect(run.output).toContain('opensaas dev')
  }, 60_000)

  test('a held-back rename stops the app with the way out, and the rename keeps the data', async () => {
    const projectDir = createProject('rename')
    fs.writeFileSync(path.join(projectDir, 'app.mjs'), CONTEXT_APP, 'utf-8')
    const loop = startLoop(projectDir)
    loops.push(loop)
    await until(
      () => askContextApp(projectDir),
      (answer) => answer.rows !== undefined,
      loop,
    )
    await askContextApp(projectDir, 'POST')

    const configPath = path.join(projectDir, 'opensaas.config.ts')
    const original = fs.readFileSync(configPath, 'utf-8')
    const renamed = original.replace('title: text(', 'heading: text(')
    fs.writeFileSync(configPath, renamed, 'utf-8')
    await waitForOutput(loop, 'Plan id:')

    const command = offeredRename(loop)
    const held = await askContextApp(projectDir)
    expect(held.error).toContain(command)

    fs.writeFileSync(configPath, original, 'utf-8')
    const undone = await until(
      () => askContextApp(projectDir),
      (answer) => answer.error === undefined,
      loop,
    )
    expect(undone.rows).toHaveLength(1)

    const beforeSecondEdit = loop.output().length
    fs.writeFileSync(configPath, renamed, 'utf-8')
    await waitForOutput(loop, 'Plan id:', { from: beforeSecondEdit })
    const update = await captureCli(
      projectDir,
      command.split(' ').slice(1).join(' ').replace('db:update', 'db update').split(' '),
    )
    expect(update.exitCode, update.output).toBe(0)

    const kept = await until(
      () => askContextApp(projectDir),
      (answer) => answer.rows?.[0]?.heading !== undefined,
      loop,
    )
    expect(kept.rows?.[0]?.heading).toBe('kept')
  }, 300_000)

  test('a pack seeded alongside a parked destructive change survives to `db update`', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opensaas-new-pack-escape-'))
    const escape = await startDevDatabase({
      stateFile: path.join(stateDir, 'dev-db.json'),
      extensions: ['vector'],
    })
    escapes.push(escape)

    const projectDir = createProjectFrom(fixtureConfigNoPack, 'new-pack')
    const loop = startLoop(projectDir, { DATABASE_URL: escape.url, OPENSAAS_DEV_YES: '1' })
    loops.push(loop)

    const booted = await waitForState(projectDir, loop, (state) => state.columns.length > 0, 'boot')
    expect(booted.columns).toContain('note')
    expect(booted.extensions).toEqual([])

    const beforeEdit = loop.output().length
    fs.writeFileSync(path.join(projectDir, 'opensaas.config.ts'), ADD_PACK_AND_DROP_NOTE, 'utf-8')
    await waitForOutput(loop, 'pnpm db:update', { from: beforeEdit })

    const pgvectorRefsDir = path.join(projectDir, 'migrations', 'pgvector', 'refs')
    expect(
      fs.existsSync(pgvectorRefsDir) && fs.readdirSync(pgvectorRefsDir).length > 0,
      'the seed for the newly-declared pack must survive the parked plan',
    ).toBe(true)

    const update = await captureCli(projectDir, ['db', 'update', '--plan', parkedPlanId(loop)])
    expect(update.exitCode, update.output).toBe(0)

    const dropped = await waitForState(
      projectDir,
      loop,
      (state) => !state.columns.includes('note'),
      'the destructive change to be applied and promoted',
    )
    expect(dropped.columns).toContain('title')
    expect(dropped.extensions).toEqual(['vector'])
  }, 600_000)
})
