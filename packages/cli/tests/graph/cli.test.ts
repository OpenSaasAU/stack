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
    expect(first.stderr).toContain('12 files, 20 imports, 4 type-only')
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

describe('opensaas graph rules', { timeout: 30_000 }, () => {
  const root = path.join(scratch, 'rules-root')
  const table = path.join(root, 'docs', 'adr', 'rule-coverage.md')
  const rules = path.join(root, 'docs', 'adr', 'rules.json')
  const STALE_TOTALS = `| Class | Rules |
|---|---|
| pattern | 0 |
| lint-test | 0 |
| uncovered | 0 |
| not code | 0 |
| **total** | 0 |`
  const TABLE = `# Rule coverage

## Totals by class

${STALE_TOTALS}

## Every rule and its check

| ADR | Rule | Class | Checked by |
|---|---|---|---|
| [0001](0001-a.md) | A test holds it | lint-test | \`src/a.test.ts\` |
| [0002](0002-b.md) | A pattern holds it | pattern | \`client-server\` |
| [0003](0003-c.md) | Nothing holds it | uncovered | needs a test |
`

  beforeAll(() => {
    fs.mkdirSync(path.dirname(table), { recursive: true })
    fs.mkdirSync(path.join(root, 'src'), { recursive: true })
    fs.mkdirSync(path.join(root, 'patterns'), { recursive: true })
    fs.writeFileSync(path.join(root, 'src', 'a.test.ts'), '')
    fs.writeFileSync(path.join(root, 'patterns', 'client-server.ts'), '')
    fs.writeFileSync(table, TABLE)
  })

  function rulesCommand(...args: string[]) {
    return opensaas(['rules', 'docs/adr/rule-coverage.md', ...args], root)
  }

  test('prints the rules file without --write or --check, loading nothing heavy', () => {
    fs.writeFileSync(loadLog, '')
    const printed = rulesCommand()
    expect(printed.status).toBe(0)
    expect(JSON.parse(printed.stdout)).toEqual([
      {
        adr: 'ADR-0001',
        rule: 'A test holds it',
        class: 'lint-test',
        checks: [{ file: 'src/a.test.ts' }],
      },
      {
        adr: 'ADR-0002',
        rule: 'A pattern holds it',
        class: 'pattern',
        checks: [],
      },
      { adr: 'ADR-0003', rule: 'Nothing holds it', class: 'uncovered', checks: [] },
    ])
    const loaded = fs.readFileSync(loadLog, 'utf-8')
    expect(loaded).toContain('/dist/graph-cli.js')
    expect(loaded).not.toMatch(/@prisma|opensaas\.config|stack-core|\/dist\/program\.js/)
  })

  test('--check fails naming both the missing rules file and the stale totals', () => {
    const checked = rulesCommand('--check', 'docs/adr/rules.json')
    expect(checked.status).toBe(1)
    expect(checked.stderr).toContain('docs/adr/rules.json is not what the rows of')
    expect(checked.stderr).toContain('the totals by class do not add up to its rows')
  })

  test('--write writes the rules file and the totals, after which --check passes', () => {
    const written = rulesCommand('--write', 'docs/adr/rules.json')
    expect(written.status).toBe(0)
    expect(written.stdout).toContain('3 rules -> docs/adr/rules.json')
    expect(fs.readFileSync(table, 'utf-8')).toContain(
      '| pattern   | 1     |\n| lint-test | 1     |\n| uncovered | 1     |\n| not code  | 0     |\n| **total** | 3     |',
    )
    const checked = rulesCommand('--check', 'docs/adr/rules.json')
    expect(checked.stderr).toBe('')
    expect(checked.status).toBe(0)
  })

  test('--check fails when the rules file is hand-edited', () => {
    const original = fs.readFileSync(rules, 'utf-8')
    fs.writeFileSync(rules, original.replace('Nothing holds it', 'Hand edited'))
    const checked = rulesCommand('--check', 'docs/adr/rules.json')
    fs.writeFileSync(rules, original)
    expect(checked.status).toBe(1)
    expect(checked.stderr).toContain('is not what the rows of')
    expect(checked.stderr).not.toContain('totals')
  })

  test('--check fails when a row is added and the totals are not recounted', () => {
    const original = fs.readFileSync(table, 'utf-8')
    fs.writeFileSync(table, `${original.trimEnd()}\n| [0004](0004-d.md) | New | not code | |\n`)
    const checked = rulesCommand('--check', 'docs/adr/rules.json')
    fs.writeFileSync(table, original)
    expect(checked.status).toBe(1)
    expect(checked.stderr).toContain('the totals by class do not add up to its rows')
  })

  test('refuses a check naming a file that does not exist', () => {
    const original = fs.readFileSync(table, 'utf-8')
    fs.writeFileSync(table, original.replace('`src/a.test.ts`', '`src/gone.test.ts`'))
    const checked = rulesCommand('--check', 'docs/adr/rules.json')
    fs.writeFileSync(table, original)
    expect(checked.status).toBe(1)
    expect(checked.stderr).toContain('ADR-0001: src/gone.test.ts')
  })

  test('refuses a rule whose document does not exist, and takes it once it does', () => {
    const original = fs.readFileSync(table, 'utf-8')
    const originalRules = fs.readFileSync(rules, 'utf-8')
    const guide = path.join(root, 'docs', 'billing.md')
    fs.writeFileSync(
      table,
      `${original.trimEnd()}\n| [docs/billing.md](../billing.md) | New | uncovered | |\n`,
    )
    const refused = rulesCommand('--write', 'docs/adr/rules.json')
    fs.writeFileSync(guide, '')
    const written = rulesCommand('--write', 'docs/adr/rules.json')
    const rewritten = fs.readFileSync(rules, 'utf-8')
    fs.rmSync(guide)
    fs.writeFileSync(table, original)
    fs.writeFileSync(rules, originalRules)
    expect(refused.status).toBe(1)
    expect(refused.stderr).toContain('docs/billing.md')
    expect(written.status).toBe(0)
    expect(JSON.parse(rewritten).at(-1)).toMatchObject({ adr: 'docs/billing.md', rule: 'New' })
  })

  test('refuses a pattern row whose pattern has no module, naming the row, and writes nothing', () => {
    const original = fs.readFileSync(table, 'utf-8')
    const before = fs.readFileSync(rules, 'utf-8')
    fs.writeFileSync(table, original.replace('`client-server`', '`unbuilt`'))
    const written = rulesCommand('--write', 'docs/adr/rules.json')
    const checked = rulesCommand('--check', 'docs/adr/rules.json')
    fs.writeFileSync(table, original)
    for (const result of [written, checked]) {
      expect(result.status).toBe(1)
      expect(result.stderr).toMatch(/line \d+ \(ADR-0002\): patterns\/unbuilt\.ts/)
    }
    expect(fs.readFileSync(rules, 'utf-8')).toBe(before)
  })

  test('refuses a malformed row, naming its line, and writes nothing', () => {
    const original = fs.readFileSync(table, 'utf-8')
    const before = fs.readFileSync(rules, 'utf-8')
    fs.writeFileSync(table, original.replace('| lint-test | `src', '| lint | `src'))
    const written = rulesCommand('--write', 'docs/adr/rules.json')
    fs.writeFileSync(table, original)
    expect(written.status).toBe(1)
    expect(written.stderr).toMatch(/docs\/adr\/rule-coverage\.md: line \d+: the class "lint"/)
    expect(fs.readFileSync(rules, 'utf-8')).toBe(before)
  })

  test('refuses --write with --check', () => {
    const both = rulesCommand('--write', 'a.json', '--check', 'b.json')
    expect(both.status).toBe(1)
    expect(both.stderr).toContain('Pass --write or --check, not both')
  })
})
