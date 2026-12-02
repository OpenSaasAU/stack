import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cliEntry = path.join(packageRoot, 'bin', 'opensaas.js')
const scratchRoot = fs.mkdtempSync(path.join(packageRoot, 'tests', 'tmp-client-'))

afterAll(() => {
  fs.rmSync(scratchRoot, { recursive: true, force: true })
})

const CONFIG = `import { appendFileSync } from 'node:fs'
import { Pool } from 'pg'
import { config, list } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'

const slowConfig = {
  name: 'slow-config',
  version: '0.0.0',
  init: async () => {
    await new Promise((resolve) => setTimeout(resolve, 500))
  },
}

const pool = {
  pg: () => {
    appendFileSync(process.env.PG_FACTORY_LOG ?? 'pg-factory.log', 'called\\n')
    return new Pool({ connectionString: 'postgres://nobody@127.0.0.1:1/never-dialled' })
  },
}

export default config({
  plugins: [slowConfig],
  db: {
    provider: 'postgresql',
    client: process.env.OPENSAAS_TEST_POOL === '1' ? pool : undefined,
  },
  lists: {
    Note: list({ fields: { body: text() } }),
  },
})
`

const CONCURRENCY_PROBE = `const mod = await import('./.opensaas/context.ts')

const contexts = await Promise.all([mod.getContext(), mod.getContext(), mod.rawOpensaasContext])
if (contexts.some((context) => typeof context?.db !== 'object')) {
  throw new Error('a context came back without a db surface')
}
console.log('CONTEXTS_READY')
`

const RECOVERY_PROBE = `const mod = await import('./.opensaas/context.ts')

let firstError = null
try {
  await mod.getContext()
} catch (error) {
  firstError = error
}
if (firstError === null) throw new Error('the first context resolved with no connection URL')
console.log('FIRST_FAILED:' + firstError.name)

process.env.DATABASE_URL = 'postgres://nobody@127.0.0.1:1/never-dialled'
const context = await mod.getContext()
if (typeof context?.db !== 'object') throw new Error('the recovered context carried no db surface')
console.log('RECOVERED')
`

const RAW_CONTEXT_RECOVERY_PROBE = `const mod = await import('./.opensaas/context.ts')

const rawContext = mod.rawOpensaasContext

let firstError = null
try {
  await rawContext
} catch (error) {
  firstError = error
}
if (firstError === null) throw new Error('the first rawOpensaasContext resolved with no connection URL')
console.log('RAW_FIRST_FAILED:' + firstError.name)

process.env.DATABASE_URL = 'postgres://nobody@127.0.0.1:1/never-dialled'
const context = await rawContext
if (typeof context?.db !== 'object') throw new Error('the recovered raw context carried no db surface')
console.log('RAW_RECOVERED')
`

