import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import {
  countTotals,
  parseRuleCoverage,
  readRulesFile,
  renderRulesFile,
  rewriteTotals,
  sameTotals,
} from '../../src/graph/index.js'

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-rules-table-'))

afterAll(() => {
  fs.rmSync(scratch, { recursive: true, force: true })
})

const TOTALS = `## Totals by class

| Class     | Rules |
| --------- | ----- |
| pattern   | 0     |
| lint-test | 0     |
| uncovered | 0     |
| not code  | 0     |
| **total** | 0     |
`

function table(rows: string[], totals = TOTALS): string {
  return `# Rule coverage

Intro text.

${totals}
## Every rule and its check

| ADR | Rule | Class | Checked by |
|---|---|---|---|
${rows.join('\n')}

Trailing text.
`
}

function parse(rows: string[]) {
  return parseRuleCoverage(table(rows), 'rule-coverage.md')
}

describe('parseRuleCoverage', () => {
  test('one test path is a file check, and the ADR link becomes ADR-NNNN', () => {
    const { entries } = parse([
      '| [0028](0028-a-hook.md) | One rule | lint-test | `packages/core/src/a.test.ts` |',
    ])
    expect(entries).toEqual([
      {
        adr: 'ADR-0028',
        rule: 'One rule',
        class: 'lint-test',
        checks: [{ file: 'packages/core/src/a.test.ts' }],
      },
    ])
  })

  test('a retired ADR links to its last text by URL and still becomes ADR-NNNN', () => {
    const { entries } = parse([
      '| [0009](https://github.com/acme/app/blob/abc123/docs/adr/0009-x.md) | Rule. Why: a reason | lint-test | `a.test.ts` |',
    ])
    expect(entries).toEqual([
      {
        adr: 'ADR-0009',
        rule: 'Rule. Why: a reason',
        class: 'lint-test',
        checks: [{ file: 'a.test.ts' }],
      },
    ])
  })

  test('a URL to another ADR number is refused', () => {
    expect(() =>
      parse(['| [0009](https://github.com/acme/app/blob/a/0010-x.md) | Rule | not code | |']),
    ).toThrow(/must be a link/)
  })

  test('several comma-separated paths, a script among them, are one file check each', () => {
    const { entries } = parse([
      '| [0001](0001-x.md) | Rule | lint-test | `a/b.test.ts`, `scripts/check-thing.mjs` |',
    ])
    expect(entries[0].checks).toEqual([
      { file: 'a/b.test.ts' },
      { file: 'scripts/check-thing.mjs' },
    ])
  })

  test('ESLint `<id>` is an eslint check', () => {
    const { entries } = parse([
      '| [0088](0088-x.md) | No comments | lint-test | ESLint `local/no-comments` |',
    ])
    expect(entries[0].checks).toEqual([{ eslint: 'local/no-comments' }])
  })

  test('ESLint allow-list `<id>` is an exempted eslint check, with its except globs', () => {
    const { entries } = parse([
      '| [0002](0002-x.md) | Only these | lint-test | ESLint allow-list `no-restricted-imports` |',
      '| [0003](0003-x.md) | Only those | lint-test | ESLint allow-list `local/x` except `a/**` and `b/*.ts`, `c.test.ts` |',
    ])
    expect(entries[0].checks).toEqual([{ eslint: 'no-restricted-imports', appliesTo: 'exempted' }])
    expect(entries[1].checks).toEqual([
      { eslint: 'local/x', appliesTo: 'exempted', exceptFiles: ['a/**', 'b/*.ts'] },
      { file: 'c.test.ts' },
    ])
  })

  test('a pattern row has no checks and returns the pattern it names', () => {
    const { entries, patterns } = parse([
      '| [0004](0004-x.md) | Client graph | pattern | `client-server` |',
    ])
    expect(entries[0]).toEqual({
      adr: 'ADR-0004',
      rule: 'Client graph',
      class: 'pattern',
      checks: [],
    })
    expect(patterns).toEqual([
      { adr: 'ADR-0004', line: expect.any(Number), pattern: 'client-server' },
    ])
  })

  test('uncovered and not code rows have no checks, whatever their cell says', () => {
    const { entries } = parse([
      '| [0005](0005-x.md) | Untested | uncovered | needs a race test |',
      '| [0006](0006-x.md) | Process | not code | |',
    ])
    expect(entries.map((entry) => [entry.class, entry.checks])).toEqual([
      ['uncovered', []],
      ['not code', []],
    ])
  })

  test('an escaped pipe stays in the rule text', () => {
    const { entries } = parse(['| [0007](0007-x.md) | a \\| b | not code | |'])
    expect(entries[0].rule).toBe('a | b')
  })

  test('the totals are read as written', () => {
    expect(parse([]).totals).toEqual([
      { class: 'pattern', rules: 0 },
      { class: 'lint-test', rules: 0 },
      { class: 'uncovered', rules: 0 },
      { class: 'not code', rules: 0 },
      { class: '**total**', rules: 0 },
    ])
  })

  test('a rule with no ADR links to the document that owns its area, and is named by that path', () => {
    const { entries } = parse([
      '| [packages/core/CLAUDE.md](../../packages/core/CLAUDE.md) | One rule. Why: a reason | uncovered | No check found |',
      '| [docs/topics/billing.md](../topics/billing.md) | Another rule | not code | |',
    ])
    expect(entries.map((entry) => entry.adr)).toEqual([
      'packages/core/CLAUDE.md',
      'docs/topics/billing.md',
    ])
  })

  test.each([
    ['another file', '[docs/topics/billing.md](../topics/refunds.md)'],
    [
      'a file whose name only ends the same way',
      '[docs/topics/rebilling.md](../topics/billing.md)',
    ],
    ['an ADR by its path', '[docs/adr/0009-x.md](0009-x.md)'],
    ['a title instead of a path', '[Billing](../topics/billing.md)'],
  ])('a document link whose text names %s is refused', (_case, cell) => {
    expect(() => parse([`| ${cell} | Rule | not code | |`])).toThrow(/the ADR cell/)
  })

  describe('a malformed row is refused naming the file and its line', () => {
    const LINE = 'rule-coverage.md: line 19'
    test.each([
      ['a missing cell', '| [0001](0001-x.md) | Rule | lint-test |', 'must have 4 cells'],
      ['an unknown class', '| [0001](0001-x.md) | Rule | lint | `a.test.ts` |', 'the class "lint"'],
      ['a bare ADR number', '| 0001 | Rule | not code | |', 'the ADR cell "0001"'],
      ['a link to another ADR', '| [0001](0002-x.md) | Rule | not code | |', 'the ADR cell'],
      ['an empty rule', '| [0001](0001-x.md) | | not code | |', 'the rule is empty'],
      [
        'a lint-test row with no check',
        '| [0001](0001-x.md) | Rule | lint-test | |',
        'at least one check',
      ],
      [
        'a check in free text',
        '| [0001](0001-x.md) | Rule | lint-test | the e2e suite |',
        'cannot read the check "the e2e suite"',
      ],
      [
        'checks without a comma',
        '| [0001](0001-x.md) | Rule | lint-test | `a.ts` `b.ts` |',
        'expected ", " between checks',
      ],
      [
        'a pattern row with two names',
        '| [0001](0001-x.md) | Rule | pattern | `a`, `b` |',
        'exactly one pattern',
      ],
      [
        'an absolute path',
        '| [0001](0001-x.md) | Rule | lint-test | `/abs.test.ts` |',
        'repository-relative',
      ],
    ])('%s', (_name, row, message) => {
      expect(() => parse([row])).toThrow(message)
      expect(() => parse([row])).toThrow(LINE)
    })
  })

  test('a file with no rules table is refused', () => {
    expect(() => parseRuleCoverage(TOTALS, 'x.md')).toThrow(
      'x.md: no "## Every rule and its check" section',
    )
  })

  test('a rules table with the wrong header is refused', () => {
    const markdown = table([]).replace('| Checked by |', '| Check |')
    expect(() => parseRuleCoverage(markdown, 'x.md')).toThrow('must start with the table header')
  })
})

