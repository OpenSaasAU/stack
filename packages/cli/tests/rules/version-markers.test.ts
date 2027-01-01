import { expect, test } from 'vitest'
import { markersToReview } from '../../src/rules/version-markers.js'

const FILE = 'docs/rules.md'

test('accepts text reviewed against the installed minor', () => {
  expect(markersToReview(FILE, 'One. Holds for stack 0.50.\nNo marker', '0.50')).toEqual([])
})

test('names the line, the rule and both versions when the stack has moved', () => {
  const text = [
    '| ADR | Rule |',
    '|---|---|',
    '| [0046](0046-a.md) | No row locks. Holds for stack 0.50. | uncovered |',
    '| [0047](0047-b.md) | Reviewed. Holds for stack 0.51. | uncovered |',
  ].join('\n')
  expect(markersToReview(FILE, text, '0.51')).toEqual([
    {
      where: 'docs/rules.md line 3',
      text: '0046 | No row locks.',
      version: '0.50',
    },
  ])
})

test('checks every marker on a line, and ignores the phrase when it is quoted', () => {
  const text =
    'A. Holds for stack 0.50. B. Holds for stack 0.49.\nEnd it with "Holds for stack" and so on'
  expect(markersToReview(FILE, text, '0.50').map(({ version }) => version)).toEqual(['0.49'])
})

test('refuses a marker that is not a major and minor version', () => {
  for (const marker of ['0.50.0', 'v0.50', 'versions']) {
    expect(() => markersToReview(FILE, `Rule. Holds for stack ${marker}.`, '0.50')).toThrow(
      /docs\/rules\.md line 1/,
    )
  }
})

test('refuses a file with no marker, so removing them all cannot pass', () => {
  expect(() => markersToReview(FILE, 'A rule', '0.50')).toThrow(/has no "Holds for stack"/)
})