describe('the generated client is constructed once, from db.client', () => {
  let projectDir = ''
  let factoryLog = ''
  let generate: ReturnType<typeof spawnSync>

  const calls = (): number =>
    fs.existsSync(factoryLog)
      ? fs.readFileSync(factoryLog, 'utf-8').split('\n').filter(Boolean).length
      : 0

  const runProbe = (name: string, source: string, env: Record<string, string>) => {
    fs.writeFileSync(path.join(projectDir, name), source, 'utf-8')

    return spawnSync(process.execPath, [name], {
      cwd: projectDir,
      encoding: 'utf-8',
      timeout: 60_000,
      killSignal: 'SIGKILL',
      env: { ...process.env, PG_FACTORY_LOG: factoryLog, ...env },
    })
  }

  beforeAll(() => {
    expect(
      fs.existsSync(path.join(packageRoot, 'dist', 'index.js')),
      'the CLI must be built before this test runs (turbo `test` dependsOn `build`)',
    ).toBe(true)

    projectDir = path.join(scratchRoot, 'client-project')
    factoryLog = path.join(projectDir, 'pg-factory.log')
    fs.mkdirSync(projectDir, { recursive: true })
    fs.writeFileSync(path.join(projectDir, 'opensaas.config.ts'), CONFIG, 'utf-8')

    generate = spawnSync(process.execPath, [cliEntry, 'generate'], {
      cwd: projectDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 180_000,
      env: { ...process.env, PG_FACTORY_LOG: factoryLog, OPENSAAS_TEST_POOL: '1' },
    })
  }, 240_000)

  test('opensaas generate succeeds', () => {
    const output = `${generate.stdout ?? ''}${generate.stderr ?? ''}`
    expect(output, output).toContain('Generation complete')
    expect(generate.status, output).toBe(0)
  })

  test('loading the config for generation never calls db.client.pg', () => {
    expect(calls()).toBe(0)
  })

  test('three racing consumers construct one client and call the factory once', () => {
    const result = runProbe('probe.mjs', CONCURRENCY_PROBE, {
      NODE_ENV: 'production',
      OPENSAAS_TEST_POOL: '1',
      DATABASE_URL: '',
      DIRECT_DATABASE_URL: '',
    })

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    expect(result.signal, output).toBe(null)
    expect(output, output).toContain('CONTEXTS_READY')
    expect(result.status, output).toBe(0)
    expect(calls()).toBe(1)
  }, 120_000)

  test('two copies of the generated module share one client, under NODE_ENV=production', () => {
    const opensaasDir = path.join(projectDir, '.opensaas')
    fs.copyFileSync(path.join(opensaasDir, 'context.ts'), path.join(opensaasDir, 'context-copy.ts'))
    const callsBefore = calls()

    const result = runProbe(
      'two-copies.mjs',
      `const [first, second] = await Promise.all([
  import('./.opensaas/context.ts'),
  import('./.opensaas/context-copy.ts'),
])
const contexts = await Promise.all([first.getContext(), second.getContext()])
if (contexts.some((context) => typeof context?.db !== 'object')) {
  throw new Error('a context came back without a db surface')
}
console.log('TWO_COPIES_READY')
`,
      {
        NODE_ENV: 'production',
        OPENSAAS_TEST_POOL: '1',
        DATABASE_URL: '',
        DIRECT_DATABASE_URL: '',
      },
    )

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    expect(result.signal, output).toBe(null)
    expect(output, output).toContain('TWO_COPIES_READY')
    expect(result.status, output).toBe(0)
    expect(calls() - callsBefore).toBe(1)
  }, 120_000)

  test('a client published from another contract is replaced, not adopted, and its pool ended', () => {
    const opensaasDir = path.join(projectDir, '.opensaas')
    const prismaDir = path.join(projectDir, 'prisma')
    const contract = JSON.parse(fs.readFileSync(path.join(prismaDir, 'contract.json'), 'utf-8'))
    contract.storage.storageHash = 'sha256:another-contract'
    fs.writeFileSync(path.join(prismaDir, 'contract-b.json'), JSON.stringify(contract), 'utf-8')
    const source = fs
      .readFileSync(path.join(opensaasDir, 'context.ts'), 'utf-8')
      .replaceAll('contract.json', 'contract-b.json')
    fs.writeFileSync(path.join(opensaasDir, 'context-b.ts'), source, 'utf-8')
    const callsBefore = calls()

    const result = runProbe(
      'replace.mjs',
      `const a = await import('./.opensaas/context.ts')
const b = await import('./.opensaas/context-b.ts')
await a.getContext()
await a.getContext()
console.log('SAME_CONTRACT_DONE')
await b.getContext()
console.log('REPLACED')
`,
      { OPENSAAS_TEST_POOL: '1', DATABASE_URL: '', DIRECT_DATABASE_URL: '' },
    )

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    expect(result.signal, output).toBe(null)
    expect(output, output).toContain('REPLACED')
    expect(result.status, output).toBe(0)
    expect(calls() - callsBefore).toBe(2)
  }, 120_000)

  test('a construction that failed for want of a URL does not poison the next', () => {
    const result = runProbe('recovery.mjs', RECOVERY_PROBE, {
      OPENSAAS_TEST_POOL: '',
      DATABASE_URL: '',
      DIRECT_DATABASE_URL: '',
    })

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    expect(result.signal, output).toBe(null)
    expect(output, output).toContain('FIRST_FAILED:DatabaseUrlUnresolvedError')
    expect(output, output).toContain('RECOVERED')
    expect(result.status, output).toBe(0)
  }, 120_000)

  test('the same rawOpensaasContext reference recovers after a failed first await (#1377)', () => {
    const result = runProbe('raw-recovery.mjs', RAW_CONTEXT_RECOVERY_PROBE, {
      OPENSAAS_TEST_POOL: '',
      DATABASE_URL: '',
      DIRECT_DATABASE_URL: '',
    })

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    expect(result.signal, output).toBe(null)
    expect(output, output).toContain('RAW_FIRST_FAILED:DatabaseUrlUnresolvedError')
    expect(output, output).toContain('RAW_RECOVERED')
    expect(result.status, output).toBe(0)
  }, 120_000)
})
