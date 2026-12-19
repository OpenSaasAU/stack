import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { indexRepository, loadPatterns, runPatterns } from '@opensaas/stack-cli/graph'
import { repoRoot } from './lib/client-server-graph.mjs'

const PATTERNS = [
  'storage-no-provider-packages',
  'core-no-react',
  'filter-no-orm',
  'core-no-static-pglite',
  'procedure-client-no-registry',
  'rag-no-static-openai',
  'database-errors-imports-nothing',
]

const MANIFESTS = {
  'package.json': { name: 'fixture', private: true },
  'packages/core/package.json': { name: '@opensaas/stack-core' },
  'packages/storage/package.json': { name: '@opensaas/stack-storage' },
  'packages/storage-s3/package.json': {
    name: '@opensaas/stack-storage-s3',
    exports: { '.': './src/index.ts' },
  },
  'packages/rag/package.json': { name: '@opensaas/stack-rag' },
  'packages/ui/package.json': { name: '@opensaas/stack-ui' },
}

const fixtures = []

after(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true })
})

function fixture(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'adr-patterns-'))
  fixtures.push(dir)
  const all = {
    ...Object.fromEntries(Object.entries(MANIFESTS).map(([f, m]) => [f, JSON.stringify(m)])),
    ...files,
  }
  for (const [file, text] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    writeFileSync(path.join(dir, file), text)
  }
  return dir
}

async function run(name, files) {
  const { patterns } = await loadPatterns(path.join(repoRoot, 'patterns', `${name}.ts`))
  assert.equal(patterns.length, 1)
  const [report] = runPatterns(indexRepository(fixture(files)), patterns)
  assert.equal(report.name, name)
  return {
    exemplars: report.exemplars,
    violations: Object.fromEntries(report.violations.map((v) => [v.file, v])),
  }
}

describe('every ADR pattern on this repository', () => {
  test('loads under its own file name and reports at least one exemplar and no violation', async () => {
    const graph = indexRepository(repoRoot)
    for (const name of PATTERNS) {
      const { patterns } = await loadPatterns(path.join(repoRoot, 'patterns', `${name}.ts`))
      const [report] = runPatterns(graph, patterns)
      assert.equal(report.name, name)
      assert.ok(report.exemplars.length > 0, `${name} has no exemplar`)
      assert.deepEqual(report.violations, [], name)
    }
  })
})

describe('storage-no-provider-packages', () => {
  test('flags a provider reached by package name, by relative path and by import()', async () => {
    const { exemplars, violations } = await run('storage-no-provider-packages', {
      'packages/storage-s3/src/index.ts': 'export const s3 = 1\n',
      'packages/storage/src/clean.ts': "import { z } from 'zod'\nexport const a = z\n",
      'packages/storage/src/by-name.ts':
        "import { s3 } from '@opensaas/stack-storage-s3'\nexport const a = s3\n",
      'packages/storage/src/by-path.ts':
        "import { s3 } from '../../storage-s3/src/index.js'\nexport const a = s3\n",
      'packages/storage/src/lazy.ts':
        "export const load = () => import('@opensaas/stack-storage-s3')\n",
      'packages/storage/src/by-name.test.ts':
        "import { s3 } from '@opensaas/stack-storage-s3'\nexport const a = s3\n",
    })
    assert.deepEqual(exemplars, ['packages/storage/src/clean.ts'])
    assert.deepEqual(Object.keys(violations).sort(), [
      'packages/storage/src/by-name.ts',
      'packages/storage/src/by-path.ts',
      'packages/storage/src/lazy.ts',
    ])
  })
})

