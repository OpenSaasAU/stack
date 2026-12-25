import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, expectTypeOf, test, vi } from 'vitest'
import { defineScenarios, runScenarios, scenarioFingerprint } from './index.js'

const cancelling = defineScenarios({
  name: 'Cancelling a booking',
  action: 'cancels the booking',
  people: [{ value: 'member', label: 'Member' }, 'visitor'],
  facts: { starts: ['today', { value: 'later', label: 'next week' }] },
  outcomes: ['cancelled', 'refused'],
  rows: [
    { when: { person: 'member', starts: 'later' }, then: 'cancelled' },
    { when: { person: 'member', starts: 'today' }, then: 'refused' },
    { when: { person: 'visitor' }, then: 'refused' },
  ],
})

type Seen = { person: 'member' | 'visitor'; starts: 'today' | 'later' }

const asAgreed = ({ person, starts }: Seen) =>
  person === 'member' && starts === 'later' ? 'cancelled' : 'refused'

const memberCanAlwaysCancel = ({ person }: Seen) => (person === 'member' ? 'cancelled' : 'refused')

beforeEach(() => vi.stubEnv('OPENSAAS_SCENARIO_RESULTS', undefined))
afterEach(() => vi.unstubAllEnvs())

describe('runScenarios', () => {
  test('runs every combination one at a time, in the order declared', async () => {
    const seen: Seen[] = []
    let running = 0
    await runScenarios(cancelling, async (scenario) => {
      running += 1
      expect(running).toBe(1)
      await Promise.resolve()
      running -= 1
      seen.push(scenario)
      return asAgreed(scenario)
    })
    expect(seen).toEqual([
      { person: 'member', starts: 'today' },
      { person: 'member', starts: 'later' },
      { person: 'visitor', starts: 'today' },
      { person: 'visitor', starts: 'later' },
    ])
  })

  test('types the case by the values of the table, and the answer by its outcomes', () => {
    const check = () =>
      runScenarios(cancelling, (scenario) => {
        expectTypeOf(scenario).toEqualTypeOf<Readonly<Seen>>()
        return 'refused'
      })
    // @ts-expect-error -- not one of the outcomes
    const misspelt = () => runScenarios(cancelling, () => 'refsued')
    expect([check, misspelt]).toHaveLength(2)
  })

  test("fails listing every case that disagrees, in the table's labels", async () => {
    const run = runScenarios(cancelling, ({ starts }) =>
      starts === 'later' ? 'refused' : 'cancelled',
    )
    await expect(run).rejects.toThrow(
      [
        'Cancelling a booking: 3 of 4 cases disagree',
        '- Member, today: expected refused, but it was cancelled.',
        '- Member, next week: expected cancelled, but it was refused.',
        '- visitor, today: expected refused, but it was cancelled.',
      ].join('\n'),
    )
  })

  test('an error in the setup fails naming the case, and is never an outcome', async () => {
    const cause = new Error('refused')
    const run = runScenarios(cancelling, () => {
      throw cause
    })
    await expect(run).rejects.toMatchObject({
      message: 'Cancelling a booking: Member, today could not be run: refused',
      cause,
    })
  })

  test('an answer that is not an outcome of the table fails', async () => {
    const answers: Record<string, 'refused'> = {}
    await expect(runScenarios(cancelling, () => answers.missing)).rejects.toThrow(
      'Cancelling a booking: Member, today gave "undefined", which is not an outcome of the table',
    )
  })
})

describe('OPENSAAS_SCENARIO_RESULTS', () => {
  let folder: string
  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'scenario-results-'))
    vi.stubEnv('OPENSAAS_SCENARIO_RESULTS', path.join(folder, 'nested'))
  })
  afterEach(() => rmSync(folder, { recursive: true, force: true }))

  const written = (): unknown[] =>
    readdirSync(path.join(folder, 'nested')).map((file) =>
      JSON.parse(readFileSync(path.join(folder, 'nested', file), 'utf-8')),
    )

  test('writes the fingerprint and the number of cases when all agree', async () => {
    await runScenarios(cancelling, asAgreed)
    expect(written()).toEqual([
      {
        version: 1,
        name: 'Cancelling a booking',
        fingerprint: scenarioFingerprint(cancelling),
        cases: 4,
        disagree: [],
      },
    ])
  })

  test('writes each case that disagrees, and still fails', async () => {
    await expect(runScenarios(cancelling, memberCanAlwaysCancel)).rejects.toThrow('1 of 4')
    expect(written()).toMatchObject([
      {
        cases: 4,
        disagree: [
          {
            person: 'member',
            given: { starts: 'today' },
            expected: 'refused',
            actual: 'cancelled',
            sentence: 'Member, today: expected refused, but it was cancelled.',
          },
        ],
      },
    ])
  })

  test('a run that cannot finish leaves no earlier result behind', async () => {
    await runScenarios(cancelling, asAgreed)
    await expect(
      runScenarios(cancelling, () => {
        throw new Error('no database')
      }),
    ).rejects.toThrow('no database')
    expect(written()).toEqual([])
  })

  test('two tables whose names differ only in punctuation get a file each', async () => {
    const other = defineScenarios({
      name: 'cancelling a booking!',
      action: 'cancels',
      people: ['member'],
      facts: {},
      outcomes: ['cancelled'],
      rows: [{ when: {}, then: 'cancelled' }],
    })
    await runScenarios(cancelling, asAgreed)
    await runScenarios(other, () => 'cancelled')
    expect(written()).toHaveLength(2)
  })
})
