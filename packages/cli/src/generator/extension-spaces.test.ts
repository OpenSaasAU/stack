import { describe, it, expect, afterEach } from 'vitest'
import * as fs from 'fs'
import * as path from 'path'
import { execFileSync } from 'child_process'
import { fileURLToPath } from 'url'
import type { ContractData } from '@opensaas/stack-core'
import {
  seedExtensionContractSpaces,
  verifyExtensionSubpaths,
  ExtensionSubpathError,
  ExtensionDescriptorError,
  OrphanExtensionSpaceError,
} from './extension-spaces.js'

const SPACED_HASH = 'c'.repeat(64)
const SPACED_PACKAGES = ['20260601T0000_install', '20261029T1342_declare']

const testsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tests')

const scratchDirs: string[] = []

afterEach(() => {
  for (const dir of scratchDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

function scratchProject(): string {
  const dir = fs.mkdtempSync(path.join(testsDir, 'tmp-seed-'))
  scratchDirs.push(dir)
  return dir
}

function contract(extensions: ContractData['extensions'] = []): ContractData {
  return { models: [], namespaces: [], enums: [], extensions }
}

const pgvector = { name: 'pgvector', from: '@prisma/orm-extension-pgvector' }
const spaced = { name: 'spaced', from: '@fake/spaced' }

function spacedProject(): string {
  const cwd = scratchProject()
  const descriptor = {
    id: 'spaced',
    contractSpace: {
      contractJson: { formatVersion: 1, storage: { storageHash: SPACED_HASH } },
      headRef: { hash: SPACED_HASH, invariants: [] },
      migrations: SPACED_PACKAGES.map((dirName) => ({
        dirName,
        metadata: { from: null, to: SPACED_HASH, migrationHash: SPACED_HASH },
        ops: [],
      })),
    },
  }
  fakePack(
    cwd,
    '@fake/spaced',
    { exports: { './pack': './pack.mjs', './control': './control.mjs', './runtime': './rt.mjs' } },
    {
      'pack.mjs': 'export default {}\n',
      'control.mjs': `export default ${JSON.stringify(descriptor)}\n`,
      'rt.mjs': 'export default {}\n',
    },
  )
  return cwd
}

function fakePack(
  cwd: string,
  name: string,
  manifest: Record<string, unknown>,
  files: Record<string, string>,
): void {
  const packageDir = path.join(cwd, 'node_modules', ...name.split('/'))
  fs.mkdirSync(packageDir, { recursive: true })
  fs.writeFileSync(
    path.join(packageDir, 'package.json'),
    JSON.stringify({ name, version: '1.0.0', type: 'module', ...manifest }),
  )
  for (const [file, contents] of Object.entries(files)) {
    const target = path.join(packageDir, file)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, contents)
  }
}

function markerModule(marker: string, which: string): string {
  return (
    `import { writeFileSync } from 'node:fs'\n` +
    `writeFileSync(${JSON.stringify(marker)}, ${JSON.stringify(which)})\n` +
    `export default { id: "differential" }\n`
  )
}

function readSpaceFiles(cwd: string): string[] {
  const root = path.join(cwd, 'migrations')
  if (!fs.existsSync(root)) return []
  const files: string[] = []
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort()) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else files.push(path.relative(root, full))
    }
  }
  walk(root)
  return files.sort()
}

