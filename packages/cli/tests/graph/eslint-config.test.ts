import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { eslintRuleFiles, loadEslintConfig } from '../../src/graph/eslint-config.js'

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-eslint-config-'))

afterAll(() => {
  fs.rmSync(scratch, { recursive: true, force: true })
})

let configs = 0

async function coverage(blocks: unknown[], id: string, indexed: string[]) {
  const dir = path.join(scratch, `config-${configs++}`)
  fs.mkdirSync(dir)
  fs.writeFileSync(
    path.join(dir, 'eslint.config.mjs'),
    `export default ${JSON.stringify(blocks)}\n`,
  )
  const files = eslintRuleFiles(await loadEslintConfig(undefined, dir), id, indexed)
  return files === null ? null : [...files.covered]
}

async function exempted(blocks: unknown[], id: string, indexed: string[]) {
  const dir = path.join(scratch, `config-${configs++}`)
  fs.mkdirSync(dir)
  fs.writeFileSync(
    path.join(dir, 'eslint.config.mjs'),
    `export default ${JSON.stringify(blocks)}\n`,
  )
  const files = eslintRuleFiles(await loadEslintConfig(undefined, dir), id, indexed)
  return files === null ? null : [...files.exempted]
}

describe('eslintRuleFiles', () => {
  test('a block with no files does not cover a .mts file no files pattern lints', async () => {
    const indexed = ['src/a.ts', 'scripts/build.mts']
    expect(
      await coverage(
        [{ files: ['**/*.ts'] }, { rules: { 'no-debugger': 'error' } }],
        'no-debugger',
        indexed,
      ),
    ).toStrictEqual(['src/a.ts'])
  })

  test('ESLint default patterns lint .js, .mjs and .cjs files with no files block', async () => {
    const indexed = ['a.js', 'b.mjs', 'c.cjs', 'd.jsx', 'e.ts']
    expect(
      await coverage([{ rules: { 'no-debugger': 'error' } }], 'no-debugger', indexed),
    ).toStrictEqual(['a.js', 'b.mjs', 'c.cjs'])
  })

  test('a files pattern matching a whole directory does not make its files linted on its own', async () => {
    const indexed = ['scripts/build.mts', 'scripts/run.ts', 'scripts/tool.js']
    expect(
      await coverage(
        [{ files: ['**/*.ts'] }, { files: ['scripts/**'], rules: { 'local/scripts': 'error' } }],
        'local/scripts',
        indexed,
      ),
    ).toStrictEqual(['scripts/run.ts', 'scripts/tool.js'])
  })

  test('a file a block ignores is not linted by that block', async () => {
    const indexed = ['src/a.ts', 'src/b.ts']
    expect(
      await coverage(
        [{ files: ['**/*.ts'], ignores: ['src/b.ts'] }, { rules: { 'no-debugger': 'error' } }],
        'no-debugger',
        indexed,
      ),
    ).toStrictEqual(['src/a.ts'])
  })
  test('exempted holds the linted files its ignores and a later off take away', async () => {
    const indexed = ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/d.ts', 'docs/e.mts']
    expect(
      await exempted(
        [
          { files: ['**/*.ts'] },
          {
            files: ['**/*.ts', '**/*.mts'],
            ignores: ['src/b.ts', 'docs/**'],
            rules: { 'local/only': 'error' },
          },
          { files: ['src/c.ts'], rules: { 'local/only': 'off' } },
        ],
        'local/only',
        indexed,
      ),
    ).toStrictEqual(['src/b.ts', 'src/c.ts'])
  })

  test('a file one block exempts and another covers is not exempted', async () => {
    const indexed = ['src/a.ts', 'src/b.ts']
    expect(
      await exempted(
        [
          { files: ['**/*.ts'], ignores: ['src/b.ts'], rules: { 'local/only': 'error' } },
          { files: ['src/b.ts'], rules: { 'local/only': 'error' } },
        ],
        'local/only',
        indexed,
      ),
    ).toStrictEqual([])
  })
})
