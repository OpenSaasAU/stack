import { describe, expect, test } from 'vitest'
import {
  changesSince,
  emptyRuleHistory,
  recordRelease,
  renderRuleHistory,
} from '../../src/rules/history.js'

const rule = (text: string, adr = 'docs/topics/reads.md') => ({ adr, rule: text })

const LIMITS = 'A read over a list stops at the row limit. Why: memory'
const LOCKS = 'A row lock is taken with `forUpdate` inside a transaction. Why: races'
const LOCKS_REWORDED = 'A row lock is taken with `forUpdate`, and only inside a transaction.'
const STREAMS = 'Nothing streams from the secured surface.'

function historyOf(...releases: [string, ReturnType<typeof rule>[]][]) {
  return releases.reduce(
    (history, [version, rules]) => recordRelease(history, version, rules),
    emptyRuleHistory(),
  )
}

describe('changesSince', () => {
  test('names the rules added and removed since a release', () => {
    const history = historyOf(
      ['0.50.0', [rule(LIMITS), rule(STREAMS)]],
      ['0.51.0', [rule(LIMITS), rule(LOCKS)]],
    )
    expect(changesSince(history, '0.50')).toEqual({
      from: '0.50.0',
      to: '0.51.0',
      added: [{ source: 'docs/topics/reads.md', rule: LOCKS }],
      reworded: [],
      removed: [{ source: 'docs/topics/reads.md', rule: STREAMS }],
    })
  })

  test('pairs a reworded rule with its old text', () => {
    const history = historyOf(
      ['0.50.0', [rule(LOCKS), rule(STREAMS)]],
      ['0.51.0', [rule(LOCKS_REWORDED), rule(STREAMS)]],
    )
    const { added, reworded, removed } = changesSince(history, '0.50')
    expect(reworded).toEqual([{ source: 'docs/topics/reads.md', rule: LOCKS_REWORDED, was: LOCKS }])
    expect([added, removed]).toEqual([[], []])
  })

  test('a new reason or a move to another page is not a change, and the latest text is kept', () => {
    const history = historyOf(
      ['0.50.0', [rule(LIMITS, 'ADR-0042')]],
      ['0.51.0', [rule('A read over a list stops at the row limit. Why: cost')]],
    )
    expect(changesSince(history, '0.50')).toMatchObject({ added: [], reworded: [], removed: [] })
    expect(history.rules).toEqual([
      {
        source: 'docs/topics/reads.md',
        rule: 'A read over a list stops at the row limit. Why: cost',
        since: '0.50.0',
      },
    ])
  })

  test('a rule added and dropped between the two releases is not reported', () => {
    const history = historyOf(
      ['0.50.0', [rule(LIMITS)]],
      ['0.51.0', [rule(LIMITS), rule(STREAMS)]],
      ['0.52.0', [rule(LIMITS)]],
    )
    expect(changesSince(history, '0.50')).toMatchObject({ added: [], removed: [] })
    expect(changesSince(history, '0.51').removed).toHaveLength(1)
  })

  test('a rule that comes back is reported only from the release that lacked it', () => {
    const history = historyOf(
      ['0.50.0', [rule(STREAMS)]],
      ['0.51.0', []],
      ['0.52.0', [rule(STREAMS)]],
    )
    expect(changesSince(history, '0.50').added).toEqual([])
    expect(changesSince(history, '0.51').added).toHaveLength(1)
  })

  test('starts from the first patch of the minor, so a change in a later patch is shown', () => {
    const history = historyOf(
      ['0.50.0', [rule(LIMITS)]],
      ['0.50.1', [rule(LIMITS), rule(LOCKS)]],
      ['0.51.0', [rule(LIMITS), rule(LOCKS)]],
    )
    expect(changesSince(history, '0.50')).toMatchObject({
      from: '0.50.0',
      added: [{ rule: LOCKS }],
    })
  })

  test('a minor that was never published starts from the release before it', () => {
    const history = historyOf(['0.48.0', [rule(LIMITS)]], ['0.50.0', [rule(LOCKS)]])
    expect(changesSince(history, '0.49').from).toBe('0.48.0')
  })

  test('refuses a version older than the history, newer than it, or not a minor', () => {
    const history = historyOf(['0.9.0', []], ['0.10.0', []])
    expect(() => changesSince(history, '0.8')).toThrow(/starts at 0\.9\.0/)
    expect(() => changesSince(history, '0.11')).toThrow(/ends at 0\.10\.0/)
    expect(() => changesSince(history, '0.9.0')).toThrow(/major and minor/)
  })
})

describe('recordRelease', () => {
  test('a version already recorded leaves the history as it was', () => {
    const history = historyOf(['0.50.0', [rule(LIMITS)]])
    expect(recordRelease(history, '0.50.0', [rule(LOCKS)])).toEqual(history)
  })
})

test('renders one rule a line, so a release shows only the rules it changed', () => {
  const text = renderRuleHistory(
    historyOf(['0.50.0', [rule(LIMITS), rule(LOCKS)]], ['0.51.0', [rule(LIMITS)]]),
  )
  expect(JSON.parse(text).releases).toEqual(['0.50.0', '0.51.0'])
  expect(text.split('\n').filter((line) => line.includes('"since"'))).toHaveLength(2)
})