describe('seedExtensionContractSpaces', () => {
  it('does nothing and touches no disk when no pack is declared', async () => {
    const cwd = scratchProject()

    const result = await seedExtensionContractSpaces(cwd, contract())

    expect(result.seeded).toEqual([])
    expect(fs.existsSync(path.join(cwd, 'migrations'))).toBe(false)
  })

  it('materialises the pack, head ref and snapshot for a declared pack', async () => {
    const cwd = spacedProject()

    const result = await seedExtensionContractSpaces(cwd, contract([spaced]))

    expect(result.seeded).toEqual([
      {
        pack: 'spaced',
        spaceId: 'spaced',
        action: 'updated',
        migrationDirs: SPACED_PACKAGES,
      },
    ])
    expect(readSpaceFiles(cwd)).toEqual([
      path.join('snapshots', SPACED_HASH, 'contract.d.ts'),
      path.join('snapshots', SPACED_HASH, 'contract.json'),
      ...[...SPACED_PACKAGES]
        .sort()
        .flatMap((dir) => [
          path.join('spaced', dir, 'migration.json'),
          path.join('spaced', dir, 'ops.json'),
        ]),
      path.join('spaced', 'refs', 'head.json'),
    ])
  })

  it('pins the head ref at the installed pack version', async () => {
    const cwd = spacedProject()

    await seedExtensionContractSpaces(cwd, contract([spaced]))

    const head = JSON.parse(
      fs.readFileSync(path.join(cwd, 'migrations/spaced/refs/head.json'), 'utf-8'),
    )
    expect(head.hash).toBe(SPACED_HASH)
    expect(head.invariants).toEqual([])
  })

  it('is byte-identical on a second run and reports the space unchanged', async () => {
    const cwd = spacedProject()

    await seedExtensionContractSpaces(cwd, contract([spaced]))
    const before = readSpaceFiles(cwd).map((file) =>
      fs.readFileSync(path.join(cwd, 'migrations', file), 'utf-8'),
    )

    const second = await seedExtensionContractSpaces(cwd, contract([spaced]))

    expect(second.seeded[0].action).toBe('unchanged')
    expect(second.seeded[0].migrationDirs).toEqual([])
    const after = readSpaceFiles(cwd).map((file) =>
      fs.readFileSync(path.join(cwd, 'migrations', file), 'utf-8'),
    )
    expect(after).toEqual(before)
  })

  it('rewrites a stale head ref, so a pack version bump shows up as a diff', async () => {
    const cwd = spacedProject()
    await seedExtensionContractSpaces(cwd, contract([spaced]))

    const headPath = path.join(cwd, 'migrations/spaced/refs/head.json')
    const stale = {
      formatVersion: 1,
      hash: 'a'.repeat(64),
      invariants: ['spaced:install-v0'],
    }
    fs.writeFileSync(headPath, JSON.stringify(stale))

    const result = await seedExtensionContractSpaces(cwd, contract([spaced]))

    expect(result.seeded[0].action).toBe('updated')
    expect(JSON.parse(fs.readFileSync(headPath, 'utf-8')).hash).toBe(SPACED_HASH)
  })

  it('seeds nothing for pgvector, whose extension the app contract declares', async () => {
    const cwd = scratchProject()

    const result = await seedExtensionContractSpaces(cwd, contract([pgvector]))

    expect(result.seeded).toEqual([])
    expect(readSpaceFiles(cwd)).toEqual([])
  })

  it('refuses a pack that does not publish /control, naming both', async () => {
    const cwd = scratchProject()
    const packageDir = path.join(cwd, 'node_modules', '@fake', 'no-control')
    fs.mkdirSync(packageDir, { recursive: true })
    fs.writeFileSync(path.join(packageDir, 'pack.mjs'), 'export default {}\n')
    fs.writeFileSync(path.join(packageDir, 'runtime.mjs'), 'export default {}\n')
    fs.writeFileSync(
      path.join(packageDir, 'package.json'),
      JSON.stringify({
        name: '@fake/no-control',
        version: '1.0.0',
        type: 'module',
        exports: { './pack': './pack.mjs', './runtime': './runtime.mjs' },
      }),
    )

    const declaration = contract([{ name: 'broken', from: '@fake/no-control' }])

    await expect(seedExtensionContractSpaces(cwd, declaration)).rejects.toThrow(
      ExtensionSubpathError,
    )
    await expect(seedExtensionContractSpaces(cwd, declaration)).rejects.toThrow(
      /"broken".*"@fake\/no-control\/control"/s,
    )
    expect(fs.existsSync(path.join(cwd, 'migrations'))).toBe(false)
  })

  it('refuses a pack that does not publish /runtime, naming both', async () => {
    const cwd = scratchProject()
    fakePack(
      cwd,
      '@fake/no-runtime',
      { exports: { './pack': './pack.mjs', './control': './control.mjs' } },
      { 'pack.mjs': 'export default {}\n', 'control.mjs': 'export default { id: "x" }\n' },
    )

    await expect(
      seedExtensionContractSpaces(cwd, contract([{ name: 'stub', from: '@fake/no-runtime' }])),
    ).rejects.toThrow(/"stub".*"@fake\/no-runtime\/runtime"/s)
  })

  it('refuses a pack that is not installed at all', async () => {
    const cwd = scratchProject()

    await expect(
      seedExtensionContractSpaces(cwd, contract([{ name: 'ghost', from: '@fake/not-installed' }])),
    ).rejects.toThrow(ExtensionSubpathError)
  })

  it('accepts a pack that publishes its subpaths only under the import condition', async () => {
    const cwd = scratchProject()
    fakePack(
      cwd,
      '@fake/esm-only',
      {
        exports: {
          './pack': { import: './pack.mjs' },
          './control': { import: './control.mjs' },
          './runtime': { import: './runtime.mjs' },
        },
      },
      {
        'pack.mjs': 'export default {}\n',
        'control.mjs': 'export default { id: "esm-only" }\n',
        'runtime.mjs': 'export default {}\n',
      },
    )

    const result = await seedExtensionContractSpaces(
      cwd,
      contract([{ name: 'esmOnly', from: '@fake/esm-only' }]),
    )

    expect(result.seeded).toEqual([])
  })

  it('loads the import half of a dual-published pack', async () => {
    const cwd = scratchProject()
    fakePack(
      cwd,
      '@fake/dual',
      {
        exports: {
          './pack': { require: './pack.cjs', import: './pack.mjs' },
          './control': { require: './control.cjs', import: './control.mjs' },
          './runtime': { require: './runtime.cjs', import: './runtime.mjs' },
        },
      },
      {
        'pack.mjs': 'export default {}\n',
        'pack.cjs': 'throw new Error("the require half was loaded")\n',
        'control.mjs': 'export default { id: "dual" }\n',
        'control.cjs': 'throw new Error("the require half was loaded")\n',
        'runtime.mjs': 'export default {}\n',
        'runtime.cjs': 'throw new Error("the require half was loaded")\n',
      },
    )

    const result = await seedExtensionContractSpaces(
      cwd,
      contract([{ name: 'dual', from: '@fake/dual' }]),
    )

    expect(result.seeded).toEqual([])
  })

  it('refuses a /control that default-exports no descriptor, naming the pack', async () => {
    const cwd = scratchProject()
    fakePack(
      cwd,
      '@fake/named-only',
      {
        exports: { './pack': './pack.mjs', './control': './control.mjs', './runtime': './rt.mjs' },
      },
      {
        'pack.mjs': 'export default {}\n',
        'control.mjs': 'export const descriptor = { id: "named-only" }\n',
        'rt.mjs': 'export default {}\n',
      },
    )

    const declaration = contract([{ name: 'namedOnly', from: '@fake/named-only' }])

    await expect(seedExtensionContractSpaces(cwd, declaration)).rejects.toThrow(
      ExtensionDescriptorError,
    )
    await expect(seedExtensionContractSpaces(cwd, declaration)).rejects.toThrow(
      /"namedOnly".*"@fake\/named-only\/control"/s,
    )
  })

  it('refuses a /control whose default export carries no id, naming the pack', async () => {
    const cwd = scratchProject()
    fakePack(
      cwd,
      '@fake/no-id',
      {
        exports: { './pack': './pack.mjs', './control': './control.mjs', './runtime': './rt.mjs' },
      },
      {
        'pack.mjs': 'export default {}\n',
        'control.mjs': 'export default {}\n',
        'rt.mjs': 'export default {}\n',
      },
    )

    await expect(
      seedExtensionContractSpaces(cwd, contract([{ name: 'noId', from: '@fake/no-id' }])),
    ).rejects.toThrow(/"noId".*"@fake\/no-id\/control"/s)
  })

  it('refuses a pack with no exports map whose subpaths are directories', async () => {
    const cwd = scratchProject()
    const packageDir = path.join(cwd, 'node_modules', '@fake', 'legacy-dir')
    for (const subpath of ['pack', 'control', 'runtime']) {
      fs.mkdirSync(path.join(packageDir, subpath), { recursive: true })
      fs.writeFileSync(
        path.join(packageDir, subpath, 'index.mjs'),
        'export default { id: "legacy" }\n',
      )
    }
    fs.writeFileSync(
      path.join(packageDir, 'package.json'),
      JSON.stringify({ name: '@fake/legacy-dir', version: '1.0.0', type: 'module' }),
    )

    const declaration = contract([{ name: 'legacy', from: '@fake/legacy-dir' }])

    await expect(seedExtensionContractSpaces(cwd, declaration)).rejects.toThrow(
      ExtensionSubpathError,
    )
    await expect(seedExtensionContractSpaces(cwd, declaration)).rejects.toThrow(
      /"legacy".*"@fake\/legacy-dir\/pack"/s,
    )
  })
})

