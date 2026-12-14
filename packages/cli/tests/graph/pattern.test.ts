import { describe, expect, test } from 'vitest'
import type { Graph } from '../../src/graph/index-repo.js'
import {
  formatReports,
  runPatterns,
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
      },
    ])
    expect(text.split('\n').filter((line) => /^VIOLATION /.test(line))).toEqual([
      'VIOLATION [p] a.ts: reaches node:fs',
      'VIOLATION [p] c.ts: outside lib/',
    ])
    expect(text).toContain('VIOLATION [p] a.ts: reaches node:fs\n  -> b.ts\n  -> node:fs\n')
  })
})
