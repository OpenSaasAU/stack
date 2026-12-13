import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { indexRepository, loadPatterns, runPatterns } from '@opensaas/stack-cli/graph'
import {
  APPLICATION_ROOTS,
  CLIENT_ENTRIES,
  SELF_TEST_BAD,
  SELF_TEST_GOOD,
  SELF_TEST_REASONS,
  check,
  repoRoot,
} from './lib/client-server-graph.mjs'

const PATTERN = path.join(repoRoot, 'patterns/client-server.ts')
const SELF_TEST = path.join(repoRoot, 'scripts/client-server-graph/self-test')
const FIXTURE_APP = 'packages/app/src/'

function byRoot(a, b) {
  return a.root < b.root ? -1 : a.root > b.root ? 1 : 0
}

function relativeTo(base, file) {
  return path.relative(base, file).split(path.sep).join('/')
}

async function runPattern(repo) {
  const { patterns } = await loadPatterns(PATTERN)
  assert.equal(patterns.length, 1, `expected one pattern in ${PATTERN}`)
  const [report] = runPatterns(indexRepository(repo), patterns)
  return {
    roots: [...report.exemplars, ...report.violations.map((v) => v.file)].sort(),
    violations: report.violations.map((v) => ({ root: v.file, reason: v.reason })).sort(byRoot),
    report,
  }
}

function runScript(base, packagesDir, applicationDirs, entries) {
  const { roots, findings } = check(packagesDir, applicationDirs, entries)
  return {
    roots: roots.map((root) => relativeTo(base, root)).sort(),
    violations: findings
      .map((f) => ({ root: relativeTo(base, f.root), reason: `reaches ${f.reached} (${f.why})` }))
      .sort(byRoot),
  }
}

function runScriptOnRepo() {
  return runScript(
    repoRoot,
    path.join(repoRoot, 'packages'),
    APPLICATION_ROOTS.map((dir) => path.join(repoRoot, dir)),
    CLIENT_ENTRIES.map((file) => path.join(repoRoot, file)),
  )
}

describe('the client-server pattern on the self-test fixtures', () => {
  let pattern
  let script

  before(async () => {
    pattern = await runPattern(SELF_TEST)
    script = runScript(
      SELF_TEST,
      path.join(SELF_TEST, 'packages'),
      [],
      CLIENT_ENTRIES.map((file) => path.join(SELF_TEST, file)).filter((file) =>
        pattern.roots.includes(relativeTo(SELF_TEST, file)),
      ),
    )
  })

  test('walks the same roots as the script', () => {
    assert.deepEqual(pattern.roots, script.roots)
  })

  test('reports the same violating roots and reasons as the script', () => {
    assert.deepEqual(pattern.violations, script.violations)
  })

  test("flags exactly the script's SELF_TEST_BAD fixtures", () => {
    assert.deepEqual(
      pattern.violations.map((v) => v.root),
      SELF_TEST_BAD.map((name) => FIXTURE_APP + name).sort(),
    )
  })

  test("clears the script's SELF_TEST_GOOD fixtures and the client-safe entry", () => {
    assert.deepEqual(
      pattern.report.exemplars,
      [
        ...SELF_TEST_GOOD.map((name) => FIXTURE_APP + name),
        'packages/core/src/client-safe.ts',
      ].sort(),
    )
  })

  test("gives the script's SELF_TEST_REASONS", () => {
    for (const [name, { reached, why }] of Object.entries(SELF_TEST_REASONS)) {
      const found = pattern.violations.find((v) => v.root === FIXTURE_APP + name)
      assert.equal(found?.reason, `reaches ${reached} (${why})`, name)
    }
  })
})

describe('the client-server pattern on this repository', () => {
  test('reports zero violations over the same roots as the script', async () => {
    const pattern = await runPattern(repoRoot)
    const script = runScriptOnRepo()
    assert.deepEqual(pattern.violations, [])
    assert.deepEqual(script.violations, [])
    assert.deepEqual(pattern.roots, script.roots)
  })
})

describe('the client-server pattern with a deliberate break', () => {
  const breakDir = path.join(repoRoot, 'packages/ui/src', `client-server-break-${process.pid}`)
  const write = (name, text) => writeFileSync(path.join(breakDir, name), text)

  before(() => {
    mkdirSync(breakDir, { recursive: true })
    write(
      'core-root.tsx',
      "'use client'\nimport { getUrlKey } from '@opensaas/stack-core'\nexport const key = getUrlKey('Post')\n",
    )
    write(
      'server-package.tsx',
      "'use client'\nimport { Pool } from 'pg'\nexport const pool = Pool\n",
    )
    write(
      'missing.tsx',
      "'use client'\nimport { value } from './does-not-exist'\nexport const found = value\n",
    )
    write('helper.ts', "import { readFileSync } from 'node:fs'\nexport const read = readFileSync\n")
    write(
      'transitive.tsx',
      "'use client'\nimport { read } from './helper'\nexport const reader = read\n",
    )
    write(
      'action-boundary.tsx',
      "'use client'\nimport { act } from './action'\nexport const run = act\n",
    )
    write(
      'action.ts',
      "'use server'\nimport { readFileSync } from 'node:fs'\nexport async function act() {\n  return readFileSync\n}\n",
    )
  })

  after(() => rmSync(breakDir, { recursive: true, force: true }))

  test('reports the same violating roots and reasons as the script', async () => {
    const pattern = await runPattern(repoRoot)
    const script = runScriptOnRepo()
    const prefix = relativeTo(repoRoot, breakDir) + '/'
    assert.deepEqual(
      pattern.violations.map((v) => v.root),
      ['core-root.tsx', 'missing.tsx', 'server-package.tsx', 'transitive.tsx'].map(
        (name) => prefix + name,
      ),
    )
    assert.deepEqual(pattern.violations, script.violations)
    assert.deepEqual(pattern.roots, script.roots)
  })
})