describe('detecting an orphaned extension space', () => {
  it('refuses and leaves the directory untouched when a seeded pack is dropped', async () => {
    const cwd = spacedProject()
    await seedExtensionContractSpaces(cwd, contract([spaced]))
    const before = readSpaceFiles(cwd)

    await expect(seedExtensionContractSpaces(cwd, contract())).rejects.toThrow(
      OrphanExtensionSpaceError,
    )
    await expect(seedExtensionContractSpaces(cwd, contract())).rejects.toThrow(
      /migrations[/\\]spaced.*remove the directory or re-add the extension/s,
    )
    expect(readSpaceFiles(cwd)).toEqual(before)
  })

  it('names every orphaned space, sorted, when more than one is left behind', async () => {
    const cwd = spacedProject()
    await seedExtensionContractSpaces(cwd, contract([spaced]))
    fs.cpSync(path.join(cwd, 'migrations/spaced'), path.join(cwd, 'migrations/other-orphan'), {
      recursive: true,
    })

    const error: unknown = await seedExtensionContractSpaces(cwd, contract()).catch((e) => e)

    expect(error).toBeInstanceOf(OrphanExtensionSpaceError)
    expect((error as OrphanExtensionSpaceError).spaceIds).toEqual(['other-orphan', 'spaced'])
  })

  it('flags only the dropped pack when another declared pack keeps its space', async () => {
    const cwd = spacedProject()
    await seedExtensionContractSpaces(cwd, contract([spaced]))
    fs.cpSync(path.join(cwd, 'migrations/spaced'), path.join(cwd, 'migrations/other-orphan'), {
      recursive: true,
    })

    const error: unknown = await seedExtensionContractSpaces(cwd, contract([spaced])).catch(
      (e) => e,
    )

    expect(error).toBeInstanceOf(OrphanExtensionSpaceError)
    expect((error as OrphanExtensionSpaceError).spaceIds).toEqual(['other-orphan'])
  })

  it('never treats a hand-authored migration directory as an orphaned pack space', async () => {
    const cwd = scratchProject()
    const legacyDir = path.join(cwd, 'migrations', 'legacy')
    fs.mkdirSync(legacyDir, { recursive: true })
    fs.writeFileSync(path.join(legacyDir, 'migration.json'), '{}')

    await expect(seedExtensionContractSpaces(cwd, contract())).resolves.toEqual({ seeded: [] })
    expect(fs.existsSync(legacyDir)).toBe(true)
  })
})