describe('core-no-react', () => {
  test('flags react reached directly, through a relative path into another package, and through a .tsx file', async () => {
    const { exemplars, violations } = await run('core-no-react', {
      'packages/core/src/clean.ts': "import { b } from './b.js'\nexport const a = b\n",
      'packages/core/src/b.ts': 'export const b = 1\n',
      'packages/core/src/direct.ts':
        "import { useState } from 'react'\nexport const a = useState\n",
      'packages/core/src/sideways.ts':
        "import { Widget } from '../../ui/src/widget.js'\nexport const a = Widget\n",
      'packages/ui/src/widget.ts':
        "import { createElement } from 'react'\nexport const Widget = createElement\n",
      'packages/core/src/jsx.ts': "import { Thing } from './thing.js'\nexport const a = Thing\n",
      'packages/core/src/thing.tsx': 'export const Thing = () => null\n',
    })
    assert.deepEqual(exemplars, ['packages/core/src/b.ts', 'packages/core/src/clean.ts'])
    assert.deepEqual(violations['packages/core/src/sideways.ts'].chain, [
      'packages/core/src/sideways.ts',
      'packages/ui/src/widget.ts',
      'react',
    ])
    assert.deepEqual(Object.keys(violations).sort(), [
      'packages/core/src/direct.ts',
      'packages/core/src/jsx.ts',
      'packages/core/src/sideways.ts',
      'packages/core/src/thing.tsx',
    ])
  })
})

describe('filter-no-orm', () => {
  test('flags the ORM reached through a relative path outside filter/ and through import()', async () => {
    const { exemplars, violations } = await run('filter-no-orm', {
      'packages/core/src/filter/clean.ts': "import { p } from './parse.js'\nexport const a = p\n",
      'packages/core/src/filter/parse.ts': 'export const p = 1\n',
      'packages/core/src/filter/via-context.ts':
        "import { c } from '../context/engine.js'\nexport const a = c\n",
      'packages/core/src/context/engine.ts':
        "import postgres from '@prisma/orm-postgres/runtime'\nexport const c = postgres\n",
      'packages/core/src/filter/lazy.ts':
        "export const load = () => import('@prisma/orm-postgres/runtime')\n",
      'packages/core/src/filter/typed.ts':
        "import type { Contract } from '@prisma/orm-postgres'\nexport type A = Contract\n",
    })
    assert.deepEqual(exemplars, [
      'packages/core/src/filter/clean.ts',
      'packages/core/src/filter/parse.ts',
      'packages/core/src/filter/typed.ts',
    ])
    assert.deepEqual(violations['packages/core/src/filter/via-context.ts'].chain, [
      'packages/core/src/filter/via-context.ts',
      'packages/core/src/context/engine.ts',
      '@prisma/orm-postgres/runtime',
    ])
    assert.deepEqual(Object.keys(violations).sort(), [
      'packages/core/src/filter/lazy.ts',
      'packages/core/src/filter/via-context.ts',
    ])
  })
})

describe('core-no-static-pglite', () => {
  const lazyDevDatabase = {
    'packages/core/src/db/dev-database.ts':
      "export async function start() {\n  return (await import('@electric-sql/pglite')).PGlite\n}\n",
  }

  test('passes a testing entry that reaches PGlite, pg and the dev database only through import()', async () => {
    const { exemplars, violations } = await run('core-no-static-pglite', {
      ...lazyDevDatabase,
      'packages/core/src/testing/index.ts': "export { create } from './context.js'\n",
      'packages/core/src/testing/context.ts':
        "import type { Pool } from 'pg'\nexport async function create(): Promise<Pool | null> {\n  await import('../db/dev-database.js')\n  return (await import('pg')).default.Pool ? null : null\n}\n",
      'packages/core/src/db/client.ts': "import { Pool } from 'pg'\nexport const pool = Pool\n",
    })
    assert.deepEqual(violations, {})
    assert.deepEqual(exemplars, [
      'packages/core/src/db/dev-database.ts',
      'packages/core/src/testing/index.ts',
    ])
  })

  test('flags a static PGlite import anywhere in core, and a static chain from the testing entry to pg or the dev database', async () => {
    const pg = await run('core-no-static-pglite', {
      ...lazyDevDatabase,
      'packages/core/src/eager.ts': "export { PGlite } from '@electric-sql/pglite-socket'\n",
      'packages/core/src/testing/index.ts': "export { pool } from '../db/client.js'\n",
      'packages/core/src/db/client.ts': "import { Pool } from 'pg'\nexport const pool = Pool\n",
    })
    assert.deepEqual(Object.keys(pg.violations).sort(), [
      'packages/core/src/eager.ts',
      'packages/core/src/testing/index.ts',
    ])
    assert.deepEqual(pg.violations['packages/core/src/testing/index.ts'].chain, [
      'packages/core/src/testing/index.ts',
      'packages/core/src/db/client.ts',
      'pg',
    ])

    const devDatabase = await run('core-no-static-pglite', {
      ...lazyDevDatabase,
      'packages/core/src/testing/index.ts':
        "import { start } from '../../src/db/dev-database.js'\nexport const s = start\n",
    })
    assert.deepEqual(Object.keys(devDatabase.violations), ['packages/core/src/testing/index.ts'])
  })
})

