import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, test } from 'vitest'
import { indexRepository, serialiseGraph, type Graph } from '../../src/graph/index-repo.js'
import { GraphQuery, readGraph } from '../../src/graph/pattern.js'

const workspace = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'workspace')
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-indexer-'))

afterAll(() => {
  fs.rmSync(scratch, { recursive: true, force: true })
})

const graph = indexRepository(workspace)

function edgesFrom(target: Graph, from: string) {
  return target.edges
    .filter((edge) => edge.from === from)
    .map(({ specifier, kind, names, resolution, to, package: pkg }) => ({
      specifier,
      kind,
      names,
      resolution,
      to,
      package: pkg,
    }))
}

describe('resolution', () => {
  test('relative, tsconfig paths, workspace exports, packages and unresolved', () => {
    expect(edgesFrom(graph, 'apps/web/src/main.ts')).toEqual([
      {
        specifier: '#lib/slug',
        kind: 'static',
        names: ['slug'],
        resolution: 'alias',
        to: 'apps/web/src/lib/slug.ts',
        package: '@demo/web',
      },
      {
        specifier: './missing.js',
        kind: 'static',
        names: ['gone'],
        resolution: 'unresolved',
        to: null,
        package: null,
      },
      {
        specifier: '@demo/kit',
        kind: 'static',
        names: ['format'],
        resolution: 'workspace',
        to: 'libs/kit/src/index.ts',
        package: '@demo/kit',
      },
      {
        specifier: '@demo/kit/browser-safe',
        kind: 'static',
        names: ['upper'],
        resolution: 'workspace',
        to: 'libs/kit/src/browser-safe.ts',
        package: '@demo/kit',
      },
      {
        specifier: 'utils/math',
        kind: 'static',
        names: ['clamp'],
        resolution: 'alias',
        to: 'apps/web/src/utils/math.ts',
        package: '@demo/web',
      },
      {
        specifier: 'zod',
        kind: 'static',
        names: ['z'],
        resolution: 'package',
        to: null,
        package: 'zod',
      },
      {
        specifier: '~/nowhere',
        kind: 'static',
        names: ['thing'],
        resolution: 'unresolved',
        to: null,
        package: null,
      },
    ])
  })

  test('a bare `*` path mapping resolves a specifier that names a file under it', () => {
    const edge = graph.edges.find((e) => e.specifier === 'utils/math')
    expect(edge?.resolution).toBe('alias')
  })

  test('a bare `*` path mapping that finds no file falls through to a package', () => {
    const edge = graph.edges.find((e) => e.specifier === 'zod')
    expect(edge?.resolution).toBe('package')
  })

  test('tsconfig paths inherited through a relative `extends`', () => {
    const repo = path.join(scratch, 'extends')
    fs.mkdirSync(path.join(repo, 'app/src/shared'), { recursive: true })
    fs.writeFileSync(
      path.join(repo, 'tsconfig.base.json'),
      JSON.stringify({ compilerOptions: { paths: { '@shared/*': ['./app/src/shared/*'] } } }),
    )
    fs.writeFileSync(
      path.join(repo, 'app/tsconfig.json'),
      JSON.stringify({ extends: '../tsconfig.base.json' }),
    )
    fs.writeFileSync(path.join(repo, 'app/src/shared/clock.ts'), 'export const now = 0\n')
    fs.writeFileSync(
      path.join(repo, 'app/src/entry.ts'),
      "import { now } from '@shared/clock'\nexport const at = now\n",
    )
    expect(edgesFrom(indexRepository(repo), 'app/src/entry.ts')).toEqual([
      {
        specifier: '@shared/clock',
        kind: 'static',
        names: ['now'],
        resolution: 'alias',
        to: 'app/src/shared/clock.ts',
        package: null,
      },
    ])
  })

  test('a wildcard workspace export maps dist back to src', () => {
    expect(edgesFrom(graph, 'apps/web/src/panel.tsx')).toEqual([
      {
        specifier: './styles.css',
        kind: 'static',
        names: [],
        resolution: 'local',
        to: 'apps/web/src/styles.css',
        package: '@demo/web',
      },
      {
        specifier: '@demo/kit/widgets/button',
        kind: 'static',
        names: ['Button'],
        resolution: 'workspace',
        to: 'libs/kit/src/widgets/button.ts',
        package: '@demo/kit',
      },
    ])
  })

  test('builtins, with and without the node: prefix', () => {
    expect(edgesFrom(graph, 'libs/kit/src/format.ts')).toEqual([
      {
        specifier: 'node:fs',
        kind: 'static',
        names: ['readFileSync'],
        resolution: 'builtin',
        to: null,
        package: 'fs',
      },
    ])
    expect(edgesFrom(graph, 'apps/web/src/legacy.cjs')).toEqual([
      {
        specifier: 'path',
        kind: 'require',
        names: ['*'],
        resolution: 'builtin',
        to: null,
        package: 'path',
      },
    ])
  })
})