const ROWS = [
  '| [0001](0001-x.md) | A | lint-test | `a.test.ts` |',
  '| [0002](0002-x.md) | B | lint-test | ESLint `local/b` |',
  '| [0003](0003-x.md) | C | pattern | `client-server` |',
  '| [0004](0004-x.md) | D | not code | |',
]

describe('totals and the rules file', () => {
  test('countTotals counts each class in table order and ends with the total', () => {
    const { entries, totals } = parse(ROWS)
    const counted = countTotals(entries)
    expect(counted).toEqual([
      { class: 'pattern', rules: 1 },
      { class: 'lint-test', rules: 2 },
      { class: 'uncovered', rules: 0 },
      { class: 'not code', rules: 1 },
      { class: '**total**', rules: 4 },
    ])
    expect(sameTotals(totals, counted)).toBe(false)
  })

  test('rewriteTotals rewrites only the totals table, which then matches its rows', () => {
    const markdown = table(ROWS)
    const rewritten = rewriteTotals(markdown, 'x.md')
    expect(rewritten).toContain(`| Class     | Rules |
| --------- | ----- |
| pattern   | 1     |
| lint-test | 2     |
| uncovered | 0     |
| not code  | 1     |
| **total** | 4     |
`)
    expect(rewritten.replace(/## Totals by class[\s\S]*?\n\n## /, '')).toBe(
      markdown.replace(/## Totals by class[\s\S]*?\n\n## /, ''),
    )
    const reread = parseRuleCoverage(rewritten, 'x.md')
    expect(sameTotals(reread.totals, countTotals(reread.entries))).toBe(true)
    expect(rewriteTotals(rewritten, 'x.md')).toBe(rewritten)
  })

  test('the rules file it renders reads back as the same entries', () => {
    const { entries } = parse([
      ...ROWS,
      '| [0005](0005-x.md) | E | lint-test | ESLint allow-list `local/e` except `e/**` |',
      '| [0006](0006-x.md) | F | uncovered | |',
    ])
    const file = path.join(scratch, 'rules.json')
    fs.writeFileSync(file, renderRulesFile(entries))
    expect(readRulesFile(file)).toEqual(entries)
  })
})
