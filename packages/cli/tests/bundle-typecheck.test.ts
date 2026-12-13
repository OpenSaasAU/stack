import { spawnSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createJiti } from 'jiti'
import { deriveContract, deriveGeneratedTables } from '@opensaas/stack-core/contract'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { resolveOutputPaths } from '../src/generator/output-paths.js'
import { writeContext } from '../src/generator/context.js'
import { writeContractModule } from '../src/generator/contract-module.js'
import { writeLists } from '../src/generator/lists.js'
import { writePluginTypes } from '../src/generator/plugin-types.js'
import { writeProcedures } from '../src/generator/procedures.js'
import { writePrismaConfig } from '../src/generator/prisma-config.js'
import { writeTables } from '../src/generator/tables.js'
import { writeTypes } from '../src/generator/types.js'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const fixtureRoot = path.join(packageRoot, 'tests', 'fixtures', 'contract-project')
const tscBinary = path.join(packageRoot, 'node_modules', '.bin', 'tsc')
const scratchRoot = fs.mkdtempSync(path.join(packageRoot, 'tests', 'tmp-bundle-'))

afterAll(() => {
  fs.rmSync(scratchRoot, { recursive: true, force: true })
})

const TSCONFIG = {
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    lib: ['ES2022'],
    moduleResolution: 'bundler',
    strict: true,
    esModuleInterop: true,
    forceConsistentCasingInFileNames: true,
    resolveJsonModule: true,
    noImplicitAny: true,
    skipLibCheck: true,
    noEmit: true,
    allowImportingTsExtensions: true,
    erasableSyntaxOnly: true,
    verbatimModuleSyntax: true,
    types: ['node'],
  },
  include: ['opensaas.config.ts', 'prisma.config.ts', '.opensaas/**/*.ts', 'prisma/**/*.ts'],
}