describe('import kinds', () => {
  test('dynamic import, require, import-equals and re-exports are edges; type-only exports are not', () => {
    expect(edgesFrom(graph, 'apps/web/src/loaders.ts')).toEqual([
      {
        specifier: './lib/actions.js',
        kind: 'dynamic',
        names: ['*'],
        resolution: 'local',
        to: 'apps/web/src/lib/actions.ts',
        package: '@demo/web',
      },
      {
        specifier: './lib/slug.js',
        kind: 're-export',
        names: ['*'],
        resolution: 'local',
        to: 'apps/web/src/lib/slug.ts',
        package: '@demo/web',
      },
      {
        specifier: './utils/math.js',
        kind: 're-export',
        names: ['clamp'],
        resolution: 'local',
        to: 'apps/web/src/utils/math.ts',
        package: '@demo/web',
      },
      {
        specifier: 'fs',
        kind: 'import-equals',
        names: ['*'],
        resolution: 'builtin',
        to: null,
        package: 'fs',
      },
      {
        specifier: 'node:os',
        kind: 'require',
        names: ['*'],
        resolution: 'builtin',
        to: null,
        package: 'os',
      },
    ])
  })

  test('`import type` and an import of only inline type specifiers are erased', () => {
    const fromMain = graph.edges.filter((e) => e.from === 'apps/web/src/main.ts')
    expect(fromMain.filter((e) => e.specifier === '@demo/kit')).toHaveLength(1)
    expect(fromMain.filter((e) => e.specifier === '@demo/kit/browser-safe')).toHaveLength(1)
  })
})

describe('nodes', () => {
  test('carry package, directive and runtime exports', () => {
    const pick = (file: string) => graph.nodes.find((node) => node.path === file)
    expect(pick('apps/web/src/main.ts')).toEqual({
      path: 'apps/web/src/main.ts',
      package: '@demo/web',
      directive: 'client',
      exports: ['parts'],
    })
    expect(pick('apps/web/src/lib/actions.ts')?.directive).toBe('server')
    expect(pick('libs/kit/src/index.ts')?.exports).toEqual(['VERSION', 'format'])
    expect(pick('apps/web/src/legacy.cjs')?.exports).toEqual(['default', 'extra'])
    expect(pick('apps/web/src/loaders.ts')?.exports).toEqual(['clamp', 'later'])
  })

  test('skip dot directories, node_modules, dist and coverage', () => {
    const copy = path.join(scratch, 'skips')
    fs.cpSync(workspace, copy, { recursive: true })
    for (const dir of ['node_modules/hidden', 'dist', 'coverage', '.cache']) {
      fs.mkdirSync(path.join(copy, 'apps/web', dir), { recursive: true })
      fs.writeFileSync(path.join(copy, 'apps/web', dir, 'index.ts'), 'export const x = 1\n')
    }
    const paths = indexRepository(copy).nodes.map((node) => node.path)
    expect(paths).toEqual(graph.nodes.map((node) => node.path))
  })
})

describe('determinism', () => {
  test('indexing the same tree twice gives byte-identical output', () => {
    expect(serialiseGraph(indexRepository(workspace))).toBe(serialiseGraph(graph))
  })

  test('edges are sorted by importer, then specifier', () => {
    const keys = graph.edges.map((e) => `${e.from}\u0000${e.specifier}`)
    expect(keys).toEqual([...keys].sort())
  })

  test('a written graph reads back unchanged', () => {
    const file = path.join(scratch, 'graph.json')
    fs.writeFileSync(file, serialiseGraph(graph))
    expect(readGraph(file)).toEqual(graph)
  })

  test('a file that is not a graph is refused', () => {
    const file = path.join(scratch, 'not-a-graph.json')
    fs.writeFileSync(file, JSON.stringify({ version: 2, nodes: [], edges: [] }))
    expect(() => readGraph(file)).toThrow('Not a version 1 graph file')
  })
})

describe('GraphQuery', () => {
  test('looks up nodes and their outgoing edges', () => {
    const query = new GraphQuery(graph)
    expect(query.node('apps/web/src/safe.ts')?.directive).toBe('client')
    expect(query.node('apps/web/src/nope.ts')).toBeNull()
    expect(query.edgesFrom('apps/web/src/safe.ts').map((e) => e.specifier)).toEqual([
      './utils/math.js',
      '@demo/kit/browser-safe',
    ])
  })
})
