import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ESLint } from 'eslint'
import ts from 'typescript'
import { REQUIRED_ENV, writeEnvFile } from '../e2e/utils/required-env.ts'
import { assertDistFresh, writeBuildHash } from './lib/dist-freshness.mjs'

const root = path.resolve(fileURLToPath(import.meta.url), '../..')
const scratch = mkdtempSync(path.join(tmpdir(), 'repository-rules-'))
after(() => rmSync(scratch, { recursive: true, force: true }))

const fromCore = createRequire(path.join(root, 'packages/core/package.json'))
const fromVitest = createRequire(fromCore.resolve('vitest/package.json'))
const { loadConfigFromFile } = await import(pathToFileURL(fromVitest.resolve('vite')).href)

async function vitestConfigOf(packageDir) {
  const loaded = await loadConfigFromFile(
    { command: 'serve', mode: 'test' },
    path.join(root, packageDir, 'vitest.config.ts'),
    undefined,
    'silent',
  )
  return loaded.config.test
}

const packageDirs = globSync('packages/*/vitest.config.ts', { cwd: root }).map(path.dirname).sort()

test('coverage is gated file by file on core access, context and validation, and nowhere else', async () => {
  for (const packageDir of packageDirs) {
    const { coverage } = await vitestConfigOf(packageDir)
    if (packageDir !== path.join('packages', 'core')) {
      assert.equal(coverage?.thresholds, undefined, `${packageDir} gates coverage`)
      continue
    }
    const { thresholds } = coverage
    assert.deepEqual(Object.keys(thresholds), [
      'src/access/**',
      'src/context/**',
      'src/validation/**',
    ])
    for (const [glob, limits] of Object.entries(thresholds)) {
      assert.ok(
        globSync(`${glob}/*.ts`, { cwd: path.join(root, packageDir) }).length > 0,
        `${glob} matches no file, so it gates nothing`,
      )
      assert.equal(limits.perFile, true, `${glob} averages over its files`)
      for (const measure of ['statements', 'branches', 'functions', 'lines']) {
        assert.ok(limits[measure] >= 70, `${glob} ${measure} is ${limits[measure]}`)
      }
    }
  }
})

test('no package that compiles its tests into dist runs the copies', async () => {
  for (const packageDir of packageDirs) {
    const cwd = path.join(root, packageDir)
    const tsconfig = JSON.parse(readFileSync(path.join(cwd, 'tsconfig.json'), 'utf8'))
    const compilesTests =
      !tsconfig.exclude.some((pattern) => pattern.includes('.test.')) &&
      globSync('src/**/*.test.{ts,tsx}', { cwd }).length > 0
    if (!compilesTests) continue
    const { exclude = [] } = await vitestConfigOf(packageDir)
    assert.ok(exclude.includes('**/dist/**'), `${packageDir} runs its compiled tests too`)
  }
})

test('the e2e run stops before any server starts when a variable an app needs is missing', () => {
  const env = { ...process.env, ...Object.fromEntries(REQUIRED_ENV) }
  const [[missing]] = REQUIRED_ENV
  const list = (listEnv) =>
    spawnSync('pnpm', ['exec', 'playwright', 'test', '--list'], {
      cwd: root,
      encoding: 'utf8',
      env: listEnv,
    })

  assert.equal(list(env).status, 0)
  const refused = list({ ...env, [missing]: '' })
  assert.equal(refused.status, 1)
  assert.match(refused.stdout + refused.stderr, new RegExp(`missing.*${missing}`))
})

test('the e2e setup only adds what a contributor left out of the starter .env', () => {
  const dir = mkdtempSync(path.join(scratch, 'env-'))
  const envPath = path.join(dir, '.env')
  writeFileSync(envPath, 'BETTER_AUTH_SECRET=mine\nexport BETTER_AUTH_URL=http://mine')

  writeEnvFile(dir)

  assert.equal(
    readFileSync(envPath, 'utf8'),
    'BETTER_AUTH_SECRET=mine\nexport BETTER_AUTH_URL=http://mine\n' +
      'NEXT_PUBLIC_APP_URL="http://localhost:3000"\n',
  )
})

test('the e2e setup never writes a database URL', () => {
  const dir = mkdtempSync(path.join(scratch, 'env-'))
  writeEnvFile(dir)
  assert.doesNotMatch(readFileSync(path.join(dir, '.env'), 'utf8'), /DATABASE_URL/)
})

test('a build is stale when its source changes, not when git rewrites the file times', () => {
  const dir = mkdtempSync(path.join(scratch, 'package-'))
  mkdirSync(path.join(dir, 'src'))
  mkdirSync(path.join(dir, 'dist'))
  const source = path.join(dir, 'src', 'index.ts')
  writeFileSync(source, 'export const a = 1\n')
  writeBuildHash(dir)

  utimesSync(source, new Date(), new Date(Date.now() + 60_000))
  assert.doesNotThrow(() => assertDistFresh([dir]))

  writeFileSync(source, 'export const a = 2\n')
  utimesSync(source, new Date(0), new Date(0))
  assert.throws(() => assertDistFresh([dir]), /Stale build detected/)
})

test('ESLint skips the spikes and the fixtures that hold what the checks reject', async () => {
  const eslint = new ESLint({ cwd: root })
  for (const ignored of [
    'specs/prisma-8/spikes/any/index.ts',
    'scripts/client-server-graph/self-test/any.ts',
    'scripts/client-side-effect-imports/self-test/any.ts',
  ]) {
    assert.equal(await eslint.isPathIgnored(path.join(root, ignored)), true, ignored)
  }
  assert.equal(await eslint.isPathIgnored(path.join(root, 'packages/core/src/index.ts')), false)
})