const PATTERN_PACK = '@fake/differential'

interface PatternCase {
  readonly label: string
  readonly exports: Record<string, string>
  readonly files: (marker: string) => Record<string, string>
}

const inert = 'export default {}\n'

const patternCases: readonly PatternCase[] = [
  {
    label: 'overlapping patterns with an equal prefix',
    exports: { './*': './a/*.mjs', './*l': './b/*l.mjs' },
    files: (marker) => ({
      'a/pack.mjs': inert,
      'a/runtime.mjs': inert,
      'a/control.mjs': markerModule(marker, 'a'),
      'b/control.mjs': markerModule(marker, 'b'),
    }),
  },
  {
    label: 'overlapping patterns with a longer prefix',
    exports: { './*': './a/*.mjs', './co*': './b/co*.mjs' },
    files: (marker) => ({
      'a/pack.mjs': inert,
      'a/runtime.mjs': inert,
      'a/control.mjs': markerModule(marker, 'a'),
      'b/control.mjs': markerModule(marker, 'b'),
    }),
  },
  {
    label: 'a pattern whose star would have to expand to nothing',
    exports: { './control*': './b/x*.mjs', './*': './a/*.mjs' },
    files: (marker) => ({
      'a/pack.mjs': inert,
      'a/runtime.mjs': inert,
      'a/control.mjs': markerModule(marker, 'a'),
      'b/x.mjs': markerModule(marker, 'b'),
    }),
  },
  {
    label: 'a shorter pattern whose fixed part before the star is longer',
    exports: { './cont*': './b/*.mjs', './c*trol': './a/*.mjs', './*': './a/*.mjs' },
    files: (marker) => ({
      'a/pack.mjs': inert,
      'a/runtime.mjs': inert,
      'a/on.mjs': markerModule(marker, 'a'),
      'b/rol.mjs': markerModule(marker, 'b'),
    }),
  },
  {
    label: 'a single catch-all pattern',
    exports: { './*': './a/*.mjs' },
    files: (marker) => ({
      'a/pack.mjs': inert,
      'a/runtime.mjs': inert,
      'a/control.mjs': markerModule(marker, 'a'),
    }),
  },
]

