import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const cliEntry = path.join(packageRoot, 'bin', 'opensaas.js')

let app: string

function write(file: string, content: string) {
  const target = path.join(app, file)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, content)
}

function install(versions: Record<string, string>) {
  write('package.json', JSON.stringify({ dependencies: { next: '16.0.0', ...versions } }))
  for (const [name, version] of Object.entries(versions)) {
    write(`node_modules/${name}/package.json`, JSON.stringify({ name, version }))
  }
}

function rules(...args: string[]) {
  return spawnSync(process.execPath, [cliEntry, 'rules', ...args], {
    cwd: app,
    encoding: 'utf-8',
    env: { ...process.env, DATABASE_URL: '' },
  })
}

beforeEach(() => {
  app = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-cli-'))
})

afterEach(() => {
  fs.rmSync(app, { recursive: true, force: true })
})

describe('opensaas rules check', { timeout: 30_000 }, () => {
  test('passes while every marker names the installed minor', () => {
    install({ '@opensaas/stack-core': '0.50.3', '@opensaas/stack-cli': '0.50.3' })
    write('AGENTS.md', 'Data access. Holds for stack 0.50.')
    const result = rules('check', 'AGENTS.md')
    expect([result.status, result.stderr]).toEqual([0, ''])
  })

  test('after an upgrade, fails with each rule to review and the command that shows what changed', () => {
    install({ '@opensaas/stack-core': '0.51.0-alpha.1' })
    write('AGENTS.md', 'Data access. Holds for stack 0.50.')
    write('docs/rules.md', '| No row locks. Holds for stack 0.48. |')
    const result = rules('check', 'AGENTS.md', 'docs/rules.md')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('2 rules to review, now that stack 0.51 is installed')
    expect(result.stderr).toContain('docs/rules.md line 1 (stack 0.48): No row locks.')
    expect(result.stderr).toContain('opensaas rules changes --from 0.48\n')
    expect(result.stderr).toContain('opensaas rules changes --from 0.50\n')
  })

  test('names only the line when the marker opens it, as a section note does', () => {
    install({ '@opensaas/stack-core': '0.51.0' })
    write('AGENTS.md', 'Holds for stack 0.50. Review this section.')
    expect(rules('check', 'AGENTS.md').stderr).toContain('\n  AGENTS.md line 1 (stack 0.50)\n')
  })

  test('refuses stack packages on two minor versions', () => {
    install({ '@opensaas/stack-core': '0.51.0', '@opensaas/stack-cli': '0.50.0' })
    write('AGENTS.md', 'Holds for stack 0.50.')
    const result = rules('check', 'AGENTS.md')
    expect([result.status, result.stderr]).toEqual([
      1,
      '@opensaas/stack-* packages are on 0.50 and 0.51\n',
    ])
  })

  test('refuses an app with no stack package, or one that is not installed', () => {
    write('AGENTS.md', 'Holds for stack 0.50.')
    install({})
    expect(rules('check', 'AGENTS.md').stderr).toContain('no @opensaas/stack-* package')
    write(
      'package.json',
      JSON.stringify({ devDependencies: { '@opensaas/stack-core': '^0.50.0' } }),
    )
    expect(rules('check', 'AGENTS.md').stderr).toContain('@opensaas/stack-core is not installed')
  })

  test('refuses a file that does not exist', () => {
    install({ '@opensaas/stack-core': '0.50.0' })
    const result = rules('check', 'GONE.md')
    expect([result.status, result.stderr]).toEqual([1, 'No such file: GONE.md\n'])
  })
})

describe('opensaas rules changes', { timeout: 30_000 }, () => {
  test('prints the changes from the history the package ships, outside any project', () => {
    const result = rules('changes', '--from', '0.45')
    expect(result.status).toBe(0)
    expect(result.stdout).toMatch(/^# Stack rules changed from 0\.45\.0 to \d+\.\d+\.\d+/)
    for (const heading of ['## Added', '## Removed', '## Reworded', '  - Was: ']) {
      expect(result.stdout).toContain(heading)
    }
  })

  test('refuses a version from before the history', () => {
    const result = rules('changes', '--from', '0.43')
    expect([result.status, result.stdout]).toEqual([1, ''])
    expect(result.stderr).toContain('starts at 0.44.0')
  })
})