test('ESLint accepts overload signatures and still refuses a redeclaration', async () => {
  const eslint = new ESLint({ cwd: root })
  const filePath = path.join(root, 'packages/core/src/probe.ts')
  const redeclarations = async (code) => {
    const [result] = await eslint.lintText(code, { filePath })
    return result.messages.filter((message) => message.ruleId?.includes('no-redeclare')).length
  }
  assert.equal(
    await redeclarations(
      'export function f(a: string): void\nexport function f(a: number): void\nexport function f(a: unknown): void {\n  console.log(a)\n}\n',
    ),
    0,
  )
  assert.equal(await redeclarations('export var a = 1\nexport var a = 2\n'), 1)
})

function membersOf(file, names) {
  const source = ts.createSourceFile(
    file,
    readFileSync(path.join(root, file), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  )
  const members = new Set()
  const collect = (node) => {
    if (
      (ts.isPropertySignature(node) || ts.isMethodSignature(node)) &&
      ts.isIdentifier(node.name)
    ) {
      members.add(node.name.text)
      return
    }
    if (
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeLiteralNode(node) ||
      ts.isIntersectionTypeNode(node)
    )
      ts.forEachChild(node, collect)
  }
  const visit = (node) => {
    if (ts.isInterfaceDeclaration(node) && names.includes(node.name.text)) collect(node)
    if (ts.isTypeAliasDeclaration(node) && names.includes(node.name.text)) collect(node.type)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return members
}

const UNDOCUMENTED_READS = ['cursor', 'distinct', 'distinctOn', 'include']

test('the list surface the documentation blocks compile against is the shipped one', () => {
  const shipped = membersOf('packages/core/src/types/secured-list.ts', ['ComposedRead', 'ListOps'])
  const mirrored = membersOf('scripts/doc-blocks/prelude.d.ts', ['Query', 'Writes'])
  assert.deepEqual([...mirrored, ...UNDOCUMENTED_READS].sort(), [...shipped].sort())
})

test('no published package depends on a GraphQL library', () => {
  const graphql = globSync('packages/*/package.json', { cwd: root }).flatMap((file) => {
    const manifest = JSON.parse(readFileSync(path.join(root, file), 'utf8'))
    return Object.keys({
      ...manifest.dependencies,
      ...manifest.peerDependencies,
      ...manifest.optionalDependencies,
    })
      .filter((name) => /graphql|gql/i.test(name))
      .map((name) => `${file}: ${name}`)
  })
  assert.deepEqual(graphql, [])
})

test('the rule history the CLI ships ends at the version being released', () => {
  const readJson = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'))
  const { version, files } = readJson('packages/cli/package.json')
  assert.ok(files.includes('rules'), 'the CLI does not publish its rules folder')
  assert.equal(
    readJson('packages/cli/rules/history.json').releases.at(-1),
    version,
    'run pnpm version-packages, not changeset version',
  )
  const workflow = readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8')
  assert.match(workflow, /^\s+version-script: pnpm version-packages$/m)
})

test('every check script is shown failing, by a test or by a self-test that CI runs', () => {
  const provenElsewhere = { 'check-patterns': 'scripts/adr-patterns.test.mjs' }
  const { scripts } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
  const workflow = readFileSync(path.join(root, '.github/workflows/test.yml'), 'utf8')
  const ciRuns = new Set(workflow.split('\n').map((line) => line.trim().replace(/^(- )?run: /, '')))
  const testedInCi = Object.entries(scripts)
    .filter(([script]) => ciRuns.has(`pnpm ${script}`))
    .map(([, command]) => command)
    .join(' ')
  const isProven = (name) =>
    testedInCi.includes(provenElsewhere[name] ?? `scripts/${name}.test.mjs`) ||
    ciRuns.has(`pnpm ${name.replace('check-', 'check:')} --self-test`)

  const unproven = globSync('scripts/check-*.mjs', { cwd: root })
    .filter((file) => !file.endsWith('.test.mjs'))
    .map((file) => path.basename(file, '.mjs'))
    .filter((name) => !isProven(name))

  assert.deepEqual(unproven, [])
})

test('the browser tests run as shards that together cover every spec, behind the two required checks', () => {
  const workflow = readFileSync(path.join(root, '.github/workflows/test.yml'), 'utf8')
  const jobNamed = (name) => workflow.split(`\n  ${name}:\n`)[1].split(/\n {2}\S/)[0]
  const shards = jobNamed('e2e-shards')
  const required = jobNamed('e2e')

  const numbers = JSON.parse(shards.match(/shard: (\[.+\])/)[1])
  const total = Number(shards.match(/--shard=\$\{\{ matrix\.shard \}\}\/(\d+)/)[1])
  assert.deepEqual(
    numbers,
    Array.from({ length: total }, (_, index) => index + 1),
  )

  assert.match(required, /name: e2e \(\$\{\{ matrix\.database \}\}\)/)
  assert.match(required, /database: \[dev-database, postgres\]/)
  assert.match(required, /\n {4}if: always\(\)/)
  assert.match(required, /if: needs\.e2e-shards\.result != 'success'\n {8}run: exit 1/)
})