function patternProject(patternCase: PatternCase): { cwd: string; marker: string } {
  const cwd = scratchProject()
  const marker = path.join(cwd, 'marker.txt')
  fakePack(cwd, PATTERN_PACK, { exports: patternCase.exports }, patternCase.files(marker))
  return { cwd, marker }
}

function readMarker(marker: string): string | undefined {
  return fs.existsSync(marker) ? fs.readFileSync(marker, 'utf-8') : undefined
}

describe('resolving a subpath agrees with the loader', () => {
  for (const patternCase of patternCases) {
    it(patternCase.label, async () => {
      const resolver = patternProject(patternCase)
      await seedExtensionContractSpaces(
        resolver.cwd,
        contract([{ name: 'differential', from: PATTERN_PACK }]),
      )

      const loader = patternProject(patternCase)
      const probe = path.join(loader.cwd, 'probe.mjs')
      fs.writeFileSync(probe, `export { default } from '${PATTERN_PACK}/control'\n`)
      execFileSync(process.execPath, [probe])

      expect(readMarker(loader.marker)).toBeDefined()
      expect(readMarker(resolver.marker)).toBe(readMarker(loader.marker))
    })
  }
})

describe('verifyExtensionSubpaths', () => {
  it('accepts a well-formed pack without loading it or writing anything', () => {
    const cwd = scratchProject()
    const marker = path.join(cwd, 'marker.txt')
    fakePack(
      cwd,
      '@fake/verified',
      {
        exports: {
          './pack': './pack.mjs',
          './control': './control.mjs',
          './runtime': './runtime.mjs',
        },
      },
      { 'pack.mjs': inert, 'control.mjs': markerModule(marker, 'loaded'), 'runtime.mjs': inert },
    )

    verifyExtensionSubpaths(cwd, contract([{ name: 'verified', from: '@fake/verified' }]))

    expect(readMarker(marker)).toBeUndefined()
    expect(fs.existsSync(path.join(cwd, 'migrations'))).toBe(false)
  })

  it('refuses a pack missing a subpath, naming the pack and the subpath', () => {
    const cwd = scratchProject()
    fakePack(
      cwd,
      '@fake/unverifiable',
      { exports: { './pack': './pack.mjs', './control': './control.mjs' } },
      { 'pack.mjs': inert, 'control.mjs': 'export default { id: "x" }\n' },
    )

    const declaration = contract([
      { name: 'ok', from: '@prisma/orm-extension-pgvector' },
      { name: 'broken', from: '@fake/unverifiable' },
    ])

    expect(() => verifyExtensionSubpaths(cwd, declaration)).toThrow(ExtensionSubpathError)
    expect(() => verifyExtensionSubpaths(cwd, declaration)).toThrow(
      /"broken".*"@fake\/unverifiable\/runtime"/s,
    )
    expect(fs.existsSync(path.join(cwd, 'migrations'))).toBe(false)
  })
})
