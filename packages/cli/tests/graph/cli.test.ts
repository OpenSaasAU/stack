import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const packageRoot = path.resolve(here, '..', '..')
const cliEntry = path.join(packageRoot, 'bin', 'opensaas.js')
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-cli-'))
const repo = path.join(scratch, 'repo')
const patterns = path.join(scratch, 'patterns')
const loadLog = path.join(scratch, 'loaded.log')
const hook = path.join(scratch, 'record-loads.mjs')

const RECORD_LOADS = `
import { registerHooks } from 'node:module'
import { appendFileSync } from 'node:fs'
registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context)
    appendFileSync(process.env.GRAPH_LOAD_LOG, resolved.url + '\\n')
    return resolved
  },
})
`

function opensaas(args: string[], cwd = repo) {
  return spawnSync(
    process.execPath,
    ['--import', pathToFileURL(hook).href, cliEntry, 'graph', ...args],
    {
      cwd,
      encoding: 'utf-8',
      env: { ...process.env, GRAPH_LOAD_LOG: loadLog, DATABASE_URL: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
}

function sha256(file: string): string {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

beforeAll(() => {
  expect(fs.existsSync(path.join(packageRoot, 'dist', 'index.js'))).toBe(true)
  fs.cpSync(path.join(here, 'fixtures', 'workspace'), repo, { recursive: true })
  fs.cpSync(path.join(here, 'fixtures', 'patterns'), patterns, { recursive: true })
  fs.writeFileSync(hook, RECORD_LOADS)
})

afterAll(() => {
  fs.rmSync(scratch, { recursive: true, force: true })
})

describe('opensaas graph index', { timeout: 30_000 }, () => {
  test('writes the same bytes twice, in a directory with no config, bundle or database', () => {
    expect(fs.existsSync(path.join(repo, 'opensaas.config.ts'))).toBe(false)
    const first = opensaas(['index', '.', '--out', path.join(scratch, 'first.json')])
    const second = opensaas(['index', '.', '--out', path.join(scratch, 'second.json')])
    expect(first.status).toBe(0)
    expect(second.status).toBe(0)
    expect(first.stderr).toContain('12 files, 20 imports')
    expect(sha256(path.join(scratch, 'second.json'))).toBe(sha256(path.join(scratch, 'first.json')))
  })

  test('writes to stdout without --out', () => {
    const result = opensaas(['index', '.'])
    expect(result.status).toBe(0)
    expect(result.stdout).toBe(fs.readFileSync(path.join(scratch, 'first.json'), 'utf-8'))
  })

  test('refuses a path that is not a directory', () => {
    const result = opensaas(['index', path.join(scratch, 'missing')])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Not a directory')
  })
})

describe('opensaas graph diff', { timeout: 30_000 }, () => {
  const baseRepo = path.join(scratch, 'base-repo')
  const baseGraph = path.join(scratch, 'base.json')

  beforeAll(() => {
    fs.cpSync(repo, baseRepo, { recursive: true })
    const main = path.join(baseRepo, 'apps', 'web', 'src', 'main.ts')
    fs.writeFileSync(
      main,
      fs
        .readFileSync(main, 'utf-8')
        .replace("import { format } from '@demo/kit'\n", '')
        .replace('[format, ', '['),
    )
    expect(opensaas(['index', '.', '--out', baseGraph], baseRepo).status).toBe(0)
  })

  test('prints only the violation the head adds, and exits 0', () => {
    const result = opensaas(['diff', baseGraph, path.join(scratch, 'first.json'), patterns])
    expect(result.status).toBe(0)
    expect(result.stdout).toBe(
      [
        '<!-- opensaas-graph-diff -->',
        '### Pattern check: 1 new violation',
        '',
        'Violations already on the base branch are not listed.',
        '',
        '#### `client-builtins`',
        '',
        'A client module reaches no Node builtin',
        '',
        '- `apps/web/src/main.ts`: reaches builtin node:fs',
        '  - → `libs/kit/src/index.ts`',
        '  - → `libs/kit/src/format.ts`',
        '  - → `node:fs`',
        '',
      ].join('\n'),
    )
  })

  test('says there are none when the head only keeps what the base has', () => {
    const out = path.join(scratch, 'diff.md')
    const head = path.join(scratch, 'first.json')
    const result = opensaas(['diff', head, head, patterns, '--out', out])
    expect(result.status).toBe(0)
    expect(fs.readFileSync(out, 'utf-8')).toContain('This change adds no pattern violations.')
  })

  test('refuses a missing base graph', () => {
    const result = opensaas(['diff', path.join(scratch, 'nope.json'), baseGraph, patterns])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('No such graph file')
  })
})

describe('opensaas graph run', { timeout: 30_000 }, () => {
  let result: ReturnType<typeof spawnSync>

  beforeAll(() => {
    fs.rmSync(loadLog, { force: true })
    result = opensaas(['run', path.join(scratch, 'first.json'), patterns])
  })

  test('prints each violation with its chain and exits 1', () => {
    expect(result.status).toBe(1)
    expect(result.stdout).toBe(
      [
        'client-builtins: 1 exemplar, 1 violation',
        '  A client module reaches no Node builtin',
        'VIOLATION [client-builtins] apps/web/src/main.ts: reaches builtin node:fs',
        '  -> libs/kit/src/index.ts',
        '  -> libs/kit/src/format.ts',
        '  -> node:fs',
        'server-actions: 1 exemplar, 0 violations',
        '  Every server action module lives under lib/',
        '',
      ].join('\n'),
    )
  })

  test('skips a helper module that exports no name and query', () => {
    expect(result.stderr).toContain(`skipped ${path.join(patterns, 'helpers', 'walk.ts')}`)
  })

  test('erases the type-only import of @opensaas/stack-cli/graph, which cannot resolve here', () => {
    const probe = spawnSync(
      process.execPath,
      [
        '-e',
        "import('@opensaas/stack-cli/graph').then(() => process.exit(0), () => process.exit(3))",
      ],
      { cwd: patterns, encoding: 'utf-8' },
    )
    expect(probe.status).toBe(3)
    expect(result.stderr).not.toContain('Cannot find')
  })

  test('loads neither Prisma, the config nor stack-core on the way', () => {
    const loaded = fs.readFileSync(loadLog, 'utf-8')
    expect(loaded).toContain('/dist/graph-cli.js')
    expect(loaded).not.toMatch(/@prisma|opensaas\.config|stack-core|\/dist\/program\.js/)
  })

  test('exits 0 when no pattern has a violation', () => {
    const clean = opensaas([
      'run',
      path.join(scratch, 'first.json'),
      path.join(patterns, 'server-actions.ts'),
    ])
    expect(clean.status).toBe(0)
    expect(clean.stdout).toContain('server-actions: 1 exemplar, 0 violations')
  })

  test('refuses a directory holding only helpers', () => {
    const helpersOnly = opensaas([
      'run',
      path.join(scratch, 'first.json'),
      path.join(patterns, 'helpers'),
    ])
    expect(helpersOnly.status).toBe(1)
    expect(helpersOnly.stderr).toContain('No patterns found')
  })

  test('refuses a file that is not a graph', () => {
    const bad = opensaas(['run', path.join(repo, 'package.json'), patterns])
    expect(bad.status).toBe(1)
    expect(bad.stderr).toContain('Not a version 1 graph file')
  })
})
