import { describe, expect, test } from 'vitest'
import { NEW_VIOLATIONS_MARKER, formatNewViolations, newViolations } from '../../src/graph/diff.js'
import type { PatternReport, Violation } from '../../src/graph/pattern.js'

function report(name: string, violations: Violation[]): PatternReport {
  return {
    name,
    description: `${name} description`,
    source: `${name}.ts`,
    exemplars: [],
    violations,
    guards: [],
  }
}

const sentry: Violation = {
  file: 'src/lib/trial.ts',
  chain: ['src/lib/trial.ts', '@sentry/nextjs'],
  reason: 'imports @sentry/nextjs',
}
const old: Violation = { file: 'src/old.ts', chain: ['src/old.ts'], reason: 'outside lib/' }

describe('newViolations', () => {
  test('keeps only what the head adds', () => {
    const base = [report('sentry', [old])]
    const head = [report('sentry', [old, sentry])]
    expect(newViolations(base, head)).toEqual([
      { name: 'sentry', description: 'sentry description', violations: [sentry] },
    ])
  })

  test('matches by file and reason, not by chain', () => {
    const rerouted = { ...old, chain: ['src/old.ts', 'src/middle.ts'] }
    expect(newViolations([report('p', [old])], [report('p', [rerouted])])).toEqual([])
  })

  test('counts a new reason on an old file as new', () => {
    const second = { ...old, reason: 'imports node:fs' }
    expect(newViolations([report('p', [old])], [report('p', [old, second])])).toEqual([
      { name: 'p', description: 'p description', violations: [second] },
    ])
  })

  test('does not match the same file and reason under another pattern', () => {
    expect(newViolations([report('a', [old])], [report('b', [old])])).toEqual([
      { name: 'b', description: 'b description', violations: [old] },
    ])
  })

  test('reports nothing when the head fixes a violation', () => {
    expect(newViolations([report('p', [old, sentry])], [report('p', [old])])).toEqual([])
  })
})

describe('formatNewViolations', () => {
  test('says so when there are none', () => {
    expect(formatNewViolations([])).toBe(
      `${NEW_VIOLATIONS_MARKER}\n### Pattern check\n\nThis change adds no pattern violations.\n`,
    )
  })

  test('lists each new violation with its chain under its pattern', () => {
    const text = formatNewViolations([
      { name: 'sentry', description: 'Only setup files import Sentry', violations: [sentry] },
    ])
    expect(text.split('\n')[0]).toBe(NEW_VIOLATIONS_MARKER)
    expect(text).toContain('### Pattern check: 1 new violation\n')
    expect(text).toContain(
      '#### `sentry`\n\nOnly setup files import Sentry\n\n- `src/lib/trial.ts`: imports @sentry/nextjs\n  - → `@sentry/nextjs`\n',
    )
  })

  test('counts violations across patterns', () => {
    const text = formatNewViolations([
      { name: 'a', description: '', violations: [old] },
      { name: 'b', description: '', violations: [sentry] },
    ])
    expect(text).toContain('### Pattern check: 2 new violations\n')
  })
})
