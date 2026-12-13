import { existsSync, readFileSync, readdirSync } from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const src = path.resolve(here, '..')

interface Edge {
  typeOnly: boolean
  specifier: string
}

const EDGE = /(?:^|\n)\s*(?:import|export)(\s+type)?\s+(?:[^'";]*?\s+from\s+)?'([^']+)'/g

function edges(source: string): Edge[] {
  return [...source.matchAll(EDGE)].map((match) => ({
    typeOnly: match[1] !== undefined,
    specifier: match[2],
  }))
}

function graph(roots: readonly string[]): { files: Set<string>; orm: string[] } {
  const files = new Set<string>()
  const orm: string[] = []
  const stack = [...roots]
  while (stack.length > 0) {
    const file = stack.pop()
    if (file === undefined || files.has(file)) continue
    files.add(file)
    for (const { typeOnly, specifier } of edges(readFileSync(file, 'utf8'))) {
      if (typeOnly) continue
      if (!specifier.startsWith('.')) {
        if (specifier.startsWith('@prisma/')) orm.push(`${path.relative(src, file)} → ${specifier}`)
        continue
      }
      const resolved = path.resolve(path.dirname(file), specifier.replace(/\.js$/, '.ts'))
      expect(existsSync(resolved), `${file} imports ${specifier}, which resolves nowhere`).toBe(
        true,
      )
      stack.push(resolved)
    }
  }
  return { files, orm }
}

function sources(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .map((name) => path.join(dir, name))
}

describe('the pure boundary', () => {
  const roots = [
    ...sources(here),
    path.join(src, 'secured', 'vocabulary.ts'),
    path.join(src, 'secured', 'operators.ts'),
    path.join(src, 'secured', 'vector.ts'),
    path.join(src, 'secured', 'include.ts'),
    path.join(src, 'secured', 'select.ts'),
    path.join(src, 'secured', 'aggregate.ts'),
  ]

  it('imports nothing from the ORM, anywhere in its real import graph', () => {
    const { files, orm } = graph(roots)
    expect(orm).toEqual([])
    expect(files.size).toBeGreaterThan(roots.length)
  })

  it('the walk detects an ORM import: the contract builder carries one', () => {
    expect(graph([path.join(src, 'contract', 'prisma.ts')]).orm.length).toBeGreaterThan(0)
  })

  it('names the count-filter symbols nowhere: they are deletions (ADR-0055)', () => {
    const source = sources(here)
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n')
    for (const symbol of [
      'RELATIONSHIP_COUNT_FILTER_KEY',
      'RelationshipCountFilterMarker',
      'resolveRelationshipCountFilters',
      'resolveRelationshipLabelFilters',
    ]) {
      expect(source).not.toContain(symbol)
    }
  })
})