describe('procedure-client-no-registry', () => {
  const codes = { 'packages/core/src/procedures/codes.ts': 'export const CODES = []\n' }

  test('allows type imports and the codes module, matched on its resolved path', async () => {
    const { exemplars, violations } = await run('procedure-client-no-registry', {
      ...codes,
      'packages/core/src/procedures/procedure.ts': 'export const registry = {}\n',
      'packages/core/src/procedures/client.ts':
        "import type { registry } from './procedure.js'\nimport { CODES } from '../procedures/codes.js'\nexport const a: typeof registry | typeof CODES = CODES\n",
    })
    assert.deepEqual(violations, {})
    assert.deepEqual(exemplars, [
      'packages/core/src/procedures/client.ts',
      'packages/core/src/procedures/codes.ts',
    ])
  })

  test('flags a runtime import of the registry, and any runtime import in the codes module', async () => {
    const { violations } = await run('procedure-client-no-registry', {
      'packages/core/src/procedures/codes.ts': "import { z } from 'zod'\nexport const CODES = z\n",
      'packages/core/src/procedures/procedure.ts': 'export const registry = {}\n',
      'packages/core/src/procedures/client.ts':
        "import { registry } from '../procedures/procedure.js'\nexport const a = registry\n",
    })
    assert.deepEqual(Object.keys(violations).sort(), [
      'packages/core/src/procedures/client.ts',
      'packages/core/src/procedures/codes.ts',
    ])
    assert.match(violations['packages/core/src/procedures/client.ts'].reason, /procedure\.js/)
  })
})

describe('rag-no-static-openai', () => {
  test('takes import() as the exemplar and flags a static import or a require', async () => {
    const { exemplars, violations } = await run('rag-no-static-openai', {
      'packages/rag/src/lazy.ts': "export const load = () => import('openai')\n",
      'packages/rag/src/typed.ts': "import type OpenAI from 'openai'\nexport type A = OpenAI\n",
      'packages/rag/src/eager.ts': "import OpenAI from 'openai'\nexport const a = OpenAI\n",
      'packages/rag/src/required.ts': "export const a = require('openai/resources')\n",
    })
    assert.deepEqual(exemplars, ['packages/rag/src/lazy.ts'])
    assert.deepEqual(Object.keys(violations).sort(), [
      'packages/rag/src/eager.ts',
      'packages/rag/src/required.ts',
    ])
  })
})

describe('database-errors-imports-nothing', () => {
  test('passes type-only imports and flags any runtime import, however it is spelt', async () => {
    const clean = await run('database-errors-imports-nothing', {
      'packages/core/src/lib/database-errors.ts':
        "import type { Origin } from '../origin.js'\nexport type A = Origin\n",
      'packages/core/src/origin.ts': 'export type Origin = string\n',
    })
    assert.deepEqual(clean.exemplars, ['packages/core/src/lib/database-errors.ts'])
    assert.deepEqual(clean.violations, {})

    const broken = await run('database-errors-imports-nothing', {
      'packages/core/src/lib/database-errors.ts':
        "import { origin } from '../../src/origin.js'\nexport const a = origin\n",
      'packages/core/src/origin.ts': 'export const origin = 1\n',
    })
    assert.deepEqual(Object.keys(broken.violations), ['packages/core/src/lib/database-errors.ts'])
  })

  test('reports a moved module rather than passing silently', async () => {
    const { exemplars, violations } = await run('database-errors-imports-nothing', {
      'packages/core/src/lib/errors.ts': 'export const a = 1\n',
    })
    assert.deepEqual(exemplars, [])
    assert.match(violations['packages/core/src/lib/database-errors.ts'].reason, /not in the graph/)
  })
})
