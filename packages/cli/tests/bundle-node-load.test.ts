import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const fixtureRoot = path.join(packageRoot, 'tests', 'fixtures', 'contract-project')
const cliEntry = path.join(packageRoot, 'bin', 'opensaas.js')
const scratchRoot = fs.mkdtempSync(path.join(packageRoot, 'tests', 'tmp-node-load-'))

afterAll(() => {
  fs.rmSync(scratchRoot, { recursive: true, force: true })
})

const PROBE = `const mod = await import('./.opensaas/context.ts')

// Nothing is eager anymore, but rawOpensaasContext must still expose a
// catch() a caller can attach without it throwing synchronously.
mod.rawOpensaasContext?.catch(() => {})

if (typeof mod.getContext !== 'function') {
  throw new Error('getContext missing from the natively loaded bundle')
}
console.log('BUNDLE_LOADED_UNDER_PLAIN_NODE')
`

describe('the generated bundle loads under plain Node', () => {
  let projectDir = ''
  let generate: ReturnType<typeof spawnSync>

  beforeAll(() => {
    expect(
      fs.existsSync(path.join(packageRoot, 'dist', 'index.js')),
      'the CLI must be built before this test runs (turbo `test` dependsOn `build`)',
    ).toBe(true)

    projectDir = path.join(scratchRoot, 'contract-project')
    fs.mkdirSync(projectDir, { recursive: true })
    fs.copyFileSync(
      path.join(fixtureRoot, 'opensaas.config.ts'),
      path.join(projectDir, 'opensaas.config.ts'),
    )

    generate = spawnSync(process.execPath, [cliEntry, 'generate'], {
      cwd: projectDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 180_000,
    })
  }, 240_000)

  test('opensaas generate succeeds', () => {
    const output = `${generate.stdout ?? ''}${generate.stderr ?? ''}`
    expect(output, output).toContain('Generation complete')
    expect(generate.status, output).toBe(0)
  })

  test('emits no compiled twin beside the bundle', () => {
    expect(fs.existsSync(path.join(projectDir, '.opensaas', 'context.ts'))).toBe(true)
    expect(fs.existsSync(path.join(projectDir, '.opensaas', 'dist'))).toBe(false)
  })

  test('the real node binary imports it with no flags', () => {
    fs.writeFileSync(path.join(projectDir, 'probe.mjs'), PROBE, 'utf-8')

    const result = spawnSync(process.execPath, ['probe.mjs'], {
      cwd: projectDir,
      encoding: 'utf-8',
      timeout: 60_000,
      killSignal: 'SIGKILL',
      env: {
        ...process.env,
        DATABASE_URL: 'postgresql://user:password@127.0.0.1:5432/never_dialled',
      },
    })

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    expect(result.signal, output).toBe(null)
    expect(output, output).toContain('BUNDLE_LOADED_UNDER_PLAIN_NODE')
    expect(result.status, output).toBe(0)
  }, 120_000)
})
