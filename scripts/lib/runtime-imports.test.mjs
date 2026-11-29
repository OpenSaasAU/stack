import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import {
  declaredSpecifiersOf,
  resolveRelativeImport,
  runtimeImportGraph,
  runtimeSpecifiersOf,
} from './runtime-imports.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'runtime-imports-'))
after(() => rmSync(scratch, { recursive: true, force: true }))

test('reads every runtime form and skips every erased one', () => {
  const source = [
    "import 'a'",
    'import { x } from "b"',
    "export * from 'c'",
    "export * as d from 'd'",
    "export { y } from 'e'",
    "const f = import('f')",
    "import g = require('g')",
    "const h = require('h')",
    "import type { T } from 'i'",
    "import { type U } from 'j'",
    "export type { V } from 'k'",
    "export { type W } from 'l'",
    "import type m = require('m')",
    "import { type U2, z } from 'n'",
  ].join('\n')
  assert.deepEqual(runtimeSpecifiersOf(source, 'probe.ts').sort(), [
    'a',
    'b',
    'c',
    'd',
    'e',
    'f',
    'g',
    'h',
    'n',
  ])
})

test('dynamic: false keeps static edges only', () => {
  const source = "import 'a'\nimport('b')\nrequire('c')"
  assert.deepEqual(runtimeSpecifiersOf(source, 'probe.ts', { dynamic: false }), ['a'])
})

test('declaration scans also see type positions', () => {
  const source = "import type { A } from 'a'\nexport type B = import('b').B\n"
  assert.deepEqual(declaredSpecifiersOf(source, 'probe.d.ts').sort(), ['a', 'b'])
  assert.deepEqual(runtimeSpecifiersOf(source, 'probe.ts'), [])
})

test('resolves .js to .ts and directories to index, never to a declaration file', () => {
  mkdirSync(join(scratch, 'dir'))
  writeFileSync(join(scratch, 'a.ts'), '')
  writeFileSync(join(scratch, 'dir', 'index.ts'), '')
  writeFileSync(join(scratch, 'only.d.ts'), '')
  const from = join(scratch, 'entry.ts')
  assert.equal(resolveRelativeImport(from, './a.js'), join(scratch, 'a.ts'))
  assert.equal(resolveRelativeImport(from, './dir'), join(scratch, 'dir', 'index.ts'))
  assert.equal(resolveRelativeImport(from, './only.js'), null)
  assert.equal(resolveRelativeImport(from, './missing'), null)
})

test('the graph follows value edges, collects bare specifiers and reports unresolved ones', () => {
  const entry = join(scratch, 'graph-entry.ts')
  writeFileSync(
    entry,
    [
      "import './a.js'",
      "import type { T } from './type-only.js'",
      "import { z } from 'zod'",
      "import './missing.js'",
    ].join('\n'),
  )
  writeFileSync(join(scratch, 'type-only.ts'), "import 'node:fs'")
  const { files, bare, unresolved } = runtimeImportGraph(entry)
  assert.ok(files.has(join(scratch, 'a.ts')))
  assert.ok(!files.has(join(scratch, 'type-only.ts')))
  assert.deepEqual([...bare], ['zod'])
  assert.deepEqual(unresolved, [`${entry}: ./missing.js`])
})
