import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { formatCheckedBy, readRulesFile } from '../../src/graph/index.js'

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-rules-file-'))
let written = 0

afterAll(() => {
  fs.rmSync(scratch, { recursive: true, force: true })
})

function rulesFile(contents: string): string {
  written += 1
  const file = path.join(scratch, `rules-${written}.json`)
  fs.writeFileSync(file, contents)
  return file
}

function entries(...values: unknown[]): string {
  return rulesFile(JSON.stringify(values))
}

const VALID = {
  adr: 'ADR-0088',
  rule: 'No code comments',
  class: 'lint-test',
  checks: [{ eslint: 'local/no-comments' }],
}

describe('readRulesFile', () => {
  test('a valid file reads every entry, every class and both check kinds', () => {
    const file = entries(
      VALID,
      {
        adr: 'ADR-0059',
        rule: 'Every query comes through a surface',
        class: 'pattern',
        checks: [{ file: 'src/tripwire.test.ts' }, { eslint: 'local/no-raw' }],
      },
      { adr: 'ADR-0001', rule: 'Uncovered', class: 'uncovered', checks: [] },
      { adr: 'ADR-0002', rule: 'Process', class: 'not code', checks: [] },
    )
    expect(readRulesFile(file)).toEqual([
      VALID,
      {
        adr: 'ADR-0059',
        rule: 'Every query comes through a surface',
        class: 'pattern',
        checks: [{ file: 'src/tripwire.test.ts' }, { eslint: 'local/no-raw' }],
      },
      { adr: 'ADR-0001', rule: 'Uncovered', class: 'uncovered', checks: [] },
      { adr: 'ADR-0002', rule: 'Process', class: 'not code', checks: [] },
    ])
  })

  test('an empty array reads as no rules', () => {
    expect(readRulesFile(rulesFile('[]'))).toEqual([])
  })

  test('an unreadable file names the file', () => {
    const file = path.join(scratch, 'missing.json')
    expect(() => readRulesFile(file)).toThrow(new Error(`${file} could not be read`))
  })

  test('invalid JSON names the file', () => {
    const file = rulesFile('[{"adr": ')
    expect(() => readRulesFile(file)).toThrow(new Error(`${file} is not valid JSON`))
  })

  test('a file that is not an array names the file', () => {
    const file = rulesFile(JSON.stringify(VALID))
    expect(() => readRulesFile(file)).toThrow(new Error(`${file} must be a JSON array of rules`))
  })

  test('an entry that is not an object names the entry with no adr', () => {
    const file = entries(VALID, 'ADR-0001')
    expect(() => readRulesFile(file)).toThrow(new Error(`${file} entry 1: entry must be an object`))
  })

  test.each([
    [
      'adr missing',
      { rule: 'r', class: 'pattern', checks: [] },
      'entry 0: adr must be a non-empty string',
    ],
    [
      'adr wrong type',
      { adr: 7, rule: 'r', class: 'pattern', checks: [] },
      'entry 0: adr must be a non-empty string',
    ],
    [
      'adr empty',
      { adr: '', rule: 'r', class: 'pattern', checks: [] },
      'entry 0: adr must be a non-empty string',
    ],
    [
      'rule missing',
      { adr: 'ADR-0031', class: 'pattern', checks: [] },
      'entry 0 (ADR-0031): rule must be a non-empty string',
    ],
    [
      'rule wrong type',
      { adr: 'ADR-0031', rule: ['r'], class: 'pattern', checks: [] },
      'entry 0 (ADR-0031): rule must be a non-empty string',
    ],
    [
      'class missing',
      { adr: 'ADR-0031', rule: 'r', checks: [] },
      'entry 0 (ADR-0031): class must be one of pattern, lint-test, uncovered, not code',
    ],
    [
      'class unknown',
      { adr: 'ADR-0031', rule: 'r', class: 'lint', checks: [] },
      'entry 0 (ADR-0031): class must be one of pattern, lint-test, uncovered, not code',
    ],
    [
      'checks missing',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern' },
      'entry 0 (ADR-0031): checks must be an array',
    ],
    [
      'checks wrong type',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: { eslint: 'x' } },
      'entry 0 (ADR-0031): checks must be an array',
    ],
    [
      'a check that is not an object',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: ['local/no-comments'] },
      'entry 0 (ADR-0031): checks[0] must be an object with exactly one of eslint or file',
    ],
    [
      'a check with no key',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{}] },
      'entry 0 (ADR-0031): checks[0] must have exactly one of eslint or file',
    ],
    [
      'a check with both keys',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{ eslint: 'a', file: 'b.ts' }] },
      'entry 0 (ADR-0031): checks[0] must have exactly one of eslint or file',
    ],
    [
      'an empty eslint id',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{ eslint: '' }] },
      'entry 0 (ADR-0031): checks[0].eslint must be a non-empty string',
    ],
    [
      'an eslint id of the wrong type',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{ eslint: 1 }] },
      'entry 0 (ADR-0031): checks[0].eslint must be a non-empty string',
    ],
    [
      'an empty file',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{ file: '' }] },
      'entry 0 (ADR-0031): checks[0].file must be a non-empty string',
    ],
    [
      'a file of the wrong type',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{ file: null }] },
      'entry 0 (ADR-0031): checks[0].file must be a non-empty string',
    ],
    [
      'an absolute file path',
      {
        adr: 'ADR-0031',
        rule: 'r',
        class: 'pattern',
        checks: [{ eslint: 'a' }, { file: '/src/x.test.ts' }],
      },
      'entry 0 (ADR-0031): checks[1].file must be repository-relative, not start with /',
    ],
    [
      'an unknown key on an entry',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', check: [] },
      'entry 0 (ADR-0031): check is not a known field',
    ],
    [
      'an unknown key on a check',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{ files: 'x.ts' }] },
      'entry 0 (ADR-0031): checks[0].files is not a known field',
    ],
    [
      'an appliesTo other than exempted',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{ eslint: 'a', appliesTo: 'all' }] },
      'entry 0 (ADR-0031): checks[0].appliesTo must be "exempted"',
    ],
    [
      'exceptFiles without appliesTo',
      { adr: 'ADR-0031', rule: 'r', class: 'pattern', checks: [{ eslint: 'a', exceptFiles: [] }] },
      'entry 0 (ADR-0031): checks[0].exceptFiles needs appliesTo: "exempted"',
    ],
    [
      'exceptFiles that is not a list of globs',
      {
        adr: 'ADR-0031',
        rule: 'r',
        class: 'pattern',
        checks: [{ eslint: 'a', appliesTo: 'exempted', exceptFiles: ['**/*.test.ts', ''] }],
      },
      'entry 0 (ADR-0031): checks[0].exceptFiles must be an array of non-empty glob strings',
    ],
    [
      'appliesTo on a file check',
      {
        adr: 'ADR-0031',
        rule: 'r',
        class: 'pattern',
        checks: [{ file: 'x.test.ts', appliesTo: 'exempted' }],
      },
      'entry 0 (ADR-0031): checks[0] sets appliesTo or exceptFiles, which only an eslint check takes',
    ],
  ])('%s fails naming the entry and the field', (_name, entry, message) => {
    const file = entries(entry)
    expect(() => readRulesFile(file)).toThrow(new Error(`${file} ${message}`))
  })

  test('a bad entry after good ones is named by its own index', () => {
    const file = entries(VALID, VALID, VALID, { ...VALID, adr: 'ADR-0031', class: 'rule' })
    expect(() => readRulesFile(file)).toThrow(
      new Error(
        `${file} entry 3 (ADR-0031): class must be one of pattern, lint-test, uncovered, not code`,
      ),
    )
  })
})

describe('formatCheckedBy', () => {
  test('writes each check out and joins them with a comma and a space', () => {
    expect(formatCheckedBy([{ eslint: 'local/no-comments' }, { file: 'src/x.test.ts' }])).toBe(
      'eslint:local/no-comments, file:src/x.test.ts',
    )
  })

  test('marks an allow-list check as exempted', () => {
    expect(
      formatCheckedBy([
        { eslint: 'local/only', appliesTo: 'exempted', exceptFiles: ['**/*.test.ts'] },
      ]),
    ).toBe('eslint:local/only exempted')
  })

  test('reads an allow-list check with its exceptFiles', () => {
    const file = entries({
      adr: 'ADR-0040',
      rule: 'Only lib',
      class: 'lint-test',
      checks: [{ eslint: 'local/only', appliesTo: 'exempted', exceptFiles: ['**/*.test.ts'] }],
    })
    expect(readRulesFile(file)[0].checks).toStrictEqual([
      { eslint: 'local/only', appliesTo: 'exempted', exceptFiles: ['**/*.test.ts'] },
    ])
  })

  test('is empty when there are no checks', () => {
    expect(formatCheckedBy([])).toBe('')
  })
})
