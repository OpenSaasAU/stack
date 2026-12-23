import { describe, expect, test } from 'vitest'
import type { Graph, GraphEdge } from '../../src/graph/index-repo.js'
import { buildPublishPayload } from '../../src/graph/publish.js'
import {
  edgeHitsGuard,
  formatReports,
  runPatterns,
  type Guard,
  type GraphQuery,
  type LoadedPattern,
  type PatternResult,
} from '../../src/graph/pattern.js'

function sampleGraph(): Graph {
  return {
    version: 1,
    nodes: [
      { path: 'a.ts', package: null, directive: 'client', exports: ['a'] },
      { path: 'b.ts', package: null, directive: null, exports: ['b'] },
    ],
    edges: [
      {
        from: 'a.ts',
        specifier: './b.js',
        kind: 'static',
        names: ['b'],
        resolution: 'local',
        to: 'b.ts',
        package: null,
        subpath: null,
        typeOnly: false,
      },
    ],
  }
}

function pattern(name: string, query: (graph: GraphQuery) => PatternResult): LoadedPattern {
  return { name, description: '', source: `${name}.ts`, query }
}

const everyNode = pattern('every-node', (graph) => ({
  exemplars: graph.nodes.flatMap((node) => [
    `${graph.node(node.path)?.path} exports ${node.exports.join()}`,
    ...graph.edgesFrom(node.path).map((edge) => `${edge.from} uses ${edge.names.join()}`),
  ]),
  violations: [],
}))

const untouched = ['a.ts exports a', 'a.ts uses b', 'b.ts exports b']

function tamperingPattern(tamper: (graph: GraphQuery) => void): LoadedPattern {
  return pattern('tamper', (graph) => {
    try {
      tamper(graph)
    } catch {}
    return { exemplars: [], violations: [] }
  })
}

describe('runPatterns', () => {
  const tamperings: [string, (graph: GraphQuery) => void][] = [
    ['pushes a node', (graph) => Reflect.apply(Array.prototype.push, graph.nodes, [{}])],
    ['empties the edges', (graph) => Reflect.set(graph.edges, 'length', 0)],
    ['renames a node', (graph) => Reflect.set(graph.nodes[0], 'path', 'renamed.ts')],
    ['drops an export', (graph) => Reflect.apply(Array.prototype.pop, graph.nodes[0].exports, [])],
    ['clears an edge name', (graph) => Reflect.set(graph.edges[0].names, 0, 'other')],
    [
      'drops an outgoing edge',
      (graph) => Reflect.apply(Array.prototype.pop, graph.edgesFrom('a.ts'), []),
    ],
    ['replaces a lookup', (graph) => Reflect.set(graph, 'node', () => null)],
  ]

  test.each(tamperings)('a pattern that %s changes nothing a later pattern sees', (_, tamper) => {
    const [, later] = runPatterns(sampleGraph(), [tamperingPattern(tamper), everyNode])
    expect(later.exemplars).toEqual(untouched)
  })

  test('leaves the caller graph writable and unchanged', () => {
    const graph = sampleGraph()
    runPatterns(graph, [
      tamperingPattern((g) => Reflect.apply(Array.prototype.push, g.nodes, [{}])),
    ])
    expect(graph).toEqual(sampleGraph())
    expect(Object.isFrozen(graph.nodes)).toBe(false)
  })
})

describe('formatReports', () => {
  test('starts every violation line at column 0', () => {
    const text = formatReports([
      {
        name: 'p',
        description: 'd',
        source: 'p.ts',
        exemplars: [],
        violations: [
          { file: 'a.ts', chain: ['a.ts', 'b.ts', 'node:fs'], reason: 'reaches node:fs' },
          { file: 'c.ts', chain: ['c.ts'], reason: 'outside lib/' },
        ],
        guards: [],
      },
    ])
    expect(text.split('\n').filter((line) => /^VIOLATION /.test(line))).toEqual([
      'VIOLATION [p] a.ts: reaches node:fs',
      'VIOLATION [p] c.ts: outside lib/',
    ])
    expect(text).toContain('VIOLATION [p] a.ts: reaches node:fs\n  -> b.ts\n  -> node:fs\n')
  })
})

function edge(overrides: Partial<GraphEdge>): GraphEdge {
  return {
    from: 'a.ts',
    specifier: '@sentry/nextjs',
    kind: 'static',
    names: ['captureException'],
    resolution: 'package',
    to: null,
    package: '@sentry/nextjs',
    subpath: null,
    typeOnly: false,
    ...overrides,
  }
}

describe('guards', () => {
  test('a report carries each guard once, sorted, and none when the query names none', () => {
    const guarded = pattern('guarded', () => ({
      exemplars: [],
      violations: [],
      guards: [
        { package: 'react', names: ['useActionState', 'useActionState'] },
        { under: 'src/components/server-form/' },
        { package: 'react', names: ['useActionState'] },
      ],
    }))
    const [report, plain] = runPatterns(sampleGraph(), [guarded, everyNode])
    expect(report.guards).toStrictEqual([
      { package: 'react', names: ['useActionState'] },
      { under: 'src/components/server-form/' },
    ])
    expect(plain.guards).toStrictEqual([])
  })

  const cases: [string, Guard, GraphEdge, boolean][] = [
    ['a package by name', { package: '@sentry/nextjs' }, edge({}), true],
    ['a different package', { package: '@sentry/node' }, edge({}), false],
    ['a package scope', { packageScope: '@sentry' }, edge({}), true],
    ['a scope prefix that is not the scope', { packageScope: '@sent' }, edge({}), false],
    ['a file', { file: 'b.ts' }, edge({ resolution: 'local', to: 'b.ts', package: null }), true],
    [
      'a directory',
      { under: 'src/form/' },
      edge({ resolution: 'local', to: 'src/form/Form.tsx', package: null }),
      true,
    ],
    ['a listed name', { package: '@sentry/nextjs', names: ['captureException'] }, edge({}), true],
    ['an unlisted name', { package: '@sentry/nextjs', names: ['withMonitor'] }, edge({}), false],
    [
      'a namespace import of a listed name',
      { package: '@sentry/nextjs', names: ['withMonitor'] },
      edge({ names: ['*'] }),
      true,
    ],
  ]

  test.each(cases)('edgeHitsGuard: %s', (_, guard, candidate, hits) => {
    expect(edgeHitsGuard(candidate, guard)).toBe(hits)
  })

  test('publish keeps a package edge only when it reaches a guard at runtime', () => {
    const graph = sampleGraph()
    const sentry = edge({})
    const zod = edge({ specifier: 'zod', package: 'zod', names: ['z'] })
    const builtin = edge({ specifier: 'node:fs', resolution: 'builtin', package: null })
    const sentryTypes = edge({ typeOnly: true })
    graph.edges.push(sentry, sentryTypes, zod, builtin)
    const reports = runPatterns(graph, [
      pattern('sentry', () => ({
        exemplars: [],
        violations: [],
        guards: [{ packageScope: '@sentry' }],
      })),
    ])
    const payload = buildPublishPayload('acme/widgets', 'c'.repeat(40), reports, graph)
    expect(payload.graph.edges).toStrictEqual([sampleGraph().edges[0], sentry])
    expect(payload.patterns[0].guards).toStrictEqual([{ packageScope: '@sentry' }])
  })
})