describe('the generated bundle type-checks', () => {
  let projectDir: string

  beforeAll(async () => {
    projectDir = path.join(scratchRoot, 'contract-project')
    fs.mkdirSync(path.join(projectDir, 'prisma'), { recursive: true })

    fs.copyFileSync(
      path.join(fixtureRoot, 'opensaas.config.ts'),
      path.join(projectDir, 'opensaas.config.ts'),
    )
    for (const artifact of ['contract.json', 'contract.d.ts']) {
      fs.copyFileSync(
        path.join(fixtureRoot, 'prisma', artifact),
        path.join(projectDir, 'prisma', artifact),
      )
    }

    const jiti = createJiti(projectDir, { interopDefault: true })
    const module = await jiti.import<{ default: OpenSaasConfig | Promise<OpenSaasConfig> }>(
      path.join(projectDir, 'opensaas.config.ts'),
    )
    const config = await Promise.resolve(module.default)
    const contractData = deriveContract(config)

    const { paths, crossReferences } = resolveOutputPaths(projectDir, config.output)
    writeContractModule(contractData, paths.contractModule)
    writePrismaConfig(contractData, paths.prismaConfig, {
      contractModule: crossReferences.prismaConfigContract,
      outputDir: crossReferences.prismaConfigOutput,
    })
    const generatedTables = deriveGeneratedTables(config, contractData)
    writeTypes(config, paths.types, generatedTables.dependencies)
    writeLists(config, paths.lists, generatedTables.dependencies)
    writeContext(config, contractData, paths.context, {
      configImport: crossReferences.configImport,
      contractJsonImport: crossReferences.contractJsonImport,
    })
    writePluginTypes(config, paths.pluginTypes)
    writeTables(generatedTables, paths.tables)
    writeProcedures(paths.procedures)
  }, 120_000)

  test('writes every file generate writes', () => {
    expect(fs.readdirSync(path.join(projectDir, '.opensaas')).sort()).toEqual([
      'context.ts',
      'lists.ts',
      'plugin-types.ts',
      'procedures.ts',
      'tables.ts',
      'types.ts',
    ])
    expect(fs.existsSync(path.join(projectDir, 'prisma.config.ts'))).toBe(true)
    expect(fs.existsSync(path.join(projectDir, 'prisma', 'contract.ts'))).toBe(true)
  })

  test('the tsconfig include covers all seven', () => {
    fs.writeFileSync(
      path.join(projectDir, 'tsconfig.json'),
      JSON.stringify(TSCONFIG, null, 2),
      'utf-8',
    )

    const result = spawnSync(tscBinary, ['--project', projectDir, '--listFiles'], {
      cwd: projectDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const listed = `${result.stdout ?? ''}`.split('\n')

    for (const generated of [
      path.join(projectDir, 'prisma.config.ts'),
      path.join(projectDir, 'prisma', 'contract.ts'),
      path.join(projectDir, '.opensaas', 'types.ts'),
      path.join(projectDir, '.opensaas', 'lists.ts'),
      path.join(projectDir, '.opensaas', 'context.ts'),
      path.join(projectDir, '.opensaas', 'plugin-types.ts'),
      path.join(projectDir, '.opensaas', 'procedures.ts'),
    ]) {
      expect(listed, generated).toContain(generated)
    }
  }, 180_000)

  test('the remainder carries the third-party field faces the tsc pass has to resolve', () => {
    const types = fs.readFileSync(path.join(projectDir, '.opensaas', 'types.ts'), 'utf-8')
    for (const face of [
      "import('@opensaas/stack-storage').ImageMetadata",
      "import('@opensaas/stack-storage').FileMetadata",
      "import('@opensaas/stack-tiptap').JSONContent",
      "File | import('@opensaas/stack-storage').ImageMetadata",
    ]) {
      expect(types, face).toContain(face)
    }
  })

  test('references no Prisma client tree the pipeline never writes', () => {
    for (const file of ['types.ts', 'lists.ts', 'context.ts']) {
      const source = fs.readFileSync(path.join(projectDir, '.opensaas', file), 'utf-8')
      expect(source).not.toContain('prisma-client')
    }
  })

  test('tsc --noEmit reports nothing for the bundle', () => {
    fs.writeFileSync(
      path.join(projectDir, 'tsconfig.json'),
      JSON.stringify(TSCONFIG, null, 2),
      'utf-8',
    )

    const result = spawnSync(tscBinary, ['--project', projectDir], {
      cwd: projectDir,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    expect(`${result.stdout ?? ''}${result.stderr ?? ''}`.trim()).toBe('')
    expect(result.status).toBe(0)
  }, 180_000)

  describe.each([
    ['an enum', 'export enum Sentinel {\n  A,\n}\n', /TS1294/],
    ['a runtime namespace', 'export namespace Sentinel {\n  export const a = 1\n}\n', /TS1294/],
    [
      'a parameter property',
      'export class Sentinel {\n  constructor(public readonly a: string) {}\n}\n',
      /TS1294/,
    ],
    [
      'a non-type re-export of a type',
      "import { Post } from './types.ts'\nexport { Post }\n",
      /TS1484/,
    ],
  ])('%s in generator output', (_label, construct, diagnostic) => {
    test('fails the same check', () => {
      const injectedDir = fs.mkdtempSync(path.join(scratchRoot, 'injected-'))
      fs.cpSync(projectDir, injectedDir, { recursive: true })
      fs.writeFileSync(path.join(injectedDir, '.opensaas', 'sentinel.ts'), construct, 'utf-8')
      fs.writeFileSync(
        path.join(injectedDir, 'tsconfig.json'),
        JSON.stringify(TSCONFIG, null, 2),
        'utf-8',
      )

      const result = spawnSync(tscBinary, ['--project', injectedDir], {
        cwd: injectedDir,
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
      })

      const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
      expect(output, output).toMatch(/sentinel\.ts/)
      expect(output, output).toMatch(diagnostic)
      expect(result.status, output).not.toBe(0)
    }, 180_000)
  })
})
