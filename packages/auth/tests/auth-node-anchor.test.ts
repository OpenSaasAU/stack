import { spawn } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { config as defineConfig } from '@opensaas/stack-core'
import { createTestDatabase, type TestDatabase } from '@opensaas/stack-core/testing'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { authPlugin } from '../src/config/plugin.js'
import { getAuthListRegistry } from '../src/lists/index.js'
import type { NormalizedAuthConfig } from '../src/config/types.js'

const CHILD_TIMEOUT = 120_000
const BOOT = 2 * CHILD_TIMEOUT + 120_000

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const fixtureConfig = path.join(
  packageRoot,
  'tests',
  'fixtures',
  'node-anchor',
  'opensaas.config.ts',
)
const cliEntry = path.join(
  packageRoot,
  'node_modules',
  '@opensaas',
  'stack-cli',
  'bin',
  'opensaas.js',
)
const scratchRoot = fs.mkdtempSync(path.join(packageRoot, 'tests', 'tmp-node-anchor-'))

const ANCHOR_EMAIL = 'anchor@example.com'

const PROBE = `import { createAuth } from '@opensaas/stack-auth/server'
import config from './opensaas.config.ts'
import { rawOpensaasContext } from './.opensaas/context.ts'

const auth = createAuth(config, rawOpensaasContext)
const result = await auth.api.signUpEmail({
  body: { email: '${ANCHOR_EMAIL}', password: 'anchor-password-1', name: 'Anchor' },
})

if (typeof result?.user?.id !== 'string') {
  throw new Error('signUpEmail returned no user id under plain Node')
}
console.log('ANCHOR_USER_CREATED', result.user.id)
process.exit(0)
`

interface Run {
  readonly output: string
  readonly status: number | null
  readonly signal: string | null
}

function run(
  command: string,
  args: readonly string[],
  env: Record<string, string | undefined>,
): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...args], {
      cwd: projectDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    child.stdout.setEncoding('utf-8')
    child.stderr.setEncoding('utf-8')
    child.stdout.on('data', (chunk: string) => (output += chunk))
    child.stderr.on('data', (chunk: string) => (output += chunk))
    const timer = setTimeout(() => child.kill('SIGKILL'), CHILD_TIMEOUT)
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (status, signal) => {
      clearTimeout(timer)
      resolve({ output, status, signal })
    })
  })
}

let database: TestDatabase
let opensaasConfig: OpenSaasConfig
let registry: Record<string, string>
let projectDir = ''
let generate: Run
let probe: Run

describe('the Auth adapter creates a user under plain Node', () => {
  beforeAll(async () => {
    expect(
      fs.existsSync(path.join(packageRoot, 'dist', 'server', 'index.js')),
      'the auth package must be built before this test runs (turbo `test` dependsOn `build`)',
    ).toBe(true)

    opensaasConfig = await defineConfig({
      plugins: [authPlugin({ emailAndPassword: { enabled: true } })],
      db: { provider: 'postgresql' },
      lists: {},
    })
    database = await createTestDatabase(opensaasConfig)
    const normalized = opensaasConfig._pluginData?.auth as NormalizedAuthConfig
    registry = getAuthListRegistry(normalized.models, normalized.betterAuthPlugins)

    projectDir = path.join(scratchRoot, 'auth-project')
    fs.mkdirSync(path.join(projectDir, 'node_modules', '@opensaas'), { recursive: true })
    fs.symlinkSync(
      packageRoot,
      path.join(projectDir, 'node_modules', '@opensaas', 'stack-auth'),
      'dir',
    )
    fs.symlinkSync(
      path.join(packageRoot, '..', 'cli', 'node_modules', 'prisma'),
      path.join(projectDir, 'node_modules', 'prisma'),
      'dir',
    )
    fs.copyFileSync(fixtureConfig, path.join(projectDir, 'opensaas.config.ts'))

    generate = await run(process.execPath, [cliEntry, 'generate'], process.env)

    fs.writeFileSync(path.join(projectDir, 'probe.mjs'), PROBE, 'utf-8')

    const env: Record<string, string | undefined> = {
      ...process.env,
      BETTER_AUTH_SECRET: 'plain-node-anchor-secret',
      BETTER_AUTH_URL: 'http://localhost:3000',
    }
    if (database.provenance === 'escape') {
      env.DATABASE_URL = database.url
    } else {
      delete env.DATABASE_URL
      delete env.DIRECT_DATABASE_URL
      fs.mkdirSync(path.join(projectDir, '.opensaas'), { recursive: true })
      fs.writeFileSync(
        path.join(projectDir, '.opensaas', 'dev-db.json'),
        JSON.stringify({ url: database.url, pid: process.pid }),
        'utf-8',
      )
    }

    probe = await run(process.execPath, ['probe.mjs'], env)
  }, BOOT)

  afterAll(async () => {
    await database?.close()
    fs.rmSync(scratchRoot, { recursive: true, force: true })
  })

  test('opensaas generate succeeds', () => {
    expect(generate.output, generate.output).toContain('Generation complete')
    expect(generate.status, generate.output).toBe(0)
  })

  test('the real node binary signs a user up with no flags', () => {
    expect(probe.signal, probe.output).toBe(null)
    expect(probe.output, probe.output).toContain('ANCHOR_USER_CREATED')
    expect(probe.status, probe.output).toBe(0)
  })

  test('the row reached the database', async () => {
    const listKey = registry.user
    const listDb = opensaasConfig.lists[listKey]?.db
    const schema = listDb?.schema ?? 'public'
    const table = listDb?.map ?? listKey

    const client = new pg.Client({ connectionString: database.url })
    await client.connect()
    try {
      const found = await client.query<{ email: string }>(
        `select email from "${schema}"."${table}" where email = $1`,
        [ANCHOR_EMAIL],
      )
      expect(found.rows).toHaveLength(1)
    } finally {
      await client.end()
    }
  })
})
