import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, test } from 'vitest'
import {
  indexRepository,
  serialiseGraph,
  type Graph,
  type GraphEdge,
} from '../../src/graph/index-repo.js'
import type { ImportKind } from '../../src/graph/parse.js'
import { GraphQuery, readGraph } from '../../src/graph/pattern.js'

const workspace = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'workspace')
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-indexer-'))

afterAll(() => {
  fs.rmSync(scratch, { recursive: true, force: true })
})

const graph = indexRepository(workspace)

function edgesFrom(target: Graph, from: string) {
  return target.edges
    .filter((edge) => edge.from === from && !edge.typeOnly)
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
  test('dynamic import, require, import-equals and re-exports are runtime edges', () => {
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

  const statements: [string, [ImportKind, string[], boolean][]][] = [
    ["import type { A } from './x.js'", [['static', ['A'], true]]],
    ["import type { A as B } from './x.js'", [['static', ['A'], true]]],
    ["import { type A } from './x.js'", [['static', ['A'], true]]],
    [
      "import { a, type B } from './x.js'",
      [
        ['static', ['a'], false],
        ['static', ['B'], true],
      ],
    ],
    [
      "import d, { type B } from './x.js'",
      [
        ['static', ['default'], false],
        ['static', ['B'], true],
      ],
    ],
    ["import type D from './x.js'", [['static', ['default'], true]]],
    ["import type * as ns from './x.js'\nexport type T = ns.A", [['static', ['*'], true]]],
    ["export type { A } from './x.js'", [['re-export', ['A'], true]]],
    ["export { type A } from './x.js'", [['re-export', ['A'], true]]],
    [
      "export { a, type B } from './x.js'",
      [
        ['re-export', ['a'], false],
        ['re-export', ['B'], true],
      ],
    ],
    ["export type * from './x.js'", [['re-export', ['*'], true]]],
    ["export type * as ns from './x.js'", [['re-export', ['*'], true]]],
    ["import type x = require('./x.js')", [['import-equals', ['*'], true]]],
    ["import './x.js'", [['static', [], false]]],
    ["import {} from './x.js'", [['static', [], false]]],
    ["export * from './x.js'", [['re-export', ['*'], false]]],
    ["import x = require('./x.js')", [['import-equals', ['*'], false]]],
  ]

  test.each(statements)('%s', (statement, expected) => {
    const repo = fs.mkdtempSync(path.join(scratch, 'statement-'))
    fs.writeFileSync(path.join(repo, 'x.ts'), 'export const a = 1\nexport type A = 1\n')
    fs.writeFileSync(path.join(repo, 'importer.ts'), `${statement}\n`)
    const { edges } = indexRepository(repo)
    expect(edges.map(({ kind, names, typeOnly }) => [kind, names, typeOnly])).toEqual(expected)
    expect(edges.every((edge) => edge.to === 'x.ts')).toBe(true)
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

  test('skip node_modules, dist, coverage, .git, tool caches and nested checkouts', () => {
    const copy = path.join(scratch, 'skips')
    fs.cpSync(workspace, copy, { recursive: true })
    const skipped = [
      'node_modules/hidden',
      'dist',
      'coverage',
      '.next/server',
      '.turbo',
      '.vercel/output',
      '.cache',
      '.opensaas',
      '.claude/worktrees/feature',
    ]
    for (const dir of skipped) {
      fs.mkdirSync(path.join(copy, 'apps/web', dir), { recursive: true })
      fs.writeFileSync(path.join(copy, 'apps/web', dir, 'index.ts'), 'export const x = 1\n')
    }
    fs.writeFileSync(path.join(copy, 'apps/web/.claude/worktrees/feature/.git'), 'gitdir: x\n')
    fs.mkdirSync(path.join(copy, '.git/hooks'), { recursive: true })
    fs.writeFileSync(path.join(copy, '.git/hooks/pre-commit.js'), 'export const x = 1\n')
    const paths = indexRepository(copy).nodes.map((node) => node.path)
    expect(paths).toEqual(graph.nodes.map((node) => node.path))
  })

  test('index every other dot directory, such as a route under app/.well-known/', () => {
    const copy = path.join(scratch, 'dot-directories')
    fs.cpSync(workspace, copy, { recursive: true })
    const route = 'apps/web/src/app/.well-known/openid-configuration/route.ts'
    fs.mkdirSync(path.join(copy, path.dirname(route)), { recursive: true })
    fs.writeFileSync(
      path.join(copy, route),
      "import { format } from '@demo/kit'\nexport const GET = () => format(1)\n",
    )
    const indexed = indexRepository(copy)
    expect(indexed.nodes.find((node) => node.path === route)).toEqual({
      path: route,
      package: '@demo/web',
      directive: null,
      exports: ['GET'],
    })
    expect(edgesFrom(indexed, route)).toEqual([
      {
        specifier: '@demo/kit',
        kind: 'static',
        names: ['format'],
        resolution: 'workspace',
        to: 'libs/kit/src/index.ts',
        package: '@demo/kit',
      },
    ])
  })
})

describe('package edges', () => {
  test('keep the package name and the subpath the specifier reaches into', () => {
    const copy = path.join(scratch, 'subpaths')
    fs.cpSync(workspace, copy, { recursive: true })
    const file = 'apps/web/src/workflow.ts'
    fs.writeFileSync(
      path.join(copy, file),
      [
        "import { start } from 'workflow/api'",
        "import { z } from 'zod'",
        "import { flag } from '@vercel/flags/next'",
        "import { Pool } from '@neondatabase/serverless'",
        'export const run = () => [start, z, flag, Pool]',
        '',
      ].join('\n'),
    )
    const packages = indexRepository(copy)
      .edges.filter((edge) => edge.from === file)
      .map((edge) => [edge.resolution, edge.package, edge.subpath])
    expect(packages).toEqual([
      ['package', '@neondatabase/serverless', null],
      ['package', '@vercel/flags', 'next'],
      ['package', 'workflow', 'api'],
      ['package', 'zod', null],
    ])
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

  test('a runtime edge comes before a type-only edge to the same specifier, whichever is written first', () => {
    const repo = fs.mkdtempSync(path.join(scratch, 'order-'))
    fs.writeFileSync(path.join(repo, 'x.ts'), 'export const a = 1\nexport type A = 1\n')
    const typeImport = "import type { A } from './x.js'"
    const runtimeImport = "import { a } from './x.js'"
    fs.writeFileSync(path.join(repo, 'first.ts'), `${typeImport}\n${runtimeImport}\n`)
    fs.writeFileSync(path.join(repo, 'second.ts'), `${runtimeImport}\n${typeImport}\n`)
    expect(indexRepository(repo).edges.map((e) => [e.from, e.typeOnly])).toEqual([
      ['first.ts', false],
      ['first.ts', true],
      ['second.ts', false],
      ['second.ts', true],
    ])
  })

  test('a written graph reads back unchanged', () => {
    const file = path.join(scratch, 'graph.json')
    fs.writeFileSync(file, serialiseGraph(graph))
    expect(readGraph(file)).toEqual(graph)
  })

  test('a graph written before edges carried a subpath reads back with subpath null', () => {
    const file = path.join(scratch, 'graph-without-subpath.json')
    const older = {
      ...graph,
      edges: graph.edges.map(({ subpath: _subpath, ...edge }) => edge),
    }
    fs.writeFileSync(file, JSON.stringify(older))
    expect(readGraph(file).edges.every((edge) => edge.subpath === null)).toBe(true)
  })

  test('a graph written before edges carried typeOnly reads back with typeOnly false', () => {
    const file = path.join(scratch, 'graph-without-type-only.json')
    const older = {
      ...graph,
      edges: graph.edges.map(({ typeOnly: _typeOnly, ...edge }) => edge),
    }
    fs.writeFileSync(file, JSON.stringify(older))
    expect(readGraph(file).edges.every((edge) => edge.typeOnly === false)).toBe(true)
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
  test('edges and edgesFrom leave out type-only edges; allEdges and allEdgesFrom return them', () => {
    const query = new GraphQuery(graph)
    const main = 'apps/web/src/main.ts'
    const kit = (edges: readonly GraphEdge[]) =>
      edges
        .filter((edge) => edge.from === main && edge.specifier === '@demo/kit')
        .map((edge) => edge.typeOnly)
    expect(kit(query.edges)).toEqual([false])
    expect(kit(query.edgesFrom(main))).toEqual([false])
    expect(kit(query.allEdges)).toEqual([false, true])
    expect(kit(query.allEdgesFrom(main))).toEqual([false, true])
    expect(query.allEdges).toHaveLength(graph.edges.length)
  })
})
