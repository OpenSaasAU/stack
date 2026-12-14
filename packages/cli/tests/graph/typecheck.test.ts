import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { expect, test } from 'vitest'

const cliRoot = path.resolve(import.meta.dirname, '../..')
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc')

test('the patterns typecheck covers the stack patterns and the fixture patterns', () => {
  const result = spawnSync(
    process.execPath,
    [tsc, '-p', 'tsconfig.patterns.json', '--listFilesOnly'],
    { cwd: cliRoot, encoding: 'utf-8' },
  )
  expect(result.status).toBe(0)
  const files = result.stdout.split('\n').map((file) => path.relative(cliRoot, file))
  expect(files).toEqual(
    expect.arrayContaining([
      '../../patterns/client-server.ts',
      'tests/graph/fixtures/patterns/client-builtins.ts',
      'tests/graph/fixtures/patterns/server-actions.ts',
      'tests/graph/fixtures/patterns/helpers/walk.ts',
      'src/graph/index.ts',
    ]),
  )
  expect(files.some((file) => file.startsWith('dist/'))).toBe(false)
})
